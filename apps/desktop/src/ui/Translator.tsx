import { useState } from 'react';
import { ArrowLeftRight, Languages, Volume2, X } from 'lucide-react';
import { useAi, aiErrorText } from '../lib/ai';
import { IDIOMAS, idioma, translate } from '../lib/translator';
import { speechSupported } from '../lib/speech';
import { Markdown } from './Markdown';
import { Button } from './kit';
import { t } from '../lib/i18n';

function speak(text: string, lang: string) {
  if (!speechSupported || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

/** Tradutorzinho das lições de idioma. */
export function Translator({ studied, onClose }: { studied: string; onClose?: () => void }) {
  const router = useAi();
  const [from, setFrom] = useState('pt');
  const [to, setTo] = useState(studied === 'pt' ? 'en' : studied);
  const [text, setText] = useState('');
  const [out, setOut] = useState<{ translation: string; tip: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function go() {
    if (!text.trim()) return;
    setBusy(true);
    setError('');
    try {
      setOut(await translate(router, text, from, to));
    } catch (e) {
      setError(aiErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  function swap() {
    setFrom(to);
    setTo(from);
    if (out?.translation) { setText(out.translation); setOut(null); }
  }

  const select = (value: string, onChange: (v: string) => void, label: string) => (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="rounded-lg border border-ink-700 bg-ink-900 px-2 py-1 text-[13px] text-ink-100">
      {IDIOMAS.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
    </select>
  );

  return (
    <section aria-label={t('Tradutorzinho')} className="mt-12 overflow-hidden rounded-2xl border border-ink-700 bg-ink-850">
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-700 px-4 py-3">
        <Languages className="size-4 text-brand-400" />
        <span className="inline-block text-[14px] font-semibold first-letter:uppercase">{t('tradutorzinho')}</span>
        <span className="flex-1" />
        {select(from, setFrom, t('Traduzir de'))}
        <button aria-label={t('Trocar os idiomas')} onClick={swap} className="rounded-full p-1 text-ink-400 hover:bg-ink-800 hover:text-ink-100"><ArrowLeftRight className="size-4" /></button>
        {select(to, setTo, t('Traduzir para'))}
        {onClose && <button aria-label={t('Fechar tradutorzinho')} onClick={onClose} className="rounded-full p-1 text-ink-400 hover:bg-ink-800 hover:text-ink-100"><X className="size-4" /></button>}
      </div>
      <textarea aria-label={t('Texto para traduzir')} value={text} onChange={(e) => setText(e.target.value)} rows={3}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void go(); } }}
        placeholder={t('Escreva em {idioma}…', { idioma: idioma(from).label.toLowerCase() })}
        className="block w-full resize-y bg-ink-900 px-4 py-3 text-[16px] text-ink-100 outline-none" />
      <div className="flex items-center gap-2 border-t border-ink-700 px-4 py-3">
        <Button size="sm" loading={busy} disabled={busy || !text.trim()} onClick={() => void go()}>{t('Traduzir')}</Button>
        {speechSupported && text.trim() && <Button size="sm" variant="ghost" onClick={() => speak(text, idioma(from).voice)}><Volume2 className="size-4" /> {t('Ouvir')}</Button>}
      </div>
      {error && <div className="border-t border-ink-700 px-4 py-3 text-[14px] text-danger-400 whitespace-pre-wrap">{error}</div>}
      {out && (
        <div className="border-t border-ink-700 px-5 py-4">
          <div className="flex items-start gap-2">
            <p className="flex-1 text-[18px] font-medium leading-7 text-ink-100">{out.translation}</p>
            {speechSupported && <button aria-label={t('Ouvir a tradução')} onClick={() => speak(out.translation, idioma(to).voice)} className="rounded-full p-1.5 text-ink-400 hover:bg-ink-800 hover:text-ink-100"><Volume2 className="size-4" /></button>}
          </div>
          {out.tip && <Markdown className="mt-2 text-[14px] leading-6 text-ink-300">{out.tip}</Markdown>}
        </div>
      )}
    </section>
  );
}
