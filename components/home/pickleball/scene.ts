import * as THREE from "three";
import {
  BALL_COLOR,
  CAMERA_FOV,
  CANVAS_PADDING,
  HOLE_ANGLE,
  HOLE_COUNT,
  LIGHT,
  MAX_PIXEL_RATIO,
  ROTATION,
  ROUGHNESS,
  START_ROTATION,
  WALL_THICKNESS,
} from "./config";

export interface PickleballScene {
  canvas: HTMLCanvasElement;
  /** Size the canvas for a ball of this radius (CSS px). */
  resize(radius: number): void;
  /** Draw the ball centred at x, y (CSS px), at depth z, rotated for this scroll progress (0–1). */
  render(progress: number, x: number, y: number, z: number): void;
  dispose(): void;
}

/** Hole centres spread evenly over the unit sphere (Fibonacci lattice). */
function holeDirections(count: number): THREE.Vector3[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    return new THREE.Vector3(Math.cos(golden * i) * r, y, Math.sin(golden * i) * r);
  });
}

/**
 * Makes a sphere material see-through inside each hole: fragments within
 * HOLE_ANGLE of a hole centre are discarded. The test is per pixel, so the
 * holes stay perfectly round on a fairly low-poly sphere.
 */
function punchHoles(material: THREE.Material, holes: THREE.Vector3[], seam: boolean) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHoles = { value: holes };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSpherePos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpherePos = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nuniform vec3 uHoles[${holes.length}];\nvarying vec3 vSpherePos;`,
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        vec3 dir = normalize(vSpherePos);
        for (int i = 0; i < ${holes.length}; i++) {
          if (dot(dir, uHoles[i]) > ${Math.cos(HOLE_ANGLE).toFixed(6)}) discard;
        }`,
      );
    if (seam) {
      // The faint moulded join around the middle of a real ball.
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.16 * (1.0 - smoothstep(0.004, 0.016, abs(normalize(vSpherePos).y)));",
      );
    }
  };
}

/**
 * The wall of one hole: a short tube through the shell's thickness with a
 * rounded lip, built around +Y. It is what gives the holes real depth.
 */
function holeWallGeometry(): THREE.LatheGeometry {
  const at = (radius: number, angle: number) =>
    new THREE.Vector2(radius * Math.sin(angle), radius * Math.cos(angle));
  // Outer lip to inner edge (this order makes the faces point into the hole).
  return new THREE.LatheGeometry(
    [
      at(1.0, HOLE_ANGLE * 1.045),
      at(1.001, HOLE_ANGLE * 1.0),
      at(0.99, HOLE_ANGLE * 0.955),
      at(0.97, HOLE_ANGLE * 0.945),
      at(1 - WALL_THICKNESS, HOLE_ANGLE * 0.95),
      at(1 - WALL_THICKNESS, HOLE_ANGLE * 1.03),
    ],
    24,
  );
}

/** A soft radial blob used as the ball's shadow. */
function shadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgb(0 0 0 / 1)");
  gradient.addColorStop(0.55, "rgb(0 0 0 / 0.55)");
  gradient.addColorStop(1, "rgb(0 0 0 / 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/**
 * The canvas is only as big as the ball (plus shadow) and is moved over the
 * section with a CSS transform, so each frame shades a few hundred pixels
 * square instead of the whole section, and the ball is never perspective-skewed.
 * World units are ball radii. Throws if WebGL is unavailable.
 */
export function createPickleballScene(): PickleballScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; // tames highlights without shifting the yellow
  const canvas = renderer.domElement;
  canvas.style.cssText = "position:absolute;left:0;top:0;will-change:transform";

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 100);
  camera.position.z = CANVAS_PADDING / Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2));

  // Sky/ground ambient, a warm key from the upper right, a cool fill from the left.
  scene.add(new THREE.HemisphereLight(0xfffdf0, 0x1d4a30, LIGHT.hemisphere));
  const key = new THREE.DirectionalLight(0xfff4dc, LIGHT.key);
  key.position.set(...LIGHT.keyPosition);
  const fill = new THREE.DirectionalLight(0xcfe8ff, LIGHT.fill);
  fill.position.set(...LIGHT.fillPosition);
  scene.add(key, fill);

  // --- Ball: outer skin, inner skin and hole walls ---
  const holes = holeDirections(HOLE_COUNT);
  const ball = new THREE.Group();

  const sphere = new THREE.SphereGeometry(1, 64, 48);
  const outer = new THREE.MeshStandardMaterial({ color: BALL_COLOR, roughness: ROUGHNESS });
  punchHoles(outer, holes, true);

  // Seen through the holes: the shaded inside of the far half.
  const inner = new THREE.MeshStandardMaterial({
    color: new THREE.Color(BALL_COLOR).multiplyScalar(0.3),
    roughness: 0.8,
    side: THREE.BackSide,
  });
  punchHoles(inner, holes, false);
  const innerMesh = new THREE.Mesh(sphere, inner);
  innerMesh.scale.setScalar(1 - WALL_THICKNESS);

  const wallGeometry = holeWallGeometry();
  const wallMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(BALL_COLOR).multiplyScalar(0.62),
    roughness: 0.65,
  });
  const walls = new THREE.InstancedMesh(wallGeometry, wallMaterial, holes.length);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  holes.forEach((hole, i) => {
    walls.setMatrixAt(i, matrix.makeRotationFromQuaternion(quaternion.setFromUnitVectors(up, hole)));
  });

  ball.add(new THREE.Mesh(sphere, outer), innerMesh, walls);
  scene.add(ball);

  // --- Shadow: a soft blob behind the ball, offset away from the key light ---
  const texture = shadowTexture();
  const shadowGeometry = new THREE.PlaneGeometry(2.3, 2.3);
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
  shadow.position.z = -1.3;
  scene.add(shadow);

  let size = 0;

  return {
    canvas,

    resize(radius) {
      size = Math.ceil(radius * CANVAS_PADDING * 2);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
      renderer.setSize(size, size);
    },

    render(progress, x, y, z) {
      canvas.style.transform = `translate3d(${(x - size / 2).toFixed(1)}px, ${(y - size / 2).toFixed(1)}px, 0)`;

      // Rotation follows progress only, so scrolling up plays it backwards.
      ball.rotation.set(
        START_ROTATION.x + progress * Math.PI * ROTATION.x,
        START_ROTATION.y + progress * Math.PI * ROTATION.y,
        START_ROTATION.z + progress * Math.PI * ROTATION.z,
      );
      // Depth: a little perspective scaling; nearer also means a further, fainter shadow.
      ball.position.z = point.z * 0.6;
      shadow.position.x = -0.34 - point.z * 0.15;
      shadow.position.y = -0.46 - point.z * 0.2;
      shadow.scale.setScalar(1 + point.z * 0.18);
      shadowMaterial.opacity = LIGHT.shadowOpacity * (1 - point.z * 0.3);

      renderer.render(scene, camera);
    },

    dispose() {
      for (const item of [sphere, wallGeometry, shadowGeometry, outer, inner, wallMaterial, shadowMaterial, texture]) {
        item.dispose();
      }
      walls.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // free the GPU context right away
      canvas.remove();
    },
  };
}
