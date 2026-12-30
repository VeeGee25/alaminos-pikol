/**
 * Shake to report. Android delivers motion events straight away; iPhones only
 * after the user allows it from a tap, so there it starts switched off.
 */
const KEY = "shake-to-report";
const CHANGED = "shake-to-report-changed";

type MotionPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

function permissionApi(): MotionPermission | null {
  return typeof DeviceMotionEvent === "undefined" ? null : (DeviceMotionEvent as unknown as MotionPermission);
}

/** Whether to offer it at all: a touch device that reports motion. */
export function shakeSupported(): boolean {
  return permissionApi() !== null && window.matchMedia("(pointer: coarse)").matches;
}

/**
 * Only iOS really makes the user allow motion. Newer Chrome has the same method
 * but sends events without it, so the method alone doesn't tell them apart.
 */
export function needsPermission(): boolean {
  // iPadOS calls itself a Mac.
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return ios && typeof permissionApi()?.requestPermission === "function";
}

export function shakeEnabled(): boolean {
  if (!shakeSupported()) return false;
  try {
    const stored = localStorage.getItem(KEY);
    return stored === null ? !needsPermission() : stored === "on";
  } catch {
    return false;
  }
}

export async function askMotionPermission(): Promise<boolean> {
  const api = permissionApi();
  if (!api?.requestPermission) return api !== null;
  try {
    return (await api.requestPermission()) === "granted";
  } catch {
    return false;
  }
}

/** Turn it on or off (call from a tap). Returns whether it ended up on. */
export async function setShake(on: boolean): Promise<boolean> {
  const next = on && (await askMotionPermission());
  try {
    localStorage.setItem(KEY, next ? "on" : "off");
  } catch {
    // Private mode: the choice lasts until the page is closed.
  }
  window.dispatchEvent(new Event(CHANGED));
  return next;
}

export function subscribeShake(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

/** Three hard jolts within a second. Walking or a single bump won't do it. */
export function createShakeDetector(onShake: () => void, { threshold = 18, jolts = 3, windowMs = 1000, restMs = 3000 } = {}) {
  let times: number[] = [];
  let quietUntil = 0;
  let last: { x: number; y: number; z: number } | null = null;

  return (x: number, y: number, z: number, now: number) => {
    const previous = last;
    last = { x, y, z };
    if (!previous || now < quietUntil) return;
    // The change between readings, so gravity cancels out.
    if (Math.hypot(x - previous.x, y - previous.y, z - previous.z) < threshold) return;
    times = [...times.filter((t) => now - t < windowMs), now];
    if (times.length < jolts) return;
    times = [];
    quietUntil = now + restMs;
    onShake();
  };
}
