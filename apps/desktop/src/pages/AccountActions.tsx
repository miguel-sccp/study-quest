import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { deleteAccount, listClasses, signOut } from '../lib/cloud';
import { removeProfilePhoto } from '../lib/photo';
import { removeClassWorkFiles, removeMyWorkFiles } from '../lib/workFile';
import { Button, Card, ErrorBox, Modal } from '../ui/kit';
import { t } from '../lib/i18n';

/** Sair e excluir a conta. Aparece em Configurações e no fim de Turmas. */
export function AccountActions({ name, email }: { name?: string; email?: string }) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const del = useMutation({
    mutationFn: async () => {
      // O servidor apaga os registros junto com a conta, mas não os arquivos: a foto e as entregas saem antes.
      await removeProfilePhoto().catch(() => {});
      await removeMyWorkFiles().catch(() => {});
      // Professor: as turmas dele somem com a conta, então os arquivos que os alunos entregaram nelas saem também.
      const mine = await listClasses().then((cs) => cs.filter((c) => c.mine)).catch(() => []);
      for (const c of mine) await removeClassWorkFiles(c.id).catch(() => {});
      await deleteAccount();
    },
    onSuccess: () => qc.removeQueries({ queryKey: ['cloud'] }),
  });
  return (
    <>
      <Card className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 text-sm">
          <div className="truncate font-medium">{name || email || '…'}</div>
          <div className="text-ink-400">{t('Conta do Study Quest')}</div>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void signOut()}><LogOut className="size-4" /> {t('Sair')}</Button>
        <Button variant="danger" size="sm" onClick={() => setConfirm(true)}>{t('Excluir conta')}</Button>
      </Card>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t('Excluir sua conta?')}
        footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{t('Cancelar')}</Button><Button variant="danger" loading={del.isPending} onClick={() => del.mutate()}>{t('Excluir para sempre')}</Button></>}
      >
        <p className="text-sm text-ink-300">{t('Apaga do servidor seu nome, seu e-mail, sua foto, os arquivos que você entregou e as turmas que você criou, com as trilhas e os arquivos entregues nelas. As trilhas e o progresso guardados neste aparelho continuam aqui.')}</p>
        {del.error && <div className="mt-3"><ErrorBox error={del.error} /></div>}
      </Modal>
    </>
  );
}
