import { nameProblem } from '../lib/names';
import { approvedPhotos } from '../lib/photo';
import { ReportPhotoButton } from '../ui/ReportPhotoButton';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ClipboardList, Copy, Download, GraduationCap, Info, LogIn, LogOut, Plus, RefreshCw, Share2, Trash2, Upload, Users } from 'lucide-react';
import { localizePackage, nowIso, sharedPrefix, type ClassTrackLink } from '@sq/core';
import { useApp } from '../lib/app';
import { SUBJECT_COLORS } from './Library';
import { TEACHER_SEES, classExamToMock, myClassExams } from '../lib/teacher';
import { saveEnemMock, useEnemMocks } from '../lib/enem';
import { StudentBoard } from './TeacherPlanSections';
import {
  cloudConfigured, createClass, deleteAccount, deleteClass, downloadTrack, joinClass, leaveClass, listClassTracks, listClasses, listMembers,
  myProfile, publishTrack, removeMember, signIn, signOut, signUp, unpublishTrack, useSession, type CloudClass, type CloudTrack, isUsernameLogin } from '../lib/cloud';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, Select, Spinner, useToast } from '../ui/kit';
import { fmtDate, t, tn } from '../lib/i18n';

/** Publicações feitas neste aparelho: id da trilha publicada → id da trilha local. */
const PUBLISHED_KEY = 'classPublications';

export function ClassesPage() {
  const { session, loading } = useSession();
  if (!cloudConfigured) {
    return (
      <Page>
        <Empty icon={<Users className="size-10" />} title={t('Turmas indisponíveis nesta versão')}>{t('O servidor das turmas não foi configurado neste instalador.')}</Empty>
      </Page>
    );
  }
  if (loading) return <Page><Spinner /></Page>;
  return <Page>{session ? <Classes /> : <AuthForm />}</Page>;
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">{t('Turmas')}</h1>
        <p className="text-sm text-ink-400">{t('Entre na turma de um professor com o código dele, ou crie a sua e compartilhe o código.')}</p>
      </header>
      {children}
    </div>
  );
}

// ── Login / cadastro ─────────────────────────────────────────────────────────
export function AuthForm() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [sent, setSent] = useState(false);
  const go = useMutation({
    mutationFn: async () => {
      if (mode === 'in') return signIn(email, password);
      const r = await signUp(email, password, name);
      if (r.needsConfirmation) setSent(true);
    },
  });
  const badName = mode === 'up' ? nameProblem(name) : null;
  const loginOk = mode === 'in' ? email.includes('@') || isUsernameLogin(email) : email.includes('@');
  const valid = loginOk && password.length >= 6 && (mode === 'in' || (name.trim() && consent && !badName));
  if (sent) {
    return (
      <Card>
        <h2 className="text-lg font-semibold">{t('Confira seu e-mail')}</h2>
        <p className="mt-1 text-sm text-ink-300">{t('Enviamos um link para')} <b>{email}</b>. {t('Abra o link para confirmar a conta (pode cair no spam) e depois volte aqui e entre.')}</p>
        <Button className="mt-4" onClick={() => { setSent(false); setMode('in'); }}>{t('Já confirmei, entrar')}</Button>
      </Card>
    );
  }
  return (
    <Card className="max-w-md">
      <div className="mb-4 flex gap-1 rounded-full bg-ink-800 p-1 text-sm font-semibold">
        {(['in', 'up'] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)} className={`h-8 flex-1 rounded-full ${mode === m ? 'bg-ink-900 text-ink-100 shadow-sm' : 'text-ink-400'}`}>
            {m === 'in' ? t('Entrar') : t('Criar conta')}
          </button>
        ))}
      </div>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (valid) go.mutate(); }}>
        {mode === 'up' && <Field label={t('Seu nome ou apelido (aparece para o professor)')} hint={badName ? <span className="text-danger-400">{badName}</span> : undefined}><Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>}
        {mode === 'in' ? (
          <Field label={t('E-mail ou nome de usuário')}><Input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} /></Field>
        ) : (
          <Field label={t('E-mail')}><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" /></Field>
        )}
        <Field label={t('Senha')} hint={mode === 'up' ? t('Pelo menos 6 caracteres.') : undefined}>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
        </Field>
        {mode === 'up' && (
          <label className="flex items-start gap-2 text-sm text-ink-300">
            <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>{t('Tenho 18 anos ou mais, ou meu responsável autorizou. Entendo que o servidor guarda só meu nome e e-mail; meu progresso fica neste aparelho.')}</span>
          </label>
        )}
        {go.error && <ErrorBox error={go.error} />}
        <Button type="submit" className="w-full" disabled={!valid} loading={go.isPending}>
          <LogIn className="size-4" /> {mode === 'in' ? t('Entrar') : t('Criar conta')}
        </Button>
      </form>
    </Card>
  );
}

