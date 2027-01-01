import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { scrollTurn, START, targetPose } from "./motion";

const FOV = 30;
/** Matches the CSS phone's tilt (rotate-6). */
const ROLL = THREE.MathUtils.degToRad(-6);
const THICKNESS = 28;
const DAMPING = 0.1;

function roundedRect(w: number, h: number, r: number) {
  const x = -w / 2;
  const y = -h / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** A flat rounded rectangle whose UVs run 0..1, so an image fills it. */
function panel(w: number, h: number, r: number) {
  const geometry = new THREE.ShapeGeometry(roundedRect(w, h, r), 24);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / h + 0.5);
  return geometry;
}

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The phone, `w`×`h` in CSS px, with a soft shadow behind and two balls at other depths. */
function buildPhone(w: number, h: number, screen: THREE.Texture, colors: { ball: string; shadow: string }) {
  const phone = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    phone.add(mesh);
    return mesh;
  };
  const front = THICKNESS / 2;
  const metal = new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.9, roughness: 0.28 });
  const black = new THREE.MeshBasicMaterial({ color: 0x050505 });

  const bevel = 4;
  const body = new THREE.ExtrudeGeometry(roundedRect(w, h, w * 0.163), {
    depth: THICKNESS - 2 * bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: 5,
    curveSegments: 24,
  });
  body.translate(0, 0, -THICKNESS / 2 + bevel);
  add(body, metal);

  add(panel(w - 6, h - 6, w * 0.155), black, 0, 0, front + 0.3);
  // object-cover, anchored to the top, like the CSS version.
  const sw = w - 22;
  const sh = h - 22;
  const image = screen.image as HTMLImageElement;
  const ratio = sw / sh / (image.width / image.height);
  screen.repeat.set(Math.min(1, ratio), Math.min(1, 1 / ratio));
  screen.offset.set((1 - screen.repeat.x) / 2, 1 - screen.repeat.y);
  add(panel(sw, sh, w * 0.129), new THREE.MeshBasicMaterial({ map: screen, toneMapped: false }), 0, 0, front + 0.7);
  add(panel(96, 24, 12), black, 0, sh / 2 - 22, front + 1.1);

  // Side buttons: volume on the left, power on the right.
  for (const [side, top, length] of [[-1, 112, 40], [-1, 176, 56], [1, 144, 80]]) {
    add(new THREE.BoxGeometry(4, length, 9), metal, side * (w / 2 + 1), h / 2 - top - length / 2);
  }

  const pad = 50;
  const shadow = canvasTexture(w + pad * 2, h + pad * 2, (ctx) => {
    ctx.shadowColor = colors.shadow;
    ctx.shadowBlur = 40;
    ctx.shadowOffsetX = 10000;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.roundRect(pad - 10000, pad, w, h, w * 0.163);
    ctx.fill();
  });
  add(
    new THREE.PlaneGeometry(w + pad * 2, h + pad * 2),
    new THREE.MeshBasicMaterial({ map: shadow, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }),
    -14,
    -20,
    -60,
  );

  const holes = canvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = colors.ball;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = "rgb(0 0 0 / 0.45)";
    for (let row = 1; row < 6; row++) {
      for (let col = 0; col < 10; col++) {
        ctx.beginPath();
        ctx.ellipse((col + (row % 2) / 2) * 51.2 + 12, row * 42.7, 10, 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  const ball = new THREE.MeshStandardMaterial({ map: holes, color: 0xbdbdbd, roughness: 0.75, envMapIntensity: 0.25 });
  // Depth is what gives the parallax: one well behind the phone, one in front.
  // Pulled inwards on narrow screens, where the phone is centred and they would run off the edge.
  const half = document.documentElement.clientWidth / 2;
  add(new THREE.SphereGeometry(30, 32, 24), ball, Math.min(w * 0.52, half - 79), h * 0.33, -100).rotation.set(0.6, 0.4, 0);
  add(new THREE.SphereGeometry(20, 32, 24), ball, -Math.min(w * 0.6, half - 70), -h * 0.22, 90).rotation.set(-0.4, 1.1, 0.3);

  return phone;
}

/**
 * Draws the phone into `canvas`, sized like `frame` (the CSS phone). It turns
 * as it scrolls past and tilts towards the mouse over `area`. Frames are only
 * drawn while something is moving. Returns the clean-up.
 */
export async function mountPhone({
  canvas,
  frame,
  area,
  src,
  onReady,
  onLost,
}: {
  canvas: HTMLCanvasElement;
  frame: HTMLElement;
  area: HTMLElement;
  src: string;
  onReady: () => void;
  onLost: () => void;
}) {
  const screen = await new THREE.TextureLoader().loadAsync(src);
  screen.colorSpace = THREE.SRGBColorSpace;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  screen.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  const light = new THREE.DirectionalLight(0xffffff, 1.4);
  light.position.set(-1, 2, 3);
  scene.add(light);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 6000);

  const style = getComputedStyle(document.documentElement);
  const colors = {
    ball: style.getPropertyValue("--color-accent").trim(),
    shadow: style.getPropertyValue("--color-primary-deep").trim(),
  };

  let phone: THREE.Group | null = null;
  const pose = { yaw: 0, pitch: 0 };
  const mouse = { x: 0, y: 0 };
  let raf = 0;
  let visible = false;
  let placed = false;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const draw = () => {
    raf = 0;
    if (!phone) return;
    // Scroll is measured on the phone itself: on small screens it sits well below the section top.
    const phoneBox = canvas.getBoundingClientRect();
    const target = still
      ? START
      : targetPose(scrollTurn(phoneBox.top, phoneBox.height, window.innerHeight), mouse.x, mouse.y);
    // Start where the scroll already is, rather than swinging in.
    const ease = placed ? DAMPING : 1;
    placed = true;
    pose.yaw += (target.yaw - pose.yaw) * ease;
    pose.pitch += (target.pitch - pose.pitch) * ease;
    phone.rotation.set(pose.pitch, pose.yaw, ROLL, "XYZ");
    renderer.render(scene, camera);
    if (Math.abs(target.yaw - pose.yaw) + Math.abs(target.pitch - pose.pitch) > 0.001) request();
  };
  const request = () => {
    if (visible && !raf) raf = requestAnimationFrame(draw);
  };

  const dispose = (group: THREE.Group) => {
    group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const material = object.material as THREE.MeshBasicMaterial;
      if (material.map !== screen) material.map?.dispose();
      material.dispose();
    });
  };

  // One world unit is one CSS px at the phone's depth.
  const resize = () => {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = height / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    camera.updateProjectionMatrix();
    if (phone) {
      scene.remove(phone);
      dispose(phone);
    }
    phone = buildPhone(frame.offsetWidth, frame.offsetHeight, screen, colors);
    scene.add(phone);
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    draw();
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    const box = area.getBoundingClientRect();
    mouse.x = ((event.clientX - box.left) / box.width) * 2 - 1;
    mouse.y = ((event.clientY - box.top) / box.height) * 2 - 1;
    request();
  };
  const onPointerLeave = () => {
    mouse.x = mouse.y = 0;
    request();
  };

  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    request();
  });
  const sized = new ResizeObserver(resize);
  resize();
  if (!still) {
    seen.observe(canvas);
    window.addEventListener("scroll", request, { passive: true });
    area.addEventListener("pointermove", onPointerMove);
    area.addEventListener("pointerleave", onPointerLeave);
  }
  sized.observe(canvas);
  canvas.addEventListener("webglcontextlost", onLost);
  onReady();

  return () => {
    cancelAnimationFrame(raf);
    seen.disconnect();
    sized.disconnect();
    window.removeEventListener("scroll", request);
    area.removeEventListener("pointermove", onPointerMove);
    area.removeEventListener("pointerleave", onPointerLeave);
    canvas.removeEventListener("webglcontextlost", onLost);
    if (phone) dispose(phone);
    screen.dispose();
    environment.dispose();
    pmrem.dispose();
    renderer.dispose();
  };
}
