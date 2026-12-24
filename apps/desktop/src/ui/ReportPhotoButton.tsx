import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import { REPORT_REASONS, reportPhoto, type ReportReason } from '../lib/photo';
import { Button, Modal, useToast } from './kit';
import { t, useLang } from '../lib/i18n';

/** "Denunciar foto": escolhe o motivo. 10 denúncias graves escondem a foto e mandam para o dono do app. */
export function ReportPhotoButton({ userId, name }: { userId: string; name: string }) {
  useLang();
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const report = useMutation({
    mutationFn: (reason: ReportReason) => reportPhoto(userId, reason),
    onSuccess: () => { setOpen(false); toast(t('Denúncia enviada. Obrigado por avisar.')); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  return (
    <>
      <button type="button" className="text-ink-400 hover:text-danger-400" title={t('Denunciar foto')} aria-label={t('Denunciar a foto de {nome}', { nome: name })} onClick={() => setOpen(true)}>
        <Flag className="size-3.5" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={t('Denunciar a foto de {nome}', { nome: name })}>
        <p className="mb-3 text-sm text-ink-300">{t('Qual o problema? A denúncia é anônima.')}</p>
        <div className="grid grid-cols-2 gap-2">
          {REPORT_REASONS.map((r) => (
            <Button key={r.id} variant="secondary" loading={report.isPending && report.variables === r.id} onClick={() => report.mutate(r.id)}>{t(r.label)}</Button>
          ))}
        </div>
      </Modal>
    </>
  );
}
