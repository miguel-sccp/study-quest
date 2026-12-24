import { useState } from 'react';
import { Bell, BellOff, X } from 'lucide-react';
import { NOTIF_KINDS, saveNotifPrefs } from '../lib/notifications';
import { useNotifPrefs } from '../lib/useNotifier';
import { askPermission, notifyReachText, notifySupport, showNow } from '../platform/notify';
import { Button, Card, SectionTitle, cx, useToast } from './kit';
import { t } from '../lib/i18n';

async function turnOn(): Promise<boolean> {
  const ok = await askPermission().catch(() => false);
  if (ok) saveNotifPrefs({ on: true });
  return ok;
}

/** Configurações → Notificações: chave geral, os 5 tipos e a hora do lembrete de estudar. */
export function NotificationSettings() {
  const prefs = useNotifPrefs();
  const support = notifySupport();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const enable = async () => {
    setBusy(true);
    const ok = await turnOn();
    setBusy(false);
    if (!ok) toast(t('O aparelho não deixou mostrar notificações. Libere o Study Quest nas configurações de notificação do sistema ou do navegador.'), 'danger');
  };
  return (
    <section>
      <SectionTitle>{t('Notificações')}</SectionTitle>
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span>
            <span className="block text-sm font-medium">{prefs.on ? t('Notificações ligadas') : t('Notificações desligadas')}</span>
            <span className="block text-xs text-ink-400">{notifyReachText()}</span>
          </span>
          {support !== 'ok' ? null : prefs.on ? (
            <Button variant="secondary" size="sm" onClick={() => saveNotifPrefs({ on: false })}><BellOff className="size-4" /> {t('Desligar')}</Button>
          ) : (
            <Button size="sm" loading={busy} onClick={enable}><Bell className="size-4" /> {t('Ligar')}</Button>
          )}
        </div>
        {prefs.on && (
          <div className="space-y-3 border-t border-ink-700 pt-4">
            {NOTIF_KINDS.map((k) => (
              <label key={k.id} className="flex cursor-pointer items-center justify-between gap-4">
                <span>
                  <span className="block text-sm font-medium">{t(k.label)}</span>
                  <span className="block text-xs text-ink-400">{t(k.hint)}</span>
                </span>
                <input type="checkbox" role="switch" aria-label={t(k.label)} checked={prefs[k.id]} onChange={(e) => saveNotifPrefs({ [k.id]: e.target.checked })} className="size-5 shrink-0 accent-[var(--color-brand-500)]" />
              </label>
            ))}
            {prefs.lessons && (
              <label className="flex items-center justify-between gap-4 text-sm">
                <span className="font-medium">{t('Horário do lembrete de estudar')}</span>
                <select value={prefs.lessonHour} onChange={(e) => saveNotifPrefs({ lessonHour: Number(e.target.value) })}
                  className="rounded-lg border border-ink-600 bg-ink-900 px-2 py-1.5 text-[16px]">
                  {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                </select>
              </label>
            )}
            <button type="button" className="text-[13px] font-medium text-brand-400 hover:underline"
              onClick={() => void showNow({ key: `teste:${Date.now()}`, title: 'Study Quest', body: t('É assim que as notificações vão aparecer.'), to: '/' })}>
              {t('Mandar uma de teste')}
            </button>
          </div>
        )}
      </Card>
    </section>
  );
}

const ASKED_KEY = 'sq-notif-asked';

/** Início: convite único para ligar as notificações (some quando liga ou fecha). */
export function NotificationInvite() {
  const prefs = useNotifPrefs();
  const [hidden, setHidden] = useState(() => localStorage.getItem(ASKED_KEY) === '1');
  if (prefs.on || hidden || notifySupport() !== 'ok') return null;
  const close = () => { localStorage.setItem(ASKED_KEY, '1'); setHidden(true); };
  return (
    <div className={cx('sq-rise mb-6 flex items-center gap-3 rounded-2xl border border-brand-500/40 bg-brand-500/10 px-4 py-3 text-sm')}>
      <Bell className="size-5 shrink-0 text-brand-500" />
      <span className="flex-1">{t('Quer lembretes da ofensiva, dos estudos, dos amigos, do ranking e do professor?')}</span>
      <Button size="sm" onClick={async () => { if (await turnOn()) close(); }}>{t('Ligar')}</Button>
      <button type="button" aria-label={t('Agora não')} onClick={close} className="rounded-full p-1 text-ink-400 hover:bg-ink-800"><X className="size-4" /></button>
    </div>
  );
}