// ── Turmas ───────────────────────────────────────────────────────────────────
function Classes() {
  const toast = useToast();
  const qc = useQueryClient();
  const profile = useQuery({ queryKey: ['cloud', 'profile'], queryFn: myProfile });
  const classes = useQuery({ queryKey: ['cloud', 'classes'], queryFn: listClasses });
  const tracks = useQuery({
    queryKey: ['cloud', 'tracks', classes.data?.map((c) => c.id).join(',')],
    queryFn: () => listClassTracks(classes.data!.map((c) => c.id)),
    enabled: !!classes.data,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['cloud'] });
  const [code, setCode] = useState('');
  const [newName, setNewName] = useState('');
  // Professor recém-cadastrado chega aqui da tela de início: "Criar minha primeira turma" em destaque.
  const [params] = useSearchParams();
  const firstClass = params.get('primeira') === '1';
  const join = useMutation({
    mutationFn: () => joinClass(code),
    onSuccess: (c) => { setCode(''); refresh(); toast(t('Você entrou na turma {turma}.', { turma: c.name })); },
  });
  const create = useMutation({
    mutationFn: () => createClass(newName),
    onSuccess: (c) => { setNewName(''); refresh(); toast(t('Turma criada. Código: {codigo}', { codigo: c.code ?? '' })); },
  });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const del = useMutation({ mutationFn: deleteAccount, onSuccess: () => qc.removeQueries({ queryKey: ['cloud'] }) });

  const mine = (classes.data ?? []).filter((c) => c.mine);
  const joined = (classes.data ?? []).filter((c) => !c.mine);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-semibold">{t('Entrar numa turma')}</h2>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim().length >= 6) join.mutate(); }}>
            <Input placeholder={t('Código (ex.: K7MP2Q)')} value={code} maxLength={8} onChange={(e) => setCode(e.target.value.toUpperCase())} className="font-mono uppercase tracking-widest" autoCapitalize="characters" />
            <Button type="submit" disabled={code.trim().length < 6} loading={join.isPending}>{t('Entrar')}</Button>
          </form>
          {join.error && <div className="mt-2"><ErrorBox error={join.error} /></div>}
          <p className="mt-2 flex gap-1.5 text-xs text-ink-400"><Info className="mt-0.5 size-3.5 shrink-0" /> {t(TEACHER_SEES)}</p>
        </Card>
        <Card className={firstClass ? 'order-first border border-brand-500' : undefined}>
          <h2 className="mb-2 font-semibold">{firstClass ? t('Criar minha primeira turma') : t('Criar uma turma')}</h2>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newName.trim()) create.mutate(); }}>
            <Input placeholder={t('Nome (ex.: Biologia 2º A)')} value={newName} maxLength={80} autoFocus={firstClass} onChange={(e) => setNewName(e.target.value)} />
            <Button type="submit" disabled={!newName.trim()} loading={create.isPending}><Plus className="size-4" /> {t('Criar')}</Button>
          </form>
          {create.error && <div className="mt-2"><ErrorBox error={create.error} /></div>}
        </Card>
      </div>

      {classes.isLoading && <Spinner />}
      {classes.error && <ErrorBox error={classes.error} />}
      {classes.data && classes.data.length === 0 && (
        <Empty icon={<Users className="size-10" />} title={t('Você ainda não está em nenhuma turma')}>{t('Peça o código ao professor, ou crie uma turma e compartilhe o código com seus alunos.')}</Empty>
      )}
      {joined.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[17px] font-semibold">{t('Turmas em que estudo')}</h2>
          {joined.map((c) => <JoinedClass key={c.id} c={c} tracks={(tracks.data ?? []).filter((tr) => tr.classId === c.id)} onChange={refresh} />)}
        </section>
      )}
      {mine.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[17px] font-semibold">{t('Turmas que eu criei')}</h2>
          {mine.map((c) => <OwnedClass key={c.id} c={c} tracks={(tracks.data ?? []).filter((tr) => tr.classId === c.id)} onChange={refresh} />)}
        </section>
      )}

      <Card className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 text-sm">
          <div className="font-medium">{profile.data?.displayName || '…'}</div>
          <div className="text-ink-400">{t('Conta das turmas')}</div>
        </div>
        <Button variant="secondary" size="sm" onClick={() => signOut()}><LogOut className="size-4" /> {t('Sair')}</Button>
        <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>{t('Excluir conta')}</Button>
      </Card>
      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t('Excluir sua conta?')}
        footer={<><Button variant="secondary" onClick={() => setConfirmDelete(false)}>{t('Cancelar')}</Button><Button variant="danger" loading={del.isPending} onClick={() => del.mutate()}>{t('Excluir para sempre')}</Button></>}
      >
        <p className="text-sm text-ink-300">{t('Apaga do servidor seu nome, e-mail, as turmas que você criou e as trilhas publicadas nelas. As trilhas e o progresso guardados neste aparelho continuam aqui.')}</p>
        {del.error && <div className="mt-3"><ErrorBox error={del.error} /></div>}
      </Modal>
    </div>
  );
}

