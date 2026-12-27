import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { AlertTriangle, ArrowDown, ArrowUp, ChevronDown, ChevronRight, FileUp, Merge, ShieldCheck, Trash2 } from 'lucide-react';
import { fmtMin, newId, nowIso, type Material } from '@sq/core';
import {
  ACCEPTED_EXTENSIONS,
  buildDraftStructure,
  draftToTrackTree,
  importFile,
  ImportError,
  sha256Hex,
  type DraftStructure,
  type DraftUnit,
  type ExtractionResult,
} from '@sq/ingest';
import { useApp } from '../lib/app';
import { useInvalidate, useSubjects } from '../lib/queries';
import { SUBJECT_COLORS } from './Library';
import { Badge, Button, Card, ErrorBox, Field, Input, Progress, Select, cx, useToast } from '../ui/kit';
import { Markdown } from '../ui/Markdown';
import { t, tn } from '../lib/i18n';

type Step = 'pick' | 'processing' | 'review';

export function ImportWizard() {
  const { repo } = useApp();
  const subjects = useSubjects();
  const invalidate = useInvalidate();
  const toast = useToast();
  const nav = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>('pick');
  const [subjectId, setSubjectId] = useState<string>('');
  const [newSubject, setNewSubject] = useState('');
  const [progress, setProgress] = useState<{ stage: string; value: number }>({ stage: '', value: 0 });
  const [error, setError] = useState<unknown>(null);
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; mime: string } | null>(null);
  const [extraction, setExtraction] = useState<ExtractionResult | null>(null);
  const [draft, setDraft] = useState<DraftStructure | null>(null);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const effectiveSubject = subjectId || (subjects.data?.[0]?.id ?? '');

  async function handleFile(f: File) {
    setError(null);
    if (!effectiveSubject && !newSubject.trim()) {
      setError(new Error(t('Escolha ou crie a disciplina antes de enviar o arquivo.')));
      return;
    }
    const bytes = new Uint8Array(await f.arrayBuffer());
    setFile({ name: f.name, bytes, mime: f.type || 'application/octet-stream' });
    setStep('processing');
    setProgress({ stage: t('Lendo o arquivo…'), value: 0.05 });
    try {
      const { pdfjsLib, renderPdfPageForOcr } = await import('../platform/pdf');
      const { ocrEngine } = await import('../platform/ocr');
      const ex = await importFile(f.name, bytes, {
        pdfjs: pdfjsLib,
        ocr: ocrEngine,
        renderPdfPage: renderPdfPageForOcr,
        onProgress: (done, total, stage) =>
          setProgress({
            stage: stage === 'ocr' ? t('Reconhecendo texto de páginas digitalizadas ({done}/{total})…', { done, total }) : t('Extraindo texto ({done}/{total} páginas)…', { done, total }),
            value: stage === 'ocr' ? 0.5 + (done / total) * 0.45 : (done / total) * 0.5,
          }),
      });
      setProgress({ stage: t('Organizando os assuntos…'), value: 0.97 });
      const d = buildDraftStructure(ex);
      setExtraction(ex);
      setDraft(d);
      setTitle(d.title);
      setStep('review');
    } catch (e) {
      setError(e instanceof ImportError ? e : new Error(t('Falha ao processar o arquivo: {erro}', { erro: String((e as Error)?.message ?? e) })));
      setStep('pick');
    }
  }

  async function create() {
    if (!draft || !extraction || !file) return;
    setSaving(true);
    try {
      let sid = effectiveSubject;
      if (newSubject.trim() || !sid) sid = (await repo.createSubject(newSubject.trim() || t('Geral'), SUBJECT_COLORS[(subjects.data?.length ?? 0) % SUBJECT_COLORS.length]!)).id;
      const sha = await sha256Hex(file.bytes);
      let material = await repo.findMaterialBySha(sid, sha);
      if (!material) {
        material = {
          id: newId('mat_'),
          subjectId: sid,
          title: title.trim() || draft.title,
          fileName: file.name,
          mimeType: file.mime,
          sizeBytes: file.bytes.length,
          sha256: sha,
          pageCount: extraction.pageCount,
          status: 'structured',
          warnings: draft.warnings,
          importedAt: nowIso(),
        } satisfies Material;
        await repo.saveMaterial(
          material,
          extraction.pages.map((p) => ({ materialId: material!.id, page: p.page, text: p.text, confidence: p.confidence })),
        );
      }
      const tree = draftToTrackTree(draft, { subjectId: sid, materialId: material.id, title: title.trim() || draft.title });
      await repo.saveTrackTree(tree);
      invalidate();
      toast(t('Trilha criada! Agora defina seu prazo e ritmo de estudo.'));
      // Back to a clean state: if this screen is shown again it must not reuse this import.
      setStep('pick');
      setDraft(null);
      setExtraction(null);
      setFile(null);
      setTitle('');
      nav(`/trilha/${tree.track.id}/plano?novo=1`);
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-8">
      <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Importar material')}</h1>
      <p className="mb-6 text-sm text-ink-400">{t('PDF, Word (.docx), PowerPoint (.pptx), texto (.txt/.md) ou fotos de páginas.')}</p>
      {error ? <div className="mb-4"><ErrorBox error={error} /></div> : null}

      {step === 'pick' && (
        <div className="space-y-5">
          <Card>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label={t('Disciplina')}>
                <Select value={newSubject ? '__new' : effectiveSubject} onChange={(e) => { if (e.target.value === '__new') setNewSubject(' '); else { setSubjectId(e.target.value); setNewSubject(''); } }}>
                  {(subjects.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  <option value="__new">{t('+ Nova disciplina…')}</option>
                </Select>
              </Field>
              {(newSubject || !(subjects.data ?? []).length) && (
                <Field label={t('Nome da nova disciplina')}>
                  <Input autoFocus value={newSubject.trimStart()} onChange={(e) => setNewSubject(e.target.value)} placeholder={t('Ex.: Biologia')} />
                </Field>
              )}
            </div>
          </Card>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) void handleFile(f); }}
            onClick={() => fileInput.current?.click()}
            className={cx('flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-16 text-center transition-colors', dragOver ? 'border-brand-400 bg-brand-500/10' : 'border-ink-600 hover:border-ink-500 hover:bg-ink-850')}
          >
            <FileUp className="mb-3 size-10 text-ink-400" />
            <div className="font-semibold">{t('Arraste o arquivo aqui ou clique para escolher')}</div>
            <div className="mt-1 text-sm text-ink-400">{ACCEPTED_EXTENSIONS.join(' ')} · {t('até 150 MB')}</div>
            <input ref={fileInput} type="file" hidden accept={ACCEPTED_EXTENSIONS.join(',')} data-testid="file-input" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); e.target.value = ''; }} />
          </div>
          <p className="flex items-start gap-2 text-xs text-ink-400">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-400" />
            {t('O arquivo é processado neste computador, inclusive o reconhecimento de texto em páginas digitalizadas. Nada é enviado para a internet nesta etapa.')}
          </p>
        </div>
      )}

      {step === 'processing' && (
        <Card className="py-10 text-center">
          <div className="mx-auto max-w-md">
            <div className="mb-1 font-semibold">{file?.name}</div>
            <div className="mb-4 text-sm text-ink-400">{progress.stage}</div>
            <Progress value={progress.value} />
          </div>
        </Card>
      )}

      {step === 'review' && draft && extraction && (
        <StructureReview draft={draft} setDraft={setDraft} extraction={extraction} title={title} setTitle={setTitle} onCancel={() => { setStep('pick'); setDraft(null); }} onCreate={create} saving={saving} />
      )}
    </div>
  );
}

