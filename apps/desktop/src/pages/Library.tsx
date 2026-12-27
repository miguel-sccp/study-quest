import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BookOpen, FileText, FolderPlus, Pencil, Search, Trash2, Upload } from 'lucide-react';
import { useApp } from '../lib/app';
import { useInvalidate, useSubjects } from '../lib/queries';
import { Badge, Button, Card, Empty, Field, Input, Modal, Spinner, useToast } from '../ui/kit';
import { t, tn } from '../lib/i18n';

/** Frase traduzida com partes em negrito: cada {nome} da frase vira <b>{partes.nome}</b>. */
function boldParts(s: string, parts: Record<string, React.ReactNode>) {
  return s.split(/\{(\w+)\}/).map((p, i) => (i % 2 ? <b key={i}>{parts[p]}</b> : p));
}

export const SUBJECT_COLORS = ['#4be3a3', '#7cc4ff', '#b99bff', '#fbc85a', '#ff8a8a', '#f0abfc', '#5eead4', '#fdba74'];

export function Library() {
  const { repo } = useApp();
  const subjects = useSubjects();
  const invalidate = useInvalidate();
  const toast = useToast();
  const data = useQuery({
    queryKey: ['library'],
    queryFn: async () => ({ tracks: await repo.listTracks(), materials: await repo.listMaterials() }),
  });
  const [editing, setEditing] = useState<{ id?: string; name: string } | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'track' | 'material' | 'subject'; id: string; name: string } | null>(null);
  const del = useMutation({
    mutationFn: async () => {
      if (!confirm) return;
      if (confirm.kind === 'track') await repo.deleteTrack(confirm.id);
      if (confirm.kind === 'material') await repo.deleteMaterial(confirm.id);
      if (confirm.kind === 'subject') await repo.deleteSubject(confirm.id);
    },
    onSuccess: () => {
      setConfirm(null);
      invalidate();
      toast(t('Excluído.'));
    },
  });

  if (subjects.isLoading || data.isLoading) return <div className="p-8"><Spinner /></div>;
  const list = subjects.data ?? [];
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8 sm:py-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Biblioteca')}</h1>
          <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-ink-400">{t('Disciplinas, trilhas e materiais importados.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setEditing({ name: '' })}><FolderPlus className="size-4" /> {t('Nova disciplina')}</Button>
          <Link to="/importar"><Button variant="secondary"><Upload className="size-4" /> {t('Importar material')}</Button></Link>
          <Link to="/estudar"><Button><Search className="size-4" /> {t('Estudar um tema')}</Button></Link>
        </div>
      </header>
      {list.length === 0 ? (
        <Empty icon={<BookOpen className="size-10" />} title={t('Nenhuma disciplina ainda')} action={<div className="flex flex-wrap justify-center gap-2"><Link to="/estudar"><Button>{t('Estudar um tema')}</Button></Link><Link to="/importar"><Button variant="secondary">{t('Importar material')}</Button></Link></div>}>
          {t('Escolha uma matéria e um tema, ou importe seu próprio material.')}
        </Empty>
      ) : (
        <div className="space-y-6">
          {list.map((s) => {
            const tracks = data.data!.tracks.filter((tr) => tr.subjectId === s.id);
            const materials = data.data!.materials.filter((m) => m.subjectId === s.id);
            return (
              <Card key={s.id}>
                <div className="mb-4 flex items-center gap-3">
                  <span className="size-3 rounded-full" style={{ background: s.color }} />
                  <h2 className="flex-1 text-[22px] font-bold tracking-[-0.01em]">{s.name}</h2>
                  <button className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-700 hover:text-ink-100" aria-label={t('Renomear')} onClick={() => setEditing({ id: s.id, name: s.name })}><Pencil className="size-4" /></button>
                  <button className="rounded-lg p-1.5 text-ink-400 hover:bg-danger-500/15 hover:text-danger-400" aria-label={t('Excluir disciplina')} onClick={() => setConfirm({ kind: 'subject', id: s.id, name: s.name })}><Trash2 className="size-4" /></button>
                </div>
                <div className="grid gap-6 md:grid-cols-2">
                  <div>
                    <div className="mb-2 text-sm font-semibold text-ink-200">{t('Trilhas')}</div>
                    {tracks.length === 0 && <p className="text-sm text-ink-400">{t('Nenhuma trilha.')}</p>}
                    <ul className="space-y-1.5">
                      {tracks.map((tr) => (
                        <li key={tr.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-ink-800">
                          <Link to={`/trilha/${tr.id}`} className="flex-1 truncate text-sm font-medium hover:text-brand-300">{tr.title}</Link>
                          {tr.status !== 'active' && <Badge>{tr.status === 'draft' ? t('rascunho') : t('arquivada')}</Badge>}
                          <button aria-label={t('Excluir trilha')} className="p-1 text-ink-500 hover:text-danger-400" onClick={() => setConfirm({ kind: 'track', id: tr.id, name: tr.title })}><Trash2 className="size-3.5" /></button>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="mb-2 text-sm font-semibold text-ink-200">{t('Materiais')}</div>
                    {materials.length === 0 && <p className="text-sm text-ink-400">{t('Nenhum material.')}</p>}
                    <ul className="space-y-1.5">
                      {materials.map((m) => (
                        <li key={m.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-ink-800">
                          <FileText className="size-4 shrink-0 text-ink-400" />
                          <span className="flex-1 truncate text-sm" title={m.fileName}>{m.title}</span>
                          <span className="text-xs text-ink-500">{t('{n} p.', { n: m.pageCount })}</span>
                          {m.warnings.length > 0 && <Badge tone="xp" className="cursor-help" >{tn(m.warnings.length, '{n} aviso', '{n} avisos')}</Badge>}
                          <button aria-label={t('Excluir material')} className="p-1 text-ink-500 hover:text-danger-400" onClick={() => setConfirm({ kind: 'material', id: m.id, name: m.title })}><Trash2 className="size-3.5" /></button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <SubjectModal value={editing} onClose={() => setEditing(null)} />
      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={t('Confirmar exclusão')}
        footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>{t('Cancelar')}</Button><Button variant="danger" loading={del.isPending} onClick={() => del.mutate()}>{t('Excluir')}</Button></>}
      >
        <p className="text-sm text-ink-300">
          {confirm?.kind === 'subject' && boldParts(t('Excluir a disciplina {nome} apaga também {tudo} associado.'), { nome: confirm.name, tudo: t('todas as suas trilhas, materiais e o progresso') })}
          {confirm?.kind === 'track' && boldParts(t('Excluir a trilha {nome} apaga suas lições, exercícios e o progresso nela. O material importado continua salvo.'), { nome: confirm?.name })}
          {confirm?.kind === 'material' && boldParts(t('Excluir o material {nome}? As trilhas criadas a partir dele continuam existindo, mas perdem o acesso ao texto original.'), { nome: confirm?.name })}
          {' '}{t('Essa ação não pode ser desfeita (a menos que você restaure um backup).')}
        </p>
      </Modal>
    </div>
  );
}

function SubjectModal({ value, onClose }: { value: { id?: string; name: string } | null; onClose: () => void }) {
  const { repo } = useApp();
  const invalidate = useInvalidate();
  const [name, setName] = useState('');
  const open = !!value;
  const current = value?.name ?? '';
  const save = useMutation({
    mutationFn: async () => {
      const n = (name || current).trim();
      if (!n) throw new Error(t('Informe um nome.'));
      if (value?.id) await repo.updateSubject(value.id, { name: n });
      else await repo.createSubject(n, SUBJECT_COLORS[Math.floor(Math.random() * SUBJECT_COLORS.length)]!);
    },
    onSuccess: () => {
      invalidate();
      setName('');
      onClose();
    },
  });
  return (
    <Modal open={open} onClose={onClose} title={value?.id ? t('Renomear disciplina') : t('Nova disciplina')} footer={<><Button variant="ghost" onClick={onClose}>{t('Cancelar')}</Button><Button loading={save.isPending} onClick={() => save.mutate()}>{t('Salvar')}</Button></>}>
      <Field label={t('Nome')}>
        <Input autoFocus defaultValue={current} onChange={(e) => setName(e.target.value)} placeholder={t('Ex.: Biologia, Redes de Computadores')} onKeyDown={(e) => e.key === 'Enter' && save.mutate()} />
      </Field>
      {save.error && <p className="mt-2 text-sm text-danger-400">{String((save.error as Error).message)}</p>}
    </Modal>
  );
}
