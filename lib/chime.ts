/**
 * Two short tones via Web Audio (no asset). Browsers keep audio locked until the
 * page has been tapped or clicked, so call `unlockChime` from a gesture first.
 */
let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  ctx ??= new Ctx();
  return ctx;
}

export function unlockChime() {
  try {
    void context()?.resume();
  } catch {
    /* sound is best-effort */
  }
}

export function chime() {
  try {
    const audio = context();
    if (!audio) return;
    void audio.resume();
    [880, 1175, 880, 1175].forEach((freq, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = freq;
      osc.type = "sine";
      const t = audio.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  } catch {
    /* sound is best-effort */
  }
}
