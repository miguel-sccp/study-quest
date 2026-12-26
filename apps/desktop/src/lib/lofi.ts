import { useSyncExternalStore } from 'react';

/**
 * Música lo-fi de fundo, feita na hora pelo próprio app (Web Audio): piano elétrico com acordes de sétima,
 * baixo, bateria suave com swing e chiado de vinil. Não usa nenhuma gravação, então não tem direito autoral
 * de ninguém. Liga e desliga no botão de música (topo no celular, menu no computador) e em Configurações.
 * O navegador só deixa tocar som depois de um toque ou tecla: se ficou ligada, volta no primeiro toque.
 */

const KEY = 'sq-musica';
const VOL_KEY = 'sq-musica-volume';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const musicWanted = () => {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
};
export function musicVolume(): number {
  try {
    const v = Number(localStorage.getItem(VOL_KEY));
    return Number.isFinite(v) && v > 0 && v <= 1 ? v : 0.5;
  } catch {
    return 0.5;
  }
}

// ── Teoria musical simples ──────────────────────────────────────────────────
const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** Progressões com acordes de sétima (notas MIDI), cada acorde dura um compasso. */
export const PROGRESSIONS: number[][][] = [
  [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]], // Fmaj7 Em7 Dm7 Cmaj7
  [[50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59], [45, 48, 52, 55]], // Dm7 G7 Cmaj7 Am7
  [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]], // Am7 Fmaj7 Cmaj7 G7
];
/** Escala pentatônica de dó (para a melodia solta). */
const PENTA = [72, 74, 76, 79, 81, 84];
const BPM = 74;
const BEAT = 60 / BPM;

/** O que toca em cada colcheia de um compasso (8 por compasso): bumbo, caixa e chimbal. */
export function drumPattern(step: number): { kick: boolean; snare: boolean; hat: boolean } {
  return { kick: step === 0 || step === 5, snare: step === 2 || step === 6, hat: true };
}

// ── Motor de som ────────────────────────────────────────────────────────────
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let bus: BiquadFilterNode | null = null;
let noise: AudioBuffer | null = null;
let crackle: AudioBufferSourceNode | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let nextTime = 0;
let step = 0;
let bar = 0;
let prog = PROGRESSIONS[0]!;
let playing = false;

function context(): AudioContext | null {
  if (ctx) return ctx;
  const AC = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    return null;
  }
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  bus = ctx.createBiquadFilter();
  bus.type = 'lowpass';
  bus.frequency.value = 2200;
  bus.Q.value = 0.4;
  bus.connect(master);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

function key(c: AudioContext, midi: number, at: number, dur: number, vol: number) {
  const env = c.createGain();
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(vol, at + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0008, at + dur);
  env.connect(bus!);
  for (const [type, detune, gain] of [['sine', 0, 1], ['triangle', 7, 0.35]] as const) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = midiHz(midi);
    o.detune.value = detune;
    const g = c.createGain();
    g.gain.value = gain;
    o.connect(g).connect(env);
    o.start(at);
    o.stop(at + dur + 0.05);
  }
}

function hit(c: AudioContext, at: number, kind: 'kick' | 'snare' | 'hat') {
  if (kind === 'kick') {
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(110, at);
    o.frequency.exponentialRampToValueAtTime(42, at + 0.18);
    g.gain.setValueAtTime(0.55, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    o.connect(g).connect(master!);
    o.start(at);
    o.stop(at + 0.32);
    return;
  }
  const src = c.createBufferSource();
  src.buffer = noise;
  const f = c.createBiquadFilter();
  f.type = kind === 'snare' ? 'bandpass' : 'highpass';
  f.frequency.value = kind === 'snare' ? 1800 : 7000;
  const g = c.createGain();
  const vol = kind === 'snare' ? 0.18 : 0.035;
  const len = kind === 'snare' ? 0.16 : 0.04;
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + len);
  src.connect(f).connect(g).connect(bus!);
  src.start(at, Math.random());
  src.stop(at + len + 0.02);
}

