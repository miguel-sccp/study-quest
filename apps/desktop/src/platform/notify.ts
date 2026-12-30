/**
 * Entrega das notificações em cada lugar:
 * - App de Windows, Mac e Linux: notificação do sistema na hora (o Tauri não agenda no computador),
 *   enquanto o app está aberto (pode estar minimizado).
 * - App de Android: notificação na hora e, para ofensiva e lembrete de estudar, agendada pelo sistema,
 *   então chega mesmo com o app fechado.
 * - Site: notificação do navegador enquanto a aba está aberta. No iPhone, só depois de adicionar o site
 *   à Tela de Início (Safari → Compartilhar → Adicionar à Tela de Início), e também só com ele aberto.
 */
import { isTauri } from './env';
import type { Notice, PlannedReminder } from '../lib/notifications';
import { t } from '../lib/i18n';

export const isAndroidApp = isTauri && typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
const isIos = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);

export type NotifySupport = 'ok' | 'iphone-tela-inicio' | 'nao';

export function notifySupport(): NotifySupport {
  if (isTauri) return 'ok';
  if (typeof window === 'undefined') return 'nao';
  if (isIos && !standalone) return 'iphone-tela-inicio';
  return 'Notification' in window ? 'ok' : 'nao';
}

/** Explica, em uma frase, até onde as notificações chegam neste aparelho. */
export function notifyReachText(): string {
  if (isAndroidApp) return t('Ofensiva e lembrete de estudar chegam mesmo com o app fechado. Amigos, ranking e professor chegam quando o app está aberto ou foi aberto há pouco.');
  if (isTauri) return t('Chegam enquanto o Study Quest está aberto (pode estar minimizado). Com o app fechado, não chegam.');
  if (isIos) return standalone ? t('Chegam enquanto o Study Quest está aberto na Tela de Início.') : t('No iPhone, adicione o site à Tela de Início (Compartilhar → Adicionar à Tela de Início) e abra por lá para ligar.');
  return t('Chegam enquanto o site está aberto numa aba. Para receber com tudo fechado, use o app.');
}

export async function permissionGranted(): Promise<boolean> {
  if (isTauri) {
    const { isPermissionGranted } = await import('@tauri-apps/plugin-notification');
    return isPermissionGranted();
  }
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

export async function askPermission(): Promise<boolean> {
  if (isTauri) {
    const n = await import('@tauri-apps/plugin-notification');
    if (await n.isPermissionGranted()) return true;
    return (await n.requestPermission()) === 'granted';
  }
  if (typeof Notification === 'undefined') return false;
  if (Notification.permission === 'granted') return true;
  return (await Notification.requestPermission()) === 'granted';
}

/** Mostra agora. No site usa o service worker quando dá (Android e iPhone só aceitam assim). */
export async function showNow(n: Pick<Notice, 'title' | 'body' | 'to' | 'key'>): Promise<void> {
  if (isTauri) {
    const { sendNotification } = await import('@tauri-apps/plugin-notification');
    sendNotification({ title: n.title, body: n.body, autoCancel: true });
    return;
  }
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const reg = await swRegistration();
  const opts: NotificationOptions = { body: n.body, tag: n.key, icon: 'pwa/icon-192.png', data: { to: n.to } };
  if (reg) await reg.showNotification(n.title, opts);
  else {
    const shown = new Notification(n.title, opts);
    shown.onclick = () => { window.focus(); location.hash = `#${n.to}`; shown.close(); };
  }
}

// Ids fixos dos lembretes agendados no Android (troca o anterior em vez de acumular).
const SCHEDULE_ID: Record<PlannedReminder['kind'], number> = { streak: 24001, lessons: 24002 };

/** Android: agenda (ou desagenda) a ofensiva e o lembrete de estudar no sistema. Nos outros, não faz nada. */
export async function syncScheduled(plan: PlannedReminder[]): Promise<void> {
  if (!isAndroidApp) return;
  const n = await import('@tauri-apps/plugin-notification');
  await n.cancel(Object.values(SCHEDULE_ID)).catch(() => undefined);
  for (const p of plan) {
    n.sendNotification({ id: SCHEDULE_ID[p.kind], title: p.title, body: p.body, autoCancel: true, schedule: n.Schedule.at(p.at, false, true) });
  }
}

// ── Service worker (só no site): necessário para notificação no Android (Chrome) e no iPhone ──
let swPromise: Promise<ServiceWorkerRegistration | null> | null = null;
export function swRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (isTauri || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return Promise.resolve(null);
  swPromise ??= navigator.serviceWorker.register('./sw.js', { scope: './' }).then(() => navigator.serviceWorker.ready).catch(() => null);
  return swPromise;
}
