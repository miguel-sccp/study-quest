import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, HardDrive, ShieldCheck, Upload, User } from 'lucide-react';
import { useApp } from '../lib/app';
import { useProfile } from '../lib/settings';
import { isTauri } from '../platform/env';
import { Button, Card, Field, Input, Modal, SectionTitle, cx, useToast } from '../ui/kit';
import { WEEKDAYS } from './Onboarding';
import { AiSettings } from './AiSettings';

export function SettingsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-8 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Configurações</h1>
      <ProfileSettings />
      <AiSettings />
      <BackupSettings />
      <PrivacyInfo />
    </div>
  );
}

function ProfileSettings() {
  const { profile, save } = useProfile();
  const toast = useToast();
  const [name, setName] = useState(profile.name);
  const [goal, setGoal] = useState(profile.dailyGoalMinutes);
  const [rest, setRest] = useState(profile.restWeekdays);
  return (
    <section>
      <SectionTitle><span className="flex items-center gap-2"><User className="size-4" /> Perfil e meta diária</span></SectionTitle>
      <Card className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></Field>
          <Field label="Meta diária (minutos)"><Input type="number" min={5} max={600} value={goal} onChange={(e) => setGoal(Math.max(5, Math.min(600, Number(e.target.value) || 30)))} /></Field>
        </div>
        <Field group label="Dias de descanso (não quebram a sequência)">
          <div className="flex gap-1.5">
            {WEEKDAYS.map((d, i) => (
              <button key={d} type="button" onClick={() => setRest((r) => (r.includes(i) ? r.filter((x) => x !== i) : [...r, i]))} className={cx('h-9 w-11 rounded-lg border text-xs font-semibold', rest.includes(i) ? 'border-ink-400 bg-ink-600 text-ink-100' : 'border-ink-700 text-ink-400')}>{d}</button>
            ))}
          </div>
        </Field>
        <div className="flex justify-end"><Button onClick={async () => { await save({ name: name.trim(), dailyGoalMinutes: goal, restWeekdays: rest }); toast('Perfil salvo.'); }}>Salvar</Button></div>
      </Card>
    </section>
  );
}

function BackupSettings() {
  const { repo, flush } = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function exportBackup() {
    setBusy(true);
    try {
      const data = await repo.exportBackup();
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `study-quest-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast('Backup gerado.');
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    setBusy(true);
    try {
      await repo.importBackup(pending);
      await flush();
      await qc.invalidateQueries();
      setPending(null);
      toast('Backup restaurado.');
    } catch (e) {
      toast(String((e as Error).message), 'danger');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <SectionTitle><span className="flex items-center gap-2"><HardDrive className="size-4" /> Backup e restauração</span></SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink-300">
          Seus dados ficam salvos {isTauri ? 'em um banco SQLite na pasta de dados do aplicativo, com cópias automáticas diárias' : 'no armazenamento local deste navegador'}.
          Gere um arquivo de backup para guardar em outro lugar ou levar para outro computador. As chaves de API <b>não</b> são incluídas.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={busy && !pending} onClick={exportBackup}><Download className="size-4" /> Exportar backup</Button>
          <Button variant="secondary" onClick={() => input.current?.click()}><Upload className="size-4" /> Restaurar backup…</Button>
          <input ref={input} type="file" accept=".json,application/json" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              setPending(JSON.parse(await f.text()));
            } catch {
              toast('Arquivo de backup inválido.', 'danger');
            }
          }} />
        </div>
      </Card>
      <Modal open={!!pending} onClose={() => setPending(null)} title="Restaurar backup?" footer={<><Button variant="ghost" onClick={() => setPending(null)}>Cancelar</Button><Button variant="danger" loading={busy} onClick={restore}>Substituir meus dados</Button></>}>
        <p className="text-sm text-ink-300">Todos os dados atuais (trilhas, progresso, XP, planos) serão <b>substituídos</b> pelos do backup. Recomendamos exportar um backup dos dados atuais antes.</p>
      </Modal>
    </section>
  );
}

function PrivacyInfo() {
  return (
    <section>
      <SectionTitle><span className="flex items-center gap-2"><ShieldCheck className="size-4" /> Privacidade</span></SectionTitle>
      <Card className="space-y-2 text-sm text-ink-300">
        <p>• Materiais, progresso e estatísticas ficam apenas neste computador. Não há conta online nem coleta de dados.</p>
        <p>• A leitura de arquivos e o reconhecimento de texto (OCR) acontecem localmente.</p>
        <p>• Trechos do material só são enviados a um serviço de IA quando você pede uma geração ou explicação e configurou um provedor. O app sempre avisa antes.</p>
        <p>• Arquivos importados nunca são executados: apenas o texto é lido.</p>
      </Card>
    </section>
  );
}
