import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ContactRound, Swords, UserPlus, Users, X } from 'lucide-react';
import { useApp } from '../lib/app';
import { canPickContact, namesToSearch, pickContactName } from '../lib/contacts';
import { getMyUsername, useSession } from '../lib/cloud';
import { addFriend, answerFriend, challengeStandings, daysLeftInWeek, displayName, friendsOverview, lastWeekWinner, myFriendSearch, removeFriend, reportWeekXp, searchFriends, setFriendSearch, weekXp, type FoundPerson } from '../lib/friends';
import { Badge, Button, Card, Input, SectionTitle, Spinner, cx, useToast } from '../ui/kit';
import { fmtNum, t, tn } from '../lib/i18n';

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
  const add = useMutation({ mutationFn: (who: string) => addFriend(who), onSuccess: (msg) => { setUsername(''); toast(msg); void refresh(); } });
  const answer = useMutation({ mutationFn: (a: { id: string; accept: boolean }) => answerFriend(a.id, a.accept), onSuccess: () => void refresh() });
  const remove = useMutation({ mutationFn: (id: string) => removeFriend(id), onSuccess: () => { setConfirmRemove(null); void refresh(); } });

  if (!session) {
    return <div className="mx-auto max-w-3xl px-4 py-8 text-sm text-ink-300">{t('Entre na sua conta para ter amigos e desafios.')}</div>;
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
        <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Amigos')}</h1>
        <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-ink-400">{t('Adicione amigos pelo nome de usuário e dispute o desafio da semana.')}</p>
      </header>

      <section>
        <SectionTitle>{t('Desafio da semana')}</SectionTitle>
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <Swords className="mt-0.5 size-5 shrink-0 text-xp-500" />
            <div className="text-sm text-ink-300">
              {t('Quem fizer mais XP de segunda a domingo vence.')} {left === 1 ? t('Termina hoje à meia-noite.') : tn(left, 'Falta {n} dia.', 'Faltam {n} dias.')}
              {winner && <div className="mt-1 text-ink-400">{winner.status === 'eu' ? t('Semana passada: você venceu, com {xp} XP.', { xp: fmtNum(winner.lastWeekXp) }) : t('Semana passada: {nome} venceu, com {xp} XP.', { nome: displayName(winner), xp: fmtNum(winner.lastWeekXp) })}</div>}
            </div>
          </div>
          {overview.isLoading ? (
            <Spinner />
          ) : standings.length < 2 ? (
            <p className="rounded-xl bg-ink-850 px-4 py-3 text-sm text-ink-300">{t('Adicione um amigo para começar o desafio.')} {t('Seu XP desta semana:')} <b className="text-ink-100">{fmtNum(standings[0]?.weekXp ?? 0)}</b>.</p>
          ) : (
            <ol className="divide-y divide-ink-700 overflow-hidden rounded-lg border border-ink-700 bg-folha">
              {standings.map((r, i) => (
                <li key={r.userId} className={cx('flex items-center gap-3 px-4 py-3', r.status === 'eu' && 'bg-brand-500/8')}>
                  <span className="w-6 text-center font-semibold text-ink-400">{i + 1}º</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{r.status === 'eu' ? t('Você') : displayName(r)}</div>
                    {r.username && <div className="text-xs text-ink-400">@{r.username}</div>}
                  </div>
                  <span className="font-semibold tabular-nums">{t('{xp} XP', { xp: fmtNum(r.weekXp) })}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </section>

      {received.length > 0 && (
        <section>
          <SectionTitle>{t('Pedidos de amizade')}</SectionTitle>
          <Card className="space-y-2">
            {received.map((r) => (
              <div key={r.userId} className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{displayName(r)}</div>
                  {r.username && <div className="text-xs text-ink-400">@{r.username}</div>}
                </div>
                <Button size="sm" loading={answer.isPending} onClick={() => answer.mutate({ id: r.userId, accept: true })}><Check className="size-3.5" /> {t('Aceitar')}</Button>
                <Button size="sm" variant="ghost" disabled={answer.isPending} onClick={() => answer.mutate({ id: r.userId, accept: false })}><X className="size-3.5" /> {t('Recusar')}</Button>
              </div>
            ))}
          </Card>
        </section>
      )}

      <section>
        <SectionTitle>{t('Adicionar amigo')}</SectionTitle>
        <Card className="space-y-3">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (username.trim().length >= 3) add.mutate(username); }}>
            <Input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} placeholder={t('Nome de usuário do amigo')} autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={21} />
            <Button type="submit" disabled={username.trim().length < 3} loading={add.isPending}><UserPlus className="size-4" /> {t('Adicionar')}</Button>
          </form>
          {add.error && <p className="text-sm text-danger-400">{(add.error as Error).message}</p>}
          <p className="text-xs text-ink-400">
            {myUsername.isPending ? t('Buscando seu nome de usuário…') : myUsername.isError ? t('Não deu para ver seu nome de usuário agora.') : myUsername.data
              ? <>{t('Seu nome de usuário é')} <b className="text-ink-200">@{myUsername.data}</b>. {t('Passe ele para seus amigos te adicionarem.')}</>
              : <>{t('Para seus amigos te adicionarem,')} <Link to="/configuracoes#usuario" className="text-brand-400 underline">{t('escolha um nome de usuário')}</Link>.</>}
          </p>
          <FindByName onAdd={(u) => add.mutate(u)} adding={add.isPending} />
          {sent.length > 0 && (
            <div className="space-y-1 border-t border-ink-700 pt-3 text-sm">
              <div className="text-ink-400">{t('Esperando aceitar')}</div>
              {sent.map((r) => (
                <div key={r.userId} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">{displayName(r)}{r.username && <span className="text-ink-400"> · @{r.username}</span>}</span>
                  <Button size="sm" variant="ghost" disabled={remove.isPending} onClick={() => remove.mutate(r.userId)}>{t('Cancelar')}</Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>

      <section>
        <SectionTitle>{t('Seus amigos')}</SectionTitle>
        <Card>
          {friends.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-ink-400"><Users className="size-4" /> {t('Nenhum amigo ainda.')}</p>
          ) : (
            <ul className="space-y-2">
              {friends.map((r) => (
                <li key={r.userId} className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{displayName(r)}</div>
                    {r.username && <div className="text-xs text-ink-400">@{r.username}</div>}
                  </div>
                  <Badge>{t('{xp} XP na semana', { xp: fmtNum(r.weekXp) })}</Badge>
                  {confirmRemove === r.userId ? (
                    <>
                      <Button size="sm" variant="danger" loading={remove.isPending} onClick={() => remove.mutate(r.userId)}>{t('Remover')}</Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(null)}>{t('Voltar')}</Button>
                    </>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(r.userId)}>{t('Desfazer amizade')}</Button>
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

/** Procurar pelo nome: só aparece quem deixou. Se o servidor ainda não tem a busca, este pedaço não aparece. */
function FindByName({ onAdd, adding }: { onAdd: (username: string) => void; adding: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const mine = useQuery({ queryKey: ['cloud', 'friend-search'], queryFn: myFriendSearch, retry: false });
  const [asking, setAsking] = useState(false);
  const find = useMutation({
    mutationFn: async (names: string[]) => {
      let found: FoundPerson[] = [];
      for (const n of names) if ((found = await searchFriends(n)).length) break;
      return found;
    },
  });
  const pick = async () => {
    setAsking(false);
    try {
      const picked = await pickContactName();
      if (!picked) return;
      setName(picked);
      find.mutate(namesToSearch(picked));
    } catch {
      toast(t('Não deu para abrir seus contatos.'), 'danger');
    }
  };
  const allow = useMutation({
    mutationFn: (on: boolean) => setFriendSearch(on),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud', 'friend-search'] }),
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  if (mine.data == null) return null;
  return (
    <div className="space-y-3 border-t border-ink-700 pt-4">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 3) find.mutate([name.trim()]); }}>
        <Input value={name} onChange={(e) => setName(e.target.value)} aria-label={t('Procurar pelo nome')} placeholder={t('Procurar pelo nome')} autoComplete="off" maxLength={60} />
        <Button type="submit" variant="secondary" disabled={name.trim().length < 3} loading={find.isPending}>{t('Procurar')}</Button>
      </form>
      {canPickContact() && (asking ? (
        <div className="space-y-3 rounded-xl border border-ink-700 p-3 text-sm">
          <p>{t('Você escolhe um contato por vez. A gente usa só o nome para procurar e não guarda nada. Para quem tem 12 anos ou mais.')}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void pick()}>{t('Escolher contato')}</Button>
            <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>{t('Agora não')}</Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="secondary" disabled={find.isPending} onClick={() => setAsking(true)}><ContactRound className="size-4" /> {t('Procurar um contato do celular')}</Button>
      ))}
      {find.error && <p className="text-sm text-danger-400">{(find.error as Error).message}</p>}
      {find.data && (find.data.length === 0 ? (
        <p className="text-sm text-ink-400">{t('Ninguém com esse nome deixou ser achado. Peça o nome de usuário do seu amigo.')}</p>
      ) : (
        <ul className="divide-y divide-ink-700 border-y border-ink-700">
          {find.data.map((p) => (
            <li key={p.username} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1"><div className="truncate font-medium">{p.name}</div><div className="text-xs text-ink-400">@{p.username}</div></div>
              <Button size="sm" disabled={adding} onClick={() => onAdd(p.username)}>{t('Adicionar')}</Button>
            </li>
          ))}
        </ul>
      ))}
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1" checked={mine.data} disabled={allow.isPending} onChange={(e) => allow.mutate(e.target.checked)} />
        <span>
          <span className="block font-medium">{t('Deixar me acharem pelo nome')}</span>
          <span className="block text-xs text-ink-400">{t('Só ligue se você tem 12 anos ou mais. Quem procurar vê seu nome e seu nome de usuário, e você ainda escolhe se aceita.')}</span>
        </span>
      </label>
    </div>
  );
}
