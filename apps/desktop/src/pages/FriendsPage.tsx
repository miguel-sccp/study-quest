import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Swords, UserPlus, Users, X } from 'lucide-react';
import { useApp } from '../lib/app';
import { getMyUsername, useSession } from '../lib/cloud';
import { addFriend, answerFriend, challengeStandings, daysLeftInWeek, displayName, friendsOverview, lastWeekWinner, removeFriend, reportWeekXp, weekXp } from '../lib/friends';
import { Badge, Button, Card, Input, SectionTitle, Spinner, cx, useToast } from '../ui/kit';

export function FriendsPage() {
  const { repo } = useApp();
  const { session } = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const [username, setUsername] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const myUsername = useQuery({ queryKey: ['cloud', 'username', session?.user.id], enabled: !!session, queryFn: getMyUsername });
  const overview = useQuery({
    queryKey: ['cloud', 'friends'],
    enabled: !!session,
    queryFn: async () => {
      // Manda o XP desta semana antes de ler, para o desafio mostrar o seu número de agora.
      await reportWeekXp(await weekXp(repo)).catch(() => undefined);
      return friendsOverview();
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['cloud', 'friends'] });
  const add = useMutation({ mutationFn: () => addFriend(username), onSuccess: (msg) => { setUsername(''); toast(msg); void refresh(); } });
  const answer = useMutation({ mutationFn: (a: { id: string; accept: boolean }) => answerFriend(a.id, a.accept), onSuccess: () => void refresh() });
  const remove = useMutation({ mutationFn: (id: string) => removeFriend(id), onSuccess: () => { setConfirmRemove(null); void refresh(); } });

  if (!session) {
    return <div className="mx-auto max-w-3xl px-4 py-8 text-sm text-ink-300">Entre na sua conta para ter amigos e desafios.</div>;
  }
  const rows = overview.data ?? [];
  const standings = challengeStandings(rows);
  const received = rows.filter((r) => r.status === 'recebido');
  const sent = rows.filter((r) => r.status === 'enviado');
  const friends = rows.filter((r) => r.status === 'amigo');
  const winner = lastWeekWinner(rows);
  const left = daysLeftInWeek();

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-6 sm:px-8 sm:py-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Amigos</h1>
        <p className="text-sm text-ink-400">Adicione amigos pelo nome de usuário e dispute o desafio da semana.</p>
      </header>

      <section>
        <SectionTitle>Desafio da semana</SectionTitle>
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <Swords className="mt-0.5 size-5 shrink-0 text-xp-500" />
            <div className="text-sm text-ink-300">
              Quem fizer mais XP de segunda a domingo vence. {left === 1 ? 'Termina hoje à meia-noite.' : `Faltam ${left} dias.`}
              {winner && <div className="mt-1 text-ink-400">Semana passada: {winner.status === 'eu' ? 'você venceu' : `${displayName(winner)} venceu`}, com {winner.lastWeekXp.toLocaleString('pt-BR')} XP.</div>}
            </div>
          </div>
          {overview.isLoading ? (
            <Spinner />
          ) : standings.length < 2 ? (
            <p className="rounded-xl bg-ink-850 px-4 py-3 text-sm text-ink-300">Adicione um amigo para começar o desafio. Seu XP desta semana: <b className="text-ink-100">{(standings[0]?.weekXp ?? 0).toLocaleString('pt-BR')}</b>.</p>
          ) : (
            <ol className="divide-y divide-ink-700 overflow-hidden rounded-2xl bg-ink-850">
              {standings.map((r, i) => (
                <li key={r.userId} className={cx('flex items-center gap-3 px-4 py-3', r.status === 'eu' && 'bg-brand-500/8')}>
                  <span className="w-6 text-center font-semibold text-ink-400">{i + 1}º</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{r.status === 'eu' ? 'Você' : displayName(r)}</div>
                    {r.username && <div className="text-xs text-ink-400">@{r.username}</div>}
                  </div>
                  <span className="font-semibold tabular-nums">{r.weekXp.toLocaleString('pt-BR')} XP</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </section>

      {received.length > 0 && (
        <section>
          <SectionTitle>Pedidos de amizade</SectionTitle>
          <Card className="space-y-2">
            {received.map((r) => (
              <div key={r.userId} className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{displayName(r)}</div>
                  {r.username && <div className="text-xs text-ink-400">@{r.username}</div>}
                </div>
                <Button size="sm" loading={answer.isPending} onClick={() => answer.mutate({ id: r.userId, accept: true })}><Check className="size-3.5" /> Aceitar</Button>
                <Button size="sm" variant="ghost" disabled={answer.isPending} onClick={() => answer.mutate({ id: r.userId, accept: false })}><X className="size-3.5" /> Recusar</Button>
              </div>
            ))}
          </Card>
        </section>
      )}

      <section>
        <SectionTitle>Adicionar amigo</SectionTitle>
        <Card className="space-y-3">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (username.trim().length >= 3) add.mutate(); }}>
            <Input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} placeholder="Nome de usuário do amigo" autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={21} />
            <Button type="submit" disabled={username.trim().length < 3} loading={add.isPending}><UserPlus className="size-4" /> Adicionar</Button>
          </form>
          {add.error && <p className="text-sm text-danger-400">{(add.error as Error).message}</p>}
          <p className="text-xs text-ink-400">
            {myUsername.data
              ? <>Seu nome de usuário é <b className="text-ink-200">@{myUsername.data}</b>. Passe ele para seus amigos te adicionarem.</>
              : <>Para seus amigos te adicionarem, <Link to="/configuracoes#usuario" className="text-brand-400 underline">escolha um nome de usuário</Link>.</>}
          </p>
          {sent.length > 0 && (
            <div className="space-y-1 border-t border-ink-700 pt-3 text-sm">
              <div className="text-ink-400">Esperando aceitar</div>
              {sent.map((r) => (
                <div key={r.userId} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">{displayName(r)}{r.username && <span className="text-ink-400"> · @{r.username}</span>}</span>
                  <Button size="sm" variant="ghost" disabled={remove.isPending} onClick={() => remove.mutate(r.userId)}>Cancelar</Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>

      <section>
        <SectionTitle>Seus amigos</SectionTitle>
        <Card>
          {friends.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-ink-400"><Users className="size-4" /> Nenhum amigo ainda.</p>
          ) : (
            <ul className="space-y-2">
              {friends.map((r) => (
                <li key={r.userId} className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{displayName(r)}</div>
                    {r.username && <div className="text-xs text-ink-400">@{r.username}</div>}
                  </div>
                  <Badge>{r.weekXp.toLocaleString('pt-BR')} XP na semana</Badge>
                  {confirmRemove === r.userId ? (
                    <>
                      <Button size="sm" variant="danger" loading={remove.isPending} onClick={() => remove.mutate(r.userId)}>Remover</Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(null)}>Voltar</Button>
                    </>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(r.userId)}>Desfazer amizade</Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </div>
  );
}
