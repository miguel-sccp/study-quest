import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Flag, ShieldCheck, X } from 'lucide-react';
import { listPendingPhotos, moderatePhoto, useIsModerator } from '../lib/photo';
import { Button, Card, Empty, Spinner, useToast } from '../ui/kit';

/** Fila de fotos de perfil para aprovar ou recusar. Só aparece para quem está em public.moderators. */
export function ModerationPage() {
  const mod = useIsModerator();
  const qc = useQueryClient();
  const toast = useToast();
  const pending = useQuery({ queryKey: ['photo', 'pending'], queryFn: listPendingPhotos, enabled: !!mod.data });
  const decide = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: 'aprovada' | 'recusada' }) => moderatePhoto(userId, status),
    onSuccess: async (_r, v) => {
      await qc.invalidateQueries({ queryKey: ['photo'] });
      toast(v.status === 'aprovada' ? 'Foto aprovada.' : 'Foto recusada.');
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });

  if (mod.isLoading) return <div className="p-8"><Spinner /></div>;
  if (!mod.data) return <div className="mx-auto max-w-xl p-8"><Card className="p-6 text-sm text-ink-300">Esta tela é só para moderadores.</Card></div>;

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-8 sm:py-8">
      <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><ShieldCheck className="size-6 text-brand-500" /> Moderação de fotos</h1>
      <p className="text-sm text-ink-400">Aqui ficam as fotos com 10 denúncias de nudez, nazismo ou racismo (primeiro) e as que a IA não conseguiu decidir. Elas já estão escondidas. Se for nudez de menor de idade, não baixe nem repasse: recuse e denuncie na SaferNet (denuncie.org.br).</p>
      {pending.isLoading && <Spinner />}
      {pending.data?.length === 0 && <Empty title="Nada para revisar">Quando alguém enviar ou denunciar uma foto, ela aparece aqui.</Empty>}
      <div className="grid gap-3 sm:grid-cols-2">
        {pending.data?.map((p) => (
          <Card key={p.userId} className="flex items-center gap-4 p-4">
            {p.url ? <img src={p.url} alt="Foto para revisar" className="size-24 shrink-0 rounded-xl object-cover" /> : <div className="grid size-24 place-items-center rounded-xl bg-ink-800 text-xs text-ink-400">sem arquivo</div>}
            <div className="min-w-0 flex-1 space-y-2">
              <div className="text-xs text-ink-400">Enviada em {new Date(p.updatedAt).toLocaleString('pt-BR')}</div>
              {p.flagged && <div className="flex items-center gap-1 text-xs font-semibold text-danger-400"><Flag className="size-3" /> Denunciada</div>}
              {p.reports > 0 && (
                <div className="text-xs text-ink-300">
                  {(['nudez', 'nazismo', 'racismo', 'outro'] as const).filter((k) => p.reasons[k] > 0).map((k) => `${p.reasons[k]} por ${k === 'outro' ? 'outro motivo' : k}`).join(', ')}
                </div>
              )}
              <div className="flex gap-2">
                <Button size="sm" loading={decide.isPending && decide.variables?.userId === p.userId && decide.variables.status === 'aprovada'} onClick={() => decide.mutate({ userId: p.userId, status: 'aprovada' })}><Check className="size-3.5" /> Aprovar</Button>
                <Button size="sm" variant="danger" loading={decide.isPending && decide.variables?.userId === p.userId && decide.variables.status === 'recusada'} onClick={() => decide.mutate({ userId: p.userId, status: 'recusada' })}><X className="size-3.5" /> Recusar</Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