/** Agenda um pouco à frente (o jeito certo de tocar no tempo com Web Audio). */
function schedule() {
  const c = ctx!;
  while (nextTime < c.currentTime + 0.35) {
    // Swing: a colcheia de "contratempo" atrasa um pouquinho.
    const at = nextTime + (step % 2 ? BEAT * 0.09 : 0);
    const chord = prog[bar % prog.length]!;
    const p = drumPattern(step);
    if (p.kick) hit(c, at, 'kick');
    if (p.snare) hit(c, at, 'snare');
    if (p.hat) hit(c, at, 'hat');
    if (step === 0) {
      chord.forEach((n, i) => key(c, n, at + i * 0.012, BEAT * 3.6, 0.07));
      key(c, chord[0]! - 12, at, BEAT * 1.8, 0.16);
    }
    if (step === 4) {
      key(c, chord[0]! - 12, at, BEAT * 1.6, 0.12);
      key(c, chord[2]!, at, BEAT * 1.4, 0.04);
    }
    // Melodia solta: às vezes uma nota da pentatônica.
    if ((step === 3 || step === 7) && Math.random() < 0.35) key(c, PENTA[Math.floor(Math.random() * PENTA.length)]!, at, BEAT * 1.2, 0.035);
    nextTime += BEAT / 2;
    step = (step + 1) % 8;
    if (step === 0) {
      bar++;
      if (bar % 8 === 0) prog = PROGRESSIONS[Math.floor(Math.random() * PROGRESSIONS.length)]!;
    }
  }
}

function startCrackle(c: AudioContext) {
  const len = c.sampleRate * 4;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.02 + (Math.random() < 0.0006 ? (Math.random() * 2 - 1) * 0.6 : 0);
  crackle = c.createBufferSource();
  crackle.buffer = buf;
  crackle.loop = true;
  const g = c.createGain();
  g.gain.value = 0.25;
  crackle.connect(g).connect(bus!);
  crackle.start();
}

export function isMusicPlaying() {
  return playing;
}

/** Começa a tocar (precisa vir de um toque ou tecla na primeira vez). */
export function startMusic() {
  const c = context();
  if (!c || playing) return;
  playing = true;
  void c.resume();
  nextTime = c.currentTime + 0.1;
  step = 0;
  bar = 0;
  prog = PROGRESSIONS[Math.floor(Math.random() * PROGRESSIONS.length)]!;
  startCrackle(c);
  master!.gain.cancelScheduledValues(c.currentTime);
  master!.gain.setValueAtTime(master!.gain.value, c.currentTime);
  master!.gain.linearRampToValueAtTime(0.55 * musicVolume(), c.currentTime + 2);
  timer = setInterval(schedule, 100);
  schedule();
  emit();
}

export function stopMusic() {
  if (!ctx || !playing) return;
  playing = false;
  const c = ctx;
  master!.gain.cancelScheduledValues(c.currentTime);
  master!.gain.setValueAtTime(master!.gain.value, c.currentTime);
  master!.gain.linearRampToValueAtTime(0, c.currentTime + 0.6);
  if (timer) clearInterval(timer);
  timer = null;
  const cr = crackle;
  crackle = null;
  setTimeout(() => { try { cr?.stop(); } catch { /* já parou */ } if (!playing) void c.suspend(); }, 700);
  emit();
}

/** Liga ou desliga e lembra a escolha neste aparelho. */
export function setMusicOn(on: boolean) {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* sem armazenamento */ }
  if (on) startMusic();
  else stopMusic();
  emit();
}

export function setMusicVolume(v: number) {
  const vol = Math.min(1, Math.max(0.05, v));
  try { localStorage.setItem(VOL_KEY, String(vol)); } catch { /* sem armazenamento */ }
  if (ctx && master && playing) master.gain.setTargetAtTime(0.55 * vol, ctx.currentTime, 0.2);
  emit();
}

let armed = false;
/** Se a música ficou ligada, volta a tocar no primeiro toque ou tecla depois de abrir o app. */
export function resumeMusicOnFirstGesture() {
  if (armed || typeof window === 'undefined' || !musicWanted()) return;
  armed = true;
  const go = () => {
    window.removeEventListener('pointerdown', go);
    window.removeEventListener('keydown', go);
    if (musicWanted()) startMusic();
  };
  window.addEventListener('pointerdown', go);
  window.addEventListener('keydown', go);
}

export function useMusic(): { on: boolean; volume: number; toggle: () => void; setVolume: (v: number) => void } {
  const on = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, musicWanted);
  const volume = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, musicVolume);
  return { on, volume, toggle: () => setMusicOn(!musicWanted()), setVolume: setMusicVolume };
}
