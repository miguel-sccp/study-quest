import { useState, useSyncExternalStore } from 'react';
import { Lock } from 'lucide-react';
import { SleepyCat } from './SleepyCat';
import { cx } from './kit';
import { CAT_BREEDS, breedFor, onBreedChange, setStoredBreed, storedBreed, type CatBreedId } from '../lib/catBreeds';
import { breedPhrase } from '../lib/catPhrases';
import { openPremiumSite, usePlan } from '../lib/premium';
import { t } from '../lib/i18n';

/** Raça do gatinho que aparece agora (a escolhida, se a pessoa puder usar; senão a padrão). Muda na hora ao escolher outra. */
export function useCatBreed() {
  const premium = !!usePlan();
  const stored = useSyncExternalStore(onBreedChange, storedBreed);
  return breedFor(stored, premium);
}

/** Escolha da raça do gatinho. Fica na telinha que abre ao tocar no gatinho do Início (antes ficava em Configurações). */
export function CatBreedPicker() {
  const premium = !!usePlan();
  const current = useCatBreed();
  // Quem está falando: a raça escolhida ou a que está debaixo do mouse. Cada toque na mesma raça mostra a próxima fala.
  const [said, setSaid] = useState<{ id: CatBreedId; n: number } | null>(null);
  const speaker = CAT_BREEDS.find((b) => b.id === said?.id) ?? current;
  const line = breedPhrase(speaker.id, said?.n ?? 0);
  const speak = (id: CatBreedId, next: boolean) => setSaid((s) => (s?.id === id ? (next ? { id, n: s.n + 1 } : s) : { id, n: 0 }));
  return (
    <div>
      <div className="mb-1 flex items-center gap-2 text-sm font-medium">
        {t('Raça do gatinho')} {!premium && <span className="inline-flex items-center gap-1 text-xs text-ink-400"><Lock className="size-3" /> Premium</span>}
      </div>
      <p className="mb-3 text-xs text-ink-400">{t('O gatinho dorme enrolado e acorda com as cores da raça quando você abre o app.')}</p>
      <p className="mb-3 flex min-h-[4.25rem] flex-col justify-center rounded-xl bg-campo px-4 py-2.5 text-white" aria-live="polite">
        <span className="text-xs text-white/80">{speaker.id === 'padrao' ? t('Padrão') : t(speaker.label)}</span>
        <span key={line} className="font-semibold leading-snug" data-fala-raca>{line}</span>
      </p>
      <div role="radiogroup" aria-label={t('Raça do gatinho')} className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {CAT_BREEDS.map((b) => {
          const locked = b.premium && !premium;
          const selected = current.id === b.id;
          return (
            <button key={b.id} type="button" role="radio" aria-checked={selected} title={locked ? t('{nome} (Premium)', { nome: t(b.label) }) : t(b.label)}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') speak(b.id, false); }}
              onClick={() => { speak(b.id, true); if (locked) void openPremiumSite(); else setStoredBreed(b.id); }}
              className={cx('relative flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-center text-[11px] font-medium', selected ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700 hover:bg-ink-800', locked && 'opacity-50')}>
              <SleepyCat breed={b} awake size={76} title={t(b.label)} />
              <span>{b.id === 'padrao' ? t('Padrão') : t(b.label)}</span>
              {locked && <Lock className="absolute right-1.5 top-1.5 size-3 text-ink-400" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