function StructureReview(props: {
  draft: DraftStructure;
  setDraft: (d: DraftStructure) => void;
  extraction: ExtractionResult;
  title: string;
  setTitle: (t: string) => void;
  onCancel: () => void;
  onCreate: () => void;
  saving: boolean;
}) {
  const { draft, setDraft } = props;
  const [open, setOpen] = useState<string | null>(null);
  const update = (units: DraftUnit[]) => setDraft({ ...draft, units });
  const move = (i: number, d: -1 | 1) => {
    const u = [...draft.units];
    const j = i + d;
    if (j < 0 || j >= u.length) return;
    [u[i], u[j]] = [u[j]!, u[i]!];
    update(u);
  };
  const mergeIntoPrevious = (i: number) => {
    if (i === 0) return;
    const u = [...draft.units];
    const prev = u[i - 1]!;
    const cur = u[i]!;
    u[i - 1] = { ...prev, lessons: [...prev.lessons, ...cur.lessons], pageTo: Math.max(prev.pageTo, cur.pageTo), estMinutes: prev.estMinutes + cur.estMinutes };
    u.splice(i, 1);
    update(u);
  };
  const totalMin = draft.units.reduce((s, u) => s + u.lessons.reduce((a, l) => a + l.estMinutes, 0), 0);
  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-end gap-4">
          <Field label={t('Nome da trilha')} className="min-w-64 flex-1">
            <Input value={props.title} onChange={(e) => props.setTitle(e.target.value)} />
          </Field>
          <div className="flex gap-2 pb-1 text-xs">
            <Badge>{tn(props.extraction.pageCount, '{n} página', '{n} páginas')}</Badge>
            <Badge>{tn(draft.stats.words, '{n} palavra', '{n} palavras')}</Badge>
            <Badge tone="brand">{tn(draft.stats.definitions, '{n} definição', '{n} definições')}</Badge>
            <Badge tone="info">{tn(draft.stats.formulas, '{n} fórmula', '{n} fórmulas')}</Badge>
            <Badge tone="xp">{t('cerca de {tempo} de estudo', { tempo: fmtMin(totalMin) })}</Badge>
          </div>
        </div>
      </Card>

      {draft.warnings.length > 0 && (
        <Card className="border-xp-500/30 bg-xp-500/5">
          <div className="mb-2 flex items-center gap-2 font-semibold text-xp-400"><AlertTriangle className="size-4" /> {t('Pontos de atenção')}</div>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-200">
            {draft.warnings.map((w, i) => <li key={i}>{w.message}</li>)}
          </ul>
        </Card>
      )}

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">{t('Estrutura identificada')}</h2>
          <span className="text-xs text-ink-400">{t('Renomeie, reordene, junte ou remova partes antes de começar.')}</span>
        </div>
        <div className="space-y-2">
          {draft.units.map((u, i) => (
            <Card key={u.key} className="p-0">
              <div className="flex items-center gap-2 px-4 py-3">
                <button aria-label={t('Expandir')} onClick={() => setOpen(open === u.key ? null : u.key)} className="text-ink-400">{open === u.key ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}</button>
                <span className="w-7 shrink-0 text-sm font-semibold text-ink-400">{i + 1}.</span>
                <input aria-label={t('Título da unidade')} className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 font-semibold hover:bg-ink-800 focus:bg-ink-800 focus:outline-none" value={u.title} onChange={(e) => update(draft.units.map((x) => (x.key === u.key ? { ...x, title: e.target.value } : x)))} />
                <span className="hidden text-xs text-ink-400 md:inline">{t('p. {paginas}', { paginas: `${u.pageFrom}${u.pageTo !== u.pageFrom ? `–${u.pageTo}` : ''}` })} · {tn(u.lessons.length, '{n} lição', '{n} lições')} · {t('{n} min', { n: u.lessons.reduce((s, l) => s + l.estMinutes, 0) })}</span>
                <DifficultyPicker value={u.difficulty} onChange={(d) => update(draft.units.map((x) => (x.key === u.key ? { ...x, difficulty: d } : x)))} />
                <IconBtn label={t('Subir')} onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp className="size-4" /></IconBtn>
                <IconBtn label={t('Descer')} onClick={() => move(i, 1)} disabled={i === draft.units.length - 1}><ArrowDown className="size-4" /></IconBtn>
                <IconBtn label={t('Juntar com a anterior')} onClick={() => mergeIntoPrevious(i)} disabled={i === 0}><Merge className="size-4" /></IconBtn>
                <IconBtn label={t('Remover unidade')} danger onClick={() => update(draft.units.filter((x) => x.key !== u.key))}><Trash2 className="size-4" /></IconBtn>
              </div>
              {open === u.key && (
                <div className="space-y-2 border-t border-ink-700 px-4 py-3">
                  {u.lessons.map((l) => (
                    <details key={l.key} className="group rounded-xl bg-ink-900/60 px-3 py-2">
                      <summary className="flex cursor-pointer list-none items-center gap-2">
                        <ChevronRight className="size-3.5 text-ink-400 transition-transform group-open:rotate-90" />
                        <input aria-label={t('Título da lição')} className="min-w-0 flex-1 rounded bg-transparent px-1 text-sm hover:bg-ink-800 focus:bg-ink-800 focus:outline-none" value={l.title} onClick={(e) => e.preventDefault()} onChange={(e) => update(draft.units.map((x) => (x.key === u.key ? { ...x, lessons: x.lessons.map((y) => (y.key === l.key ? { ...y, title: e.target.value } : y)) } : x)))} />
                        {l.isExercises && <Badge tone="xp">{t('exercícios do material')}</Badge>}
                        {l.concepts.length > 0 && <Badge tone="brand">{t('{n} def.', { n: l.concepts.length })}</Badge>}
                        <span className="text-xs text-ink-400">{t('p. {paginas}', { paginas: l.pageFrom })} · {t('{n} min', { n: l.estMinutes })}</span>
                        <IconBtn label={t('Remover lição')} danger onClick={() => update(draft.units.map((x) => (x.key === u.key ? { ...x, lessons: x.lessons.filter((y) => y.key !== l.key) } : x)).filter((x) => x.lessons.length))}><Trash2 className="size-3.5" /></IconBtn>
                      </summary>
                      <div className="mt-2 max-h-72 overflow-y-auto rounded-lg border border-ink-700 bg-ink-950/60 p-3">
                        <Markdown className="text-sm">{l.text || t('_(sem texto)_')}</Markdown>
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={props.onCancel}>{t('Cancelar')}</Button>
        <Button size="lg" loading={props.saving} disabled={!draft.units.length} onClick={props.onCreate}>{t('Criar trilha')}</Button>
      </div>
    </div>
  );
}

function IconBtn({ children, label, onClick, disabled, danger }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }} className={cx('rounded-lg p-1.5 text-ink-400 disabled:opacity-25', danger ? 'hover:bg-danger-500/15 hover:text-danger-400' : 'hover:bg-ink-700 hover:text-ink-100')}>
      {children}
    </button>
  );
}

function DifficultyPicker({ value, onChange }: { value: number; onChange: (d: 1 | 2 | 3 | 4 | 5) => void }) {
  const labels = ['', t('Muito fácil'), t('Fácil'), t('Médio'), t('Difícil'), t('Muito difícil')];
  return (
    <div className="flex items-center gap-0.5" title={t('Dificuldade: {nivel}', { nivel: labels[value] ?? '' })}>
      {[1, 2, 3, 4, 5].map((d) => (
        <button key={d} type="button" aria-label={t('Dificuldade {n}', { n: d })} onClick={() => onChange(d as 1)} className={cx('h-3 w-1.5 rounded-sm', d <= value ? (value >= 4 ? 'bg-danger-400' : value >= 3 ? 'bg-xp-400' : 'bg-brand-400') : 'bg-ink-600')} />
      ))}
    </div>
  );
}