function JoinedClass({ c, tracks, onChange }: { c: CloudClass; tracks: CloudTrack[]; onChange: () => void }) {
  const { repo } = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const local = useQuery({ queryKey: ['classTracks'], queryFn: () => repo.listClassTracks() });
  const byRemote = new Map((local.data ?? []).map((l) => [l.remoteId, l]));
  const get = useMutation({
    mutationFn: async (tr: CloudTrack) => {
      const { pkg, version } = await downloadTrack(tr.id);
      const subjects = await repo.listSubjects();
      const existing = byRemote.get(tr.id);
      const subjectId = existing ? (await repo.getTrack(existing.trackId))?.subjectId : undefined;
      const subject = subjectId
        ? { id: subjectId }
        : subjects.find((s) => s.name === c.name) ?? (await repo.createSubject(c.name, SUBJECT_COLORS[subjects.length % SUBJECT_COLORS.length]!));
      const tree = localizePackage(pkg, { prefix: sharedPrefix(tr.id), subjectId: subject.id, createdAt: nowIso() });
      const link: ClassTrackLink = { trackId: tree.track.id, remoteId: tr.id, classId: c.id, className: c.name, version, syncedAt: nowIso() };
      await repo.saveClassTrack(tree, link);
      return existing ? t('Trilha atualizada.') : t('Trilha baixada. Ela já aparece no Início e na Biblioteca.');
    },
    onSuccess: (msg) => { qc.invalidateQueries(); toast(msg); },
  });
  const leave = useMutation({ mutationFn: () => leaveClass(c.id), onSuccess: onChange });
  return (
    <Card>
      <div className="mb-3 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{c.name}</div>
          <div className="text-sm text-ink-400">{t('Professor(a): {nome}', { nome: c.ownerName || '—' })}</div>
        </div>
        <Button variant="ghost" size="sm" loading={leave.isPending} onClick={() => leave.mutate()}>{t('Sair da turma')}</Button>
      </div>
      {tracks.length === 0 && <p className="text-sm text-ink-400">{t('O professor ainda não publicou trilhas nesta turma.')}</p>}
      <ul className="space-y-1.5">
        {tracks.map((tr) => {
          const l = byRemote.get(tr.id);
          const outdated = l && l.version < tr.version;
          return (
            <li key={tr.id} className="flex flex-wrap items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-ink-800">
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{tr.title}</span>
              {outdated && <Badge tone="info">{t('nova versão')}</Badge>}
              {l && !outdated && <Link to={`/trilha/${l.trackId}`}><Button size="sm" variant="secondary"><Check className="size-4" /> {t('Estudar')}</Button></Link>}
              {(!l || outdated) && (
                <Button size="sm" loading={get.isPending && get.variables?.id === tr.id} onClick={() => get.mutate(tr)}>
                  {l ? <><RefreshCw className="size-4" /> {t('Atualizar')}</> : <><Download className="size-4" /> {t('Baixar')}</>}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {get.error && <div className="mt-2"><ErrorBox error={get.error} /></div>}
      <StudentExams classId={c.id} />
      <StudentBoard classId={c.id} />
    </Card>
  );
}

/** Simulados que o professor passou para a turma: o aluno faz no Simulado ENEM e a nota vai para o professor. */
function StudentExams({ classId }: { classId: string }) {
  const { repo } = useApp();
  const nav = useNavigate();
  const toast = useToast();
  const exams = useQuery({ queryKey: ['cloud', 'class-exams'], queryFn: myClassExams });
  const mocks = useEnemMocks(repo);
  const list = (exams.data ?? []).filter((e) => e.classId === classId && !e.isOwner);
  const start = useMutation({
    mutationFn: async (id: string) => {
      const e = list.find((x) => x.id === id)!;
      const existing = mocks.data?.find((m) => m.classExamId === e.id);
      const mock = existing ?? classExamToMock(e);
      if (!mock.questions.length) throw new Error(t('Esse simulado não tem questões.'));
      if (!existing) await saveEnemMock(repo, mock);
      return mock.id;
    },
    onSuccess: (mockId) => nav('/enem', { state: { openMockId: mockId } }),
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  if (!list.length) return null;
  return (
    <div className="mt-4 border-t border-ink-700 pt-3">
      <div className="mb-1 text-sm font-semibold text-ink-200">{t('Simulados da turma')}</div>
      <ul className="space-y-1.5">
        {list.map((e) => {
          const done = e.myCorrect != null && e.myTotal != null;
          const started = mocks.data?.some((m) => m.classExamId === e.id && !m.finishedAt);
          return (
            <li key={e.id} className="flex flex-wrap items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-ink-800">
              <ClipboardList className="size-4 text-ink-400" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{e.title}</span>
              {e.due && !done && <span className="text-xs text-ink-400">{t('até {data}', { data: fmtDate(e.due, { day: 'numeric', month: 'short' }) })}</span>}
              {done ? (
                <Badge tone="brand">{t('Feito · {acertos}/{total}', { acertos: e.myCorrect!, total: e.myTotal! })}</Badge>
              ) : (
                <Button size="sm" loading={start.isPending && start.variables === e.id} onClick={() => start.mutate(e.id)}>{started ? t('Continuar') : t('Fazer')}</Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function OwnedClass({ c, tracks, onChange }: { c: CloudClass; tracks: CloudTrack[]; onChange: () => void }) {
  const { repo } = useApp();
  const toast = useToast();
  const [showMembers, setShowMembers] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const members = useQuery({ queryKey: ['cloud', 'members', c.id], queryFn: () => listMembers(c.id), enabled: showMembers });
  const photos = useQuery({ queryKey: ['photo', 'members', c.id, members.data?.length], queryFn: () => approvedPhotos(members.data!.map((m) => m.userId)), enabled: !!members.data?.length });
  const published = useQuery({ queryKey: ['setting', PUBLISHED_KEY], queryFn: () => repo.getSetting<Record<string, string>>(PUBLISHED_KEY, {}) });
  const update = useMutation({
    mutationFn: async (tr: CloudTrack) => {
      const localId = published.data?.[tr.id];
      const tree = localId ? await repo.getTrackTree(localId) : null;
      if (!tree) throw new Error(t('A trilha original não está neste aparelho. Publique de novo a partir do aparelho onde ela foi criada.'));
      await publishTrack(c.id, tree, tr.id);
    },
    onSuccess: () => { onChange(); toast(t('Trilha atualizada para os alunos.')); },
  });
  const remove = useMutation({ mutationFn: (id: string) => unpublishTrack(id), onSuccess: onChange });
  const kick = useMutation({ mutationFn: (userId: string) => removeMember(c.id, userId), onSuccess: () => members.refetch() });
  const del = useMutation({ mutationFn: () => deleteClass(c.id), onSuccess: onChange });

  const copy = async () => {
    await navigator.clipboard.writeText(c.code!).catch(() => {});
    toast(t('Código copiado.'));
  };
  const share = async () => {
    const text = t('Entre na minha turma "{turma}" no Study Quest: abra Turmas e digite o código {codigo}', { turma: c.name, codigo: c.code ?? '' });
    if (navigator.share) await navigator.share({ text }).catch(() => {});
    else { await navigator.clipboard.writeText(text).catch(() => {}); toast(t('Convite copiado. Cole no WhatsApp ou onde preferir.')); }
  };

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{c.name}</div>
          <button type="button" className="text-sm text-ink-400 hover:text-ink-100" onClick={() => setShowMembers((v) => !v)}>
            {tn(c.memberCount, '{n} aluno', '{n} alunos')} · {showMembers ? t('esconder') : t('ver')}
          </button>
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-ink-800 py-1 pl-3 pr-1">
          <span className="font-mono text-lg font-semibold tracking-[0.2em]" aria-label={t('Código da turma')}>{c.code}</span>
          <button type="button" aria-label={t('Copiar código')} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-700 hover:text-ink-100" onClick={copy}><Copy className="size-4" /></button>
          <button type="button" aria-label={t('Compartilhar convite')} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-700 hover:text-ink-100" onClick={share}><Share2 className="size-4" /></button>
        </div>
      </div>
      {showMembers && (
        <div className="mb-3 rounded-xl bg-ink-900 p-3">
          {members.isLoading && <Spinner />}
          {members.data?.length === 0 && <p className="text-sm text-ink-400">{t('Ninguém entrou ainda. Compartilhe o código.')}</p>}
          <ul className="space-y-1">
            {members.data?.map((m) => (
              <li key={m.userId} className="flex items-center gap-2 text-sm">
                {photos.data?.get(m.userId) ? <img src={photos.data.get(m.userId)} alt="" className="size-7 rounded-full object-cover" /> : <span className="grid size-7 place-items-center rounded-full bg-ink-800 text-xs">{m.name.slice(0, 1).toUpperCase()}</span>}
                <span className="flex-1">{m.name}</span>
                {photos.data?.get(m.userId) && <ReportPhotoButton userId={m.userId} name={m.name} />}
                <button type="button" className="text-xs text-ink-400 hover:text-danger-400" onClick={() => kick.mutate(m.userId)}>{t('remover')}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mb-1 text-sm font-semibold text-ink-200">{t('Trilhas publicadas')}</div>
      {tracks.length === 0 && <p className="text-sm text-ink-400">{t('Nenhuma ainda. Publique uma trilha da sua biblioteca para os alunos baixarem.')}</p>}
      <ul className="space-y-1.5">
        {tracks.map((tr) => (
          <li key={tr.id} className="flex flex-wrap items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-ink-800">
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{tr.title}</span>
            <span className="text-xs text-ink-400">{t('versão {n}', { n: tr.version })}</span>
            <Button size="sm" variant="secondary" loading={update.isPending && update.variables?.id === tr.id} onClick={() => update.mutate(tr)} title={t('Envia de novo a trilha como está agora na sua biblioteca')}>
              <RefreshCw className="size-4" /> {t('Enviar alterações')}
            </Button>
            <button type="button" aria-label={t('Despublicar')} className="p-1 text-ink-500 hover:text-danger-400" onClick={() => remove.mutate(tr.id)}><Trash2 className="size-3.5" /></button>
          </li>
        ))}
      </ul>
      {(update.error || remove.error || del.error) && <div className="mt-2"><ErrorBox error={update.error ?? remove.error ?? del.error} /></div>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Link to={`/turmas/${c.id}/painel`}><Button size="sm" variant="secondary"><GraduationCap className="size-4" /> {t('Painel do professor')}</Button></Link>
        <Button size="sm" onClick={() => setPublishing(true)}><Upload className="size-4" /> {t('Publicar trilha')}</Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirmDel(true)}>{t('Apagar turma')}</Button>
      </div>
      <PublishModal open={publishing} onClose={() => setPublishing(false)} c={c} onDone={onChange} />
      <Modal
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        title={t('Apagar a turma {turma}?', { turma: c.name })}
        footer={<><Button variant="secondary" onClick={() => setConfirmDel(false)}>{t('Cancelar')}</Button><Button variant="danger" loading={del.isPending} onClick={() => del.mutate()}>{t('Apagar')}</Button></>}
      >
        <p className="text-sm text-ink-300">{t('Os alunos saem da turma e as trilhas publicadas somem do servidor. Quem já baixou continua com a cópia no aparelho.')}</p>
      </Modal>
    </Card>
  );
}

function PublishModal({ open, onClose, c, onDone }: { open: boolean; onClose: () => void; c: CloudClass; onDone: () => void }) {
  const { repo } = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const [trackId, setTrackId] = useState('');
  const options = useQuery({
    queryKey: ['publishable'],
    enabled: open,
    queryFn: async () => {
      const fromClasses = new Set((await repo.listClassTracks()).map((l) => l.trackId));
      return (await repo.listTracks()).filter((tr) => !fromClasses.has(tr.id) && tr.status !== 'draft');
    },
  });
  const go = useMutation({
    mutationFn: async () => {
      const tree = await repo.getTrackTree(trackId);
      if (!tree) throw new Error(t('Trilha não encontrada.'));
      const id = await publishTrack(c.id, tree);
      // Guarda qual trilha local corresponde à publicação, para "Enviar alterações" depois.
      const map = await repo.getSetting<Record<string, string>>(PUBLISHED_KEY, {});
      await repo.setSetting(PUBLISHED_KEY, { ...map, [id]: trackId });
    },
    onSuccess: () => { setTrackId(''); onClose(); onDone(); qc.invalidateQueries({ queryKey: ['setting', PUBLISHED_KEY] }); toast(t('Trilha publicada. Os alunos já podem baixar.')); },
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Publicar em {turma}', { turma: c.name })}
      footer={<><Button variant="secondary" onClick={onClose}>{t('Cancelar')}</Button><Button disabled={!trackId} loading={go.isPending} onClick={() => go.mutate()}>{t('Publicar')}</Button></>}
    >
      {options.isLoading ? <Spinner /> : options.data?.length === 0 ? (
        <p className="text-sm text-ink-300">{t('Você ainda não tem trilhas.')} <Link className="text-brand-400" to="/estudar" onClick={onClose}>{t('Escolha um tema')}</Link> {t('ou')} <Link className="text-brand-400" to="/importar" onClick={onClose}>{t('importe um material')}</Link> {t('primeiro.')}</p>
      ) : (
        <Field label={t('Trilha')} hint={t('Vão o texto, as lições e as questões. O material original (PDF) e o seu progresso não são enviados.')}>
          <Select value={trackId} onChange={(e) => setTrackId(e.target.value)}>
            <option value="">{t('Escolha…')}</option>
            {options.data?.map((tr) => <option key={tr.id} value={tr.id}>{tr.title}</option>)}
          </Select>
        </Field>
      )}
      {go.error && <div className="mt-3"><ErrorBox error={go.error} /></div>}
    </Modal>
  );
}
