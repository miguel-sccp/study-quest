import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Camera, Crown, Info, Lock, PenLine } from 'lucide-react';
import { ENEM_COMPETENCIES, ESSAY_MAX_CHARS, ESSAY_MIN_WORDS, countWords } from '@sq/core';
import { useApp } from '../lib/app';
import { aiErrorText, aiSupported, useAi } from '../lib/ai';
import { FREE_PER_WEEK, gradeEssay, useEssays, useRefreshEnem, useWeeklyGate, type EssayRecord } from '../lib/enem';
import { openPremiumSite } from '../lib/premium';
import { photoToDataUrl, transcribeEssayPhoto } from '../lib/essayPhoto';
import { Badge, Button, Card, Field, Input, Progress, SectionTitle, Select, Spinner, Textarea, cx, useToast } from '../ui/kit';
import { fmtDate, t } from '../lib/i18n';
import { GUESSED_THEMES, PAST_ENEM_THEMES, decodeChoice, encodeChoice, themeText, type ThemeChoice } from '../lib/essayThemes';

const fmt = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'short' });

export function EssayPage() {
  const { repo } = useApp();
  const router = useAi();
  const toast = useToast();
  const essays = useEssays(repo);
  const refresh = useRefreshEnem();
  const gate = useWeeklyGate(essays.data?.map((e) => e.createdAt));
  const [choice, setChoice] = useState<ThemeChoice>({ kind: 'livre' });
  const [freeTheme, setFreeTheme] = useState('');
  const theme = themeText(choice, freeTheme);
  const [text, setText] = useState('');
  const [open, setOpen] = useState<EssayRecord | null>(null);
  const words = countWords(text);
  const photoInput = useRef<HTMLInputElement>(null);
  const readPhoto = useMutation({
    mutationFn: async (file: File) => transcribeEssayPhoto(await photoToDataUrl(file)),
    onSuccess: (txt) => {
      setText(txt.slice(0, ESSAY_MAX_CHARS));
      toast(t('Pronto! Confira o texto lido e arrume o que a IA leu errado antes de corrigir.'));
    },
    onError: (e) => toast(aiErrorText(e), 'danger'),
  });

  const grade = useMutation({
    mutationFn: () => gradeEssay(repo, router, theme, text),
    onSuccess: async (rec) => {
      await refresh();
      setOpen(rec);
      document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
    },
    onError: (e) => toast(aiErrorText(e), 'danger'),
  });

  if (essays.isLoading) return <div className="p-8"><Spinner /></div>;

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-6 sm:px-8 sm:py-8">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Redação ENEM')}</h1>
          {gate.premium ? <Badge tone="brand">{t('Premium: ilimitado')}</Badge> : <Badge>{gate.used >= FREE_PER_WEEK ? t('Grátis: {n} correção por semana · já usada', { n: FREE_PER_WEEK }) : t('Grátis: {n} correção por semana · disponível', { n: FREE_PER_WEEK })}</Badge>}
        </div>
        <p className="text-sm text-ink-400">{t('Escreva ou cole sua redação. A IA dá uma nota de 0 a 1000 nas 5 competências do ENEM e mostra o que melhorar.')}</p>
      </header>

      {open && <EssayResult rec={open} onClose={() => setOpen(null)} />}

      {!open && (
        <Card className="space-y-4">
          <Field label={t('Escolha o tema')}>
            <Select value={encodeChoice(choice)} onChange={(e) => setChoice(decodeChoice(e.target.value))}>
              <option value="livre">{t('Tema livre (você escreve o tema)')}</option>
              <optgroup label={t('Temas que já caíram no Enem')}>
                {PAST_ENEM_THEMES.map((th) => <option key={th.year} value={`enem:${th.year}`}>{th.year}: {th.theme}</option>)}
              </optgroup>
              <optgroup label={t('Palpites do Study Quest (não são oficiais)')}>
                {GUESSED_THEMES.map((th, i) => <option key={th} value={`palpite:${i}`}>{t('Palpite: {tema}', { tema: th })}</option>)}
              </optgroup>
            </Select>
          </Field>
          {choice.kind === 'livre' && (
            <Field label={t('Seu tema')}>
              <Input value={freeTheme} onChange={(e) => setFreeTheme(e.target.value)} placeholder={t('Ex.: Valorização de comunidades tradicionais')} maxLength={300} />
            </Field>
          )}
          {choice.kind === 'enem' && <p className="text-sm text-ink-300"><b>{t('Enem {ano}:', { ano: choice.year })}</b> {theme}</p>}
          {choice.kind === 'palpite' && (
            <p className="flex gap-2 text-sm text-ink-300"><Info className="mt-0.5 size-4 shrink-0" /> <span><b>{t('Palpite:')}</b> {t('{tema}. É um assunto em debate escolhido para treinar, não um tema oficial nem uma previsão garantida.', { tema: theme })}</span></p>
          )}
          <div className="flex flex-col items-start gap-2 rounded-xl border border-ink-700 bg-ink-850 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
            <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) readPhoto.mutate(f); }} />
            <Button size="sm" variant="secondary" loading={readPhoto.isPending} disabled={!aiSupported} onClick={() => photoInput.current?.click()}><Camera className="size-4" /> {readPhoto.isPending ? t('Lendo a foto…') : t('Ler redação de uma foto')}</Button>
            <span className="text-xs text-ink-400 sm:min-w-0 sm:flex-1">{t('Escreveu no papel? Tire uma foto da folha e a IA passa o texto para cá. A foto não é guardada, e ler a foto não gasta a correção da semana.')}</span>
          </div>
          <Field label={t('Sua redação')} hint={<span className={cx(words < ESSAY_MIN_WORDS && 'text-danger-400')}>{words < ESSAY_MIN_WORDS ? t('{palavras} palavras (mínimo {min}) · o ENEM pede de 7 a 30 linhas', { palavras: words, min: ESSAY_MIN_WORDS }) : t('{palavras} palavras · o ENEM pede de 7 a 30 linhas', { palavras: words })}</span>}>
            <Textarea value={text} onChange={(e) => setText(e.target.value.slice(0, ESSAY_MAX_CHARS))} rows={16} placeholder={t('Introdução, desenvolvimento e conclusão com proposta de intervenção…')} className="leading-relaxed" />
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            {gate.allowed ? (
              <Button loading={grade.isPending} disabled={!aiSupported || words < ESSAY_MIN_WORDS} onClick={() => grade.mutate()}><PenLine className="size-4" /> {t('Corrigir redação')}</Button>
            ) : (
              <Button onClick={() => void openPremiumSite()}><Crown className="size-4" /> {t('Torne-se Premium para corrigir mais')}</Button>
            )}
            {!gate.allowed && <span className="inline-flex items-center gap-1 text-sm text-ink-400"><Lock className="size-3.5" /> {t('Você já usou a correção grátis desta semana.')}</span>}
            {!aiSupported && <span className="text-sm text-ink-400">{t('A correção usa a IA, disponível no app instalado.')}</span>}
            {grade.isPending && <span className="text-sm text-ink-400">{t('Corrigindo… leva uns 20 segundos.')}</span>}
          </div>
        </Card>
      )}

      {(essays.data ?? []).length > 0 && (
        <section>
          <SectionTitle>{t('Redações corrigidas')}</SectionTitle>
          <div className="space-y-2">
            {essays.data!.map((e) => (
              <button key={e.id} onClick={() => { setOpen(e); document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' }); }} className="flex w-full items-center gap-4 rounded-xl border border-ink-700 bg-ink-850 px-4 py-3 text-left hover:border-ink-600">
                <span className="w-14 shrink-0 text-xl font-bold tabular-nums">{e.grade.total}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{e.theme || t('Sem tema informado')}</span>
                <span className="shrink-0 text-xs text-ink-400">{fmt(e.createdAt)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function EssayResult({ rec, onClose }: { rec: EssayRecord; onClose: () => void }) {
  const g = rec.grade;
  return (
    <Card className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-sm text-ink-400">{rec.theme || t('Sem tema informado')} · {fmt(rec.createdAt)}</div>
          <div className="mt-1 text-5xl font-bold tabular-nums tracking-tight">{g.total}<span className="text-xl font-medium text-ink-400"> / 1000</span></div>
        </div>
        <Button variant="secondary" onClick={onClose}>{t('Escrever outra')}</Button>
      </div>
      {g.zeroReason && <p className="rounded-xl bg-danger-500/10 px-4 py-3 text-sm text-danger-400">{t('Nota zero: {motivo}', { motivo: g.zeroReason })}</p>}
      {g.summary && <p className="text-[15px] leading-relaxed">{g.summary}</p>}
      <ol className="space-y-5">
        {g.competencies.map((c, i) => (
          <li key={i}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{t('Competência {n}', { n: i + 1 })}</span>
              <span className="tabular-nums font-semibold">{c.score} <span className="text-sm font-normal text-ink-400">/ 200</span></span>
            </div>
            <div className="text-xs text-ink-400">{ENEM_COMPETENCIES[i]}</div>
            <Progress value={c.score / 200} className="mt-2" color={c.score >= 160 ? 'brand' : c.score >= 100 ? 'xp' : 'danger'} />
            {c.comment && <p className="mt-2 text-sm text-ink-200">{c.comment}</p>}
            {c.improve && <p className="mt-1 text-sm text-ink-300"><b className="text-brand-400">{t('Para melhorar:')}</b> {c.improve}</p>}
          </li>
        ))}
      </ol>
      {g.strengths.length > 0 && (
        <div>
          <div className="mb-1 font-semibold">{t('Pontos fortes')}</div>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-200">{g.strengths.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
      )}
      <p className="flex gap-2 text-xs text-ink-400"><Info className="mt-0.5 size-3.5 shrink-0" /> {t('Nota estimada pela IA para você treinar. Não é a correção oficial do ENEM.')}</p>
    </Card>
  );
}
