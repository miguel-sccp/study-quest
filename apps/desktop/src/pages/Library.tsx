import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BookOpen, FileText, FolderPlus, Pencil, Sparkles, Trash2, Upload } from 'lucide-react';
import { useApp } from '../lib/app';
import { useInvalidate, useSubjects } from '../lib/queries';
import { Badge, Button, Card, Empty, Field, Input, Modal, Spinner, useToast } from '../ui/kit';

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
      toast('Excluído.');
    },
  });

  if (subjects.isLoading || data.isLoading) return <div className="p-8"><Spinner /></div>;
  const list = subjects.data ?? [];
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8 sm:py-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Biblioteca</h1>
          <p className="text-sm text-ink-400">Disciplinas, trilhas e materiais importados.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setEditing({ name: '' })}><FolderPlus className="size-4" /> Nova disciplina</Button>
          <Link to="/importar"><Button variant="secondary"><Upload className="size-4" /> Importar material</Button></Link>
          <Link to="/estudar"><Button><Sparkles className="size-4" /> Estudar um tema</Button></Link>
        </div>
      </header>
      {list.length === 0 ? (
        <Empty icon={<BookOpen className="size-10" />} title="Nenhuma disciplina ainda" action={<div className="flex flex-wrap justify-center gap-2"><Link to="/estudar"><Button>Estudar um tema</Button></Link><Link to="/importar"><Button variant="secondary">Importar material</Button></Link></div>}>
          Escolha uma matéria e um tema para a IA montar a trilha, ou importe seu próprio material.
        </Empty>
      ) : (
        <div className="space-y-6">
          {list.map((s) => {
            const tracks = data.data!.tracks.filter((t) => t.subjectId === s.id);
            const materials = data.data!.materials.filter((m) => m.subjectId === s.id);
            return (
              <Card key={s.id}>
                <div className="mb-4 flex items-center gap-3">
                  <span className="size-3 rounded-full" style={{ background: s.color }} />
                  <h2 className="flex-1 text-lg font-semibold">{s.name}</h2>
                  <button className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-700 hover:text-ink-100" aria-label="Renomear" onClick={() => setEditing({ id: s.id, name: s.name })}><Pencil className="size-4" /></button>
                  <button className="rounded-lg p-1.5 text-ink-400 hover:bg-danger-500/15 hover:text-danger-400" aria-label="Excluir disciplina" onClick={() => setConfirm({ kind: 'subject', id: s.id, name: s.name })}><Trash2 className="size-4" /></button>
                </div>
                <div className="grid gap-6 md:grid-cols-2">
                  <div>
                    <div className="mb-2 text-sm font-semibold text-ink-200">Trilhas</div>
                    {tracks.length === 0 && <p className="text-sm text-ink-400">Nenhuma trilha.</p>}
                    <ul className="space-y-1.5">
                      {tracks.map((t) => (
                        <li key={t.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-ink-800">
                          <Link to={`/trilha/${t.id}`} className="flex-1 truncate text-sm font-medium hover:text-brand-300">{t.title}</Link>
                          {t.status !== 'active' && <Badge>{t.status === 'draft' ? 'rascunho' : 'arquivada'}</Badge>}
                          <button aria-label="Excluir trilha" className="p-1 text-ink-500 hover:text-danger-400" onClick={() => setConfirm({ kind: 'track', id: t.id, name: t.title })}><Trash2 className="size-3.5" /></button>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="mb-2 text-sm font-semibold text-ink-200">Materiais</div>
                    {materials.length === 0 && <p className="text-sm text-ink-400">Nenhum material.</p>}
                    <ul className="space-y-1.5">
                      {materials.map((m) => (
                        <li key={m.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-ink-800">
                          <FileText className="size-4 shrink-0 text-ink-400" />
                          <span className="flex-1 truncate text-sm" title={m.fileName}>{m.title}</span>
                          <span className="text-xs text-ink-500">{m.pageCount} p.</span>
                          {m.warnings.length > 0 && <Badge tone="xp" className="cursor-help" >{m.warnings.length} aviso(s)</Badge>}
                          <button aria-label="Excluir material" className="p-1 text-ink-500 hover:text-danger-400" onClick={() => setConfirm({ kind: 'material', id: m.id, name: m.title })}><Trash2 className="size-3.5" /></button>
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
        title="Confirmar exclusão"
        footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>Cancelar</Button><Button variant="danger" loading={del.isPending} onClick={() => del.mutate()}>Excluir</Button></>}
      >
        <p className="text-sm text-ink-300">
          {confirm?.kind === 'subject' && <>Excluir a disciplina <b>{confirm.name}</b> apaga também <b>todas as suas trilhas, materiais e o progresso</b> associado.</>}
          {confirm?.kind === 'track' && <>Excluir a trilha <b>{confirm?.name}</b> apaga suas lições, exercícios e o progresso nela. O material importado continua salvo.</>}
          {confirm?.kind === 'material' && <>Excluir o material <b>{confirm?.name}</b>? As trilhas criadas a partir dele continuam existindo, mas perdem o acesso ao texto original.</>}
          {' '}Essa ação não pode ser desfeita (a menos que você restaure um backup).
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
      if (!n) throw new Error('Informe um nome.');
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
    <Modal open={open} onClose={onClose} title={value?.id ? 'Renomear disciplina' : 'Nova disciplina'} footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button loading={save.isPending} onClick={() => save.mutate()}>Salvar</Button></>}>
      <Field label="Nome">
        <Input autoFocus defaultValue={current} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Biologia, Redes de Computadores" onKeyDown={(e) => e.key === 'Enter' && save.mutate()} />
      </Field>
      {save.error && <p className="mt-2 text-sm text-danger-400">{String((save.error as Error).message)}</p>}
    </Modal>
  );
}
