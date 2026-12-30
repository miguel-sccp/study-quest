import { useSyncExternalStore } from 'react';

/**
 * Sons do Study Quest, feitos na hora pelo próprio navegador (Web Audio), sem arquivos de áudio.
 * - abertura: começa baixinho, vai crescendo e termina num "pim";
 * - clique: um toque curto e leve nos botões;
 * - ofensiva: um brilho quando o foguinho acende;
 * - miado: o susto do Otto quando cutucam demais.
 * Tudo pode ser desligado em Configurações → Aparência e sons.
 */

const KEY = 'sq-sons';
const listeners = new Set<() => void>();

export function soundsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundsOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
}

export function useSoundsOn(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, soundsOn);
  return [on, setSoundsOn];
}

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (!soundsOn()) return null;
  const AC = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  if (!AC) return null;
  try {
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

/** Uma nota com subida e descida suaves (sem estalo). */
function tone(c: AudioContext, opts: { freq: number; to?: number; start: number; dur: number; gain: number; type?: OscillatorType }) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = opts.type ?? 'sine';
  const t0 = c.currentTime + opts.start;
  osc.frequency.setValueAtTime(opts.freq, t0);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + opts.dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.gain, t0 + Math.min(0.02, opts.dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + opts.dur + 0.05);
}

/**
 * Abertura só toca junto com a animação, nunca atrasada. Navegadores (Safari no iPhone, Chrome, Brave) deixam o som
 * "pausado" até o primeiro toque na página; antes isso agendava a abertura e ela saía depois, no primeiro toque,
 * com a tela inicial já aberta. Agora: se o som não liberar em até OPENING_WAIT_MS, a abertura fica muda.
 * Devolve quando o "pim" deve tocar (em segundos a partir de agora) ou null para não tocar.
 */
export const OPENING_WAIT_MS = 250;
export function openingPimAt(running: boolean, waitedMs: number, pimAt: number): number | null {
  if (!running || waitedMs > OPENING_WAIT_MS) return null;
  const left = pimAt - waitedMs / 1000;
  return left >= 0.3 ? left : null;
}

/** Abertura: um som que nasce baixinho, cresce e termina num "pim" (o gatinho fica laranja no pim). */
export function playOpening(pimAt = 1.1) {
  const c = audio();
  if (!c) return;
  if (c.state === 'running') {
    scheduleOpening(c, pimAt);
    return;
  }
  // Pausado: espera um pouquinho o navegador liberar (o app instalado libera na hora); se não liberar, fica mudo.
  const started = Date.now();
  let done = false;
  const tryNow = () => {
    if (done) return;
    const at = openingPimAt(c.state === 'running', Date.now() - started, pimAt);
    if (at === null && Date.now() - started <= OPENING_WAIT_MS) return;
    done = true;
    if (at !== null) scheduleOpening(c, at);
  };
  void c.resume().then(tryNow, () => {});
  setTimeout(tryNow, OPENING_WAIT_MS);
}

function scheduleOpening(c: AudioContext, pimAt: number) {
  const t0 = c.currentTime;
  // Crescendo: duas notas suaves subindo juntas, do quase silêncio até o pim.
  for (const [f, to] of [[220, 440], [330, 660]] as const) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, t0);
    osc.frequency.exponentialRampToValueAtTime(to, t0 + pimAt);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.05, t0 + pimAt * 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + pimAt + 0.08);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + pimAt + 0.15);
  }
  // O "pim": sino curto e brilhante.
  tone(c, { freq: 1318.5, start: pimAt, dur: 0.9, gain: 0.14 });
  tone(c, { freq: 2637, start: pimAt, dur: 0.5, gain: 0.04 });
}

/** Clique leve nos botões. */
export function playClick() {
  const c = audio();
  if (!c) return;
  tone(c, { freq: 1100, to: 700, start: 0, dur: 0.06, gain: 0.035, type: 'sine' });
}

/** O foguinho acendeu: três notas subindo. */
export function playFire() {
  const c = audio();
  if (!c) return;
  [659.3, 880, 1318.5].forEach((f, i) => tone(c, { freq: f, start: i * 0.09, dur: 0.35, gain: 0.08, type: 'triangle' }));
}

/** Miado curto do susto do Otto: "mi-au" subindo e descendo, em volume parecido com o do foguinho (bom de fone). */
export function playMeow() {
  const c = audio();
  if (!c) return;
  scheduleMeow(c, c.destination, c.currentTime);
}

export function scheduleMeow(c: BaseAudioContext, out: AudioNode, t0: number) {
  const end = t0 + 0.55;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.05);
  g.gain.setValueAtTime(0.16, t0 + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  // Duas ressonâncias, como uma boca que abre no "a" e fecha no "u".
  for (const [q, a, b, z] of [[4, 500, 1150, 480], [7, 2500, 1900, 900]] as const) {
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(a, t0);
    f.frequency.exponentialRampToValueAtTime(b, t0 + 0.2);
    f.frequency.exponentialRampToValueAtTime(z, end);
    f.connect(g);
    const osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, t0);
    osc.frequency.exponentialRampToValueAtTime(820, t0 + 0.16);
    osc.frequency.exponentialRampToValueAtTime(430, end);
    osc.connect(f);
    osc.start(t0);
    osc.stop(end + 0.05);
  }
  g.connect(out);
}

/**
 * Libera o som no primeiro toque, clique ou tecla (o Safari do iPhone só libera em touchend/click).
 * Toca um silêncio de 1 amostra, que é o que o iOS pede para destravar o Web Audio.
 */
function unlock() {
  const c = audio();
  if (!c || c.state === 'running') return;
  try {
    const src = c.createBufferSource();
    src.buffer = c.createBuffer(1, 1, 22050);
    src.connect(c.destination);
    src.start(0);
  } catch {
    /* sem Web Audio */
  }
}

/** Toca o clique em todo botão e link do app (uma vez, no início) e libera o som no primeiro gesto. */
export function installClickSounds() {
  if (typeof document === 'undefined') return () => {};
  const h = (e: Event) => {
    const el = (e.target as HTMLElement | null)?.closest?.('button, a[href], [role="button"], [role="radio"], [role="tab"], select, input[type="checkbox"]');
    if (!el || (el as HTMLButtonElement).disabled) return;
    playClick();
  };
  const unlockEvents = ['pointerdown', 'touchend', 'click', 'keydown'] as const;
  document.addEventListener('pointerdown', h, { capture: true, passive: true });
  unlockEvents.forEach((ev) => document.addEventListener(ev, unlock, { capture: true, passive: true }));
  return () => {
    document.removeEventListener('pointerdown', h, { capture: true });
    unlockEvents.forEach((ev) => document.removeEventListener(ev, unlock, { capture: true }));
  };
}
