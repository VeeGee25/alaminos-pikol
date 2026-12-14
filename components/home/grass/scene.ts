import * as THREE from "three";

/** Blade spacing (px); grows on very large areas so the blade count stays bounded. */
const SPACING = 4;
const MAX_BLADES = 70_000;
const BLADE_HEIGHT = [12, 25] as const;
const BLADE_WIDTH = [2.2, 3.8] as const;
const SEGMENTS = 4;
/** Size of one cell of the trail texture (px). */
const CELL = 5;
/** How long a path stays flat, then how long it takes to spring back (seconds). */
export const HOLD = 4;
export const RECOVER = 5;
const MAX_PIXEL_RATIO = 1.5;

/** Cheap smooth noise, shared by both shaders. */
const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`;

const bladeVertex = /* glsl */ `
  attribute vec2 root;
  attribute vec4 blade; // height, width, lean, random
  uniform vec2 size;
  uniform vec2 trailSize;
  uniform sampler2D trail; // direction x, direction y, time pressed, strength
  uniform float time;
  varying vec3 vColor;
  ${NOISE}

  void main() {
    float t = position.y; // 0 at the root, 1 at the tip
    float height = blade.x;

    vec4 press = texture2D(trail, root / trailSize);
    float age = time - press.z;
    float held = 1.0 - smoothstep(0.0, 1.0, (age - ${HOLD.toFixed(1)}) / ${RECOVER.toFixed(1)});
    // A quick fall, then a small damped wobble as the blade stands up again.
    float fall = smoothstep(0.0, 0.18, age);
    float spring = sin((age - ${HOLD.toFixed(1)}) * 7.0 + blade.w * 6.3) * 0.18 * step(${HOLD.toFixed(1)}, age) * held * (1.0 - held) * 4.0;
    float bent = clamp(press.w * held * fall, 0.0, 1.0);

    // Gusts roll across the field; each blade also trembles on its own.
    float gust = noise(root * 0.006 + vec2(-time * 0.55, -time * 0.18));
    float flutter = sin(time * 3.1 + blade.w * 40.0 + root.x * 0.03) * 0.07;
    float wind = (gust - 0.35) * 0.95 + flutter + spring;

    vec2 standTip = vec2(blade.z + wind * height * 0.75, -height * (1.0 - abs(wind) * 0.18));
    vec2 standMid = vec2(blade.z * 0.2, -height * 0.62);
    vec2 dir = vec2(press.x, press.y * 0.7);
    vec2 flatTip = dir * height * 1.05 + vec2(0.0, -height * 0.12);
    vec2 flatMid = dir * height * 0.45 + vec2(0.0, -height * 0.3);
    vec2 tip = mix(standTip, flatTip, bent);
    vec2 mid = mix(standMid, flatMid, bent);

    // Quadratic curve from the root, widened across its direction.
    vec2 point = 2.0 * (1.0 - t) * t * mid + t * t * tip;
    vec2 tangent = normalize(2.0 * (1.0 - t) * mid + 2.0 * t * (tip - mid) + vec2(0.0001));
    float width = blade.y * (1.0 - pow(t, 1.7));
    point += vec2(-tangent.y, tangent.x) * position.x * width * 0.5;

    vec2 p = root + point;
    gl_Position = vec4(p.x / size.x * 2.0 - 1.0, 1.0 - p.y / size.y * 2.0, 0.0, 1.0);

    // Shaded at the base, sunlit at the tip, in patches of different greens.
    float patch_ = noise(root * 0.012);
    vec3 base = vec3(0.015, 0.095, 0.045);
    vec3 middle = mix(vec3(0.06, 0.27, 0.11), vec3(0.14, 0.34, 0.09), patch_);
    vec3 top = mix(vec3(0.27, 0.52, 0.17), vec3(0.55, 0.68, 0.22), blade.w * patch_ * 1.4);
    vec3 color = t < 0.5 ? mix(base, middle, t * 2.0) : mix(middle, top, t * 2.0 - 1.0);
    color += vec3(0.10, 0.13, 0.05) * smoothstep(0.45, 0.85, gust) * t; // light catching a gust
    // A lit edge down one side gives each blade a fold.
    color *= 1.0 + position.x * 0.13 + (blade.w - 0.5) * 0.25;
    // Flattened blades turn their pale face up, like a mown stripe.
    color = mix(color, mix(vec3(0.24, 0.45, 0.17), vec3(0.68, 0.80, 0.42), t), bent * 0.9);
    vColor = color;
  }
`;

const bladeFragment = /* glsl */ `
  varying vec3 vColor;
  void main() { gl_FragColor = vec4(vColor, 1.0); }
`;

const soilVertex = /* glsl */ `
  uniform vec2 size;
  varying vec2 vPx;
  void main() {
    vPx = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5) * size;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const soilFragment = /* glsl */ `
  varying vec2 vPx;
  ${NOISE}
  void main() {
    float n = noise(vPx * 0.22) * 0.6 + noise(vPx * 0.03) * 0.4;
    gl_FragColor = vec4(mix(vec3(0.02, 0.09, 0.045), vec3(0.07, 0.21, 0.09), n), 1.0);
  }
`;

export interface GrassScene {
  canvas: HTMLCanvasElement;
  resize(width: number, height: number): void;
  /** Push over the grass within radius of the line from one point to another (px). */
  press(from: { x: number; y: number }, to: { x: number; y: number }, radius: number, time: number): void;
  render(time: number): void;
  dispose(): void;
}

