/* Web Audio chime for the Ready alert. Short, soft, two-note bell. */

type AudioContextCtor = typeof AudioContext;

let ctx: AudioContext | null = null;
let primed = false;

function getCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function ensureContext(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = getCtor();
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    ctx = null;
  }
  return ctx;
}

/**
 * Browsers only allow audio after a user gesture. Call once at startup:
 * it creates/resumes the AudioContext on the first pointer or key event.
 */
export function primeAudioOnFirstGesture(): void {
  if (primed || typeof window === "undefined") return;
  primed = true;
  const unlock = () => {
    const c = ensureContext();
    void c?.resume();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock, { once: false });
  window.addEventListener("keydown", unlock, { once: false });
}

function bell(c: AudioContext, freq: number, start: number, duration: number, peak: number) {
  const osc = c.createOscillator();
  const overtone = c.createOscillator();
  const gain = c.createGain();
  osc.type = "sine";
  overtone.type = "sine";
  osc.frequency.value = freq;
  overtone.frequency.value = freq * 2.01;
  const overtoneGain = c.createGain();
  overtoneGain.gain.value = 0.18;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  overtone.connect(overtoneGain).connect(gain);
  gain.connect(c.destination);
  osc.start(start);
  overtone.start(start);
  osc.stop(start + duration + 0.05);
  overtone.stop(start + duration + 0.05);
}

/** Play the ready chime (E6 → A5). Silently no-ops if audio is unavailable or locked. */
export function playChime(): void {
  const c = ensureContext();
  if (!c) return;
  if (c.state === "suspended") void c.resume();
  const t = c.currentTime + 0.02;
  bell(c, 1318.5, t, 0.6, 0.12);
  bell(c, 880, t + 0.16, 0.9, 0.1);
}

/** Short haptic pattern where supported (Android). */
export function buzz(pattern: number | number[] = [80, 60, 120]): void {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      /* ignore */
    }
  }
}