/** Instanced grass seen from above at a slant. Throws if WebGL is unavailable. */
export function createGrassScene(): GrassScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  const canvas = renderer.domElement;
  canvas.style.cssText = "display:block;width:100%;height:100%";

  const scene = new THREE.Scene();
  const camera = new THREE.Camera(); // the shaders work in pixels
  const uniforms = {
    size: { value: new THREE.Vector2(1, 1) },
    trailSize: { value: new THREE.Vector2(1, 1) },
    trail: { value: null as THREE.DataTexture | null },
    time: { value: 0 },
  };
  const flat = { uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide };

  const soilGeometry = new THREE.PlaneGeometry(2, 2);
  const soilMaterial = new THREE.ShaderMaterial({ ...flat, vertexShader: soilVertex, fragmentShader: soilFragment });
  const soil = new THREE.Mesh(soilGeometry, soilMaterial);
  soil.frustumCulled = false;

  const bladeMaterial = new THREE.ShaderMaterial({ ...flat, vertexShader: bladeVertex, fragmentShader: bladeFragment });
  const bladeGeometry = new THREE.InstancedBufferGeometry();
  const strip: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= SEGMENTS; i++) strip.push(-1, i / SEGMENTS, 0, 1, i / SEGMENTS, 0);
  for (let i = 0; i < SEGMENTS; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  bladeGeometry.setAttribute("position", new THREE.Float32BufferAttribute(strip, 3));
  bladeGeometry.setIndex(index);
  const blades = new THREE.Mesh(bladeGeometry, bladeMaterial);
  blades.frustumCulled = false;
  blades.renderOrder = 1;
  scene.add(soil, blades);

  let cells = new Float32Array(4);
  let columns = 1;
  let rows = 1;

  return {
    canvas,

    resize(width, height) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
      renderer.setSize(width, height, false);
      uniforms.size.value.set(width, height);

      const spacing = Math.max(SPACING, Math.sqrt((width * height) / MAX_BLADES));
      const roots: number[] = [];
      const shapes: number[] = [];
      const between = ([min, max]: readonly [number, number]) => min + Math.random() * (max - min);
      // Row by row from the top, so nearer blades paint over farther ones.
      for (let y = 0; y < height + BLADE_HEIGHT[1]; y += spacing) {
        for (let x = 0; x < width + spacing; x += spacing) {
          roots.push(x + (Math.random() - 0.5) * spacing * 1.6, y + (Math.random() - 0.5) * spacing);
          shapes.push(between(BLADE_HEIGHT), between(BLADE_WIDTH), (Math.random() - 0.5) * 11, Math.random());
        }
      }
      bladeGeometry.dispose();
      bladeGeometry.setAttribute("root", new THREE.InstancedBufferAttribute(new Float32Array(roots), 2));
      bladeGeometry.setAttribute("blade", new THREE.InstancedBufferAttribute(new Float32Array(shapes), 4));
      bladeGeometry.instanceCount = roots.length / 2;

      columns = Math.ceil(width / CELL);
      rows = Math.ceil(height / CELL);
      cells = new Float32Array(columns * rows * 4);
      for (let i = 2; i < cells.length; i += 4) cells[i] = -1000; // never pressed
      uniforms.trail.value?.dispose();
      const texture = new THREE.DataTexture(cells, columns, rows, THREE.RGBAFormat, THREE.FloatType);
      texture.needsUpdate = true;
      uniforms.trail.value = texture;
      uniforms.trailSize.value.set(columns * CELL, rows * CELL);
    },

    press(from, to, radius, time) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const lengthSq = dx * dx + dy * dy;
      if (!lengthSq) return;
      const heading = Math.atan2(dy, dx);
      const clampCell = (v: number, max: number) => Math.min(max - 1, Math.max(0, Math.floor(v / CELL)));
      let touched = false;
      for (let row = clampCell(Math.min(from.y, to.y) - radius, rows); row <= clampCell(Math.max(from.y, to.y) + radius, rows); row++) {
        for (let col = clampCell(Math.min(from.x, to.x) - radius, columns); col <= clampCell(Math.max(from.x, to.x) + radius, columns); col++) {
          const px = (col + 0.5) * CELL;
          const py = (row + 0.5) * CELL;
          const t = Math.min(1, Math.max(0, ((px - from.x) * dx + (py - from.y) * dy) / lengthSq));
          const offX = px - from.x - dx * t;
          const offY = py - from.y - dy * t;
          const distance = Math.hypot(offX, offY) / radius;
          if (distance > 1) continue;
          // Blades beside the centre line splay outwards; the edge bends less.
          const side = dx * offY - dy * offX > 0 ? 1 : -1;
          const angle = heading + side * distance * 0.9;
          const i = (row * columns + col) * 4;
          cells[i] = Math.cos(angle);
          cells[i + 1] = Math.sin(angle);
          // Already flat: keep it down rather than replaying the fall.
          if (time - cells[i + 2] > HOLD) cells[i + 2] = time;
          else cells[i + 2] = Math.max(cells[i + 2], time - 0.2);
          cells[i + 3] = 1 - Math.max(0, distance - 0.6) / 0.4;
          touched = true;
        }
      }
      if (touched && uniforms.trail.value) uniforms.trail.value.needsUpdate = true;
    },

    render(time) {
      uniforms.time.value = time;
      renderer.render(scene, camera);
    },

    dispose() {
      for (const item of [soilGeometry, soilMaterial, bladeGeometry, bladeMaterial]) item.dispose();
      uniforms.trail.value?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
