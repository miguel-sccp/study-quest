import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { cloud, cloudConfigured, useSession } from '../lib/cloud';
import { GRADES, ROLES, type AccountRole, type Grade } from '../lib/accountType';
import { AccountSetup } from './AccountSetup';
import { Button, Card, Modal, SectionTitle } from '../ui/kit';
import { t } from '../lib/i18n';

/** Configurações: mostra e troca o tipo de conta (aluno, professor ou "Só quero estudar"). */
export function AccountTypeSettings() {
  const { session } = useSession();
  const [open, setOpen] = useState(false);
  const info = useQuery({
    queryKey: ['account-info', session?.user.id],
    enabled: cloudConfigured && !!session,
    retry: false,
    queryFn: async () => {
      const { data, error } = await cloud().rpc('my_account_info');
      if (error) return null;
      return ((data as { role: AccountRole; school_name: string | null; grade: Grade | null }[] | null) ?? [])[0] ?? null;
    },
  });
  if (!session || info.data === undefined) return null;
  const d = info.data;
  const roleLabel = d ? ROLES.find((r) => r.id === d.role)?.label : undefined;
  const label = d ? (roleLabel ? t(roleLabel) : roleLabel) : t('Ainda não escolhido');
  const gradeLabel = d?.role === 'aluno' ? GRADES.find((g) => g.id === d.grade)?.label : undefined;
  const extra = d?.role === 'aluno' ? (gradeLabel ? t(gradeLabel) : gradeLabel) : d?.role === 'professor' ? d.school_name : null;
  return (
    <section>
      <SectionTitle>{t('Como você usa o Study Quest')}</SectionTitle>
      <Card className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 text-sm"><div className="font-medium">{label}</div>{extra && <div className="text-ink-400">{extra}</div>}</div>
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>{t('Trocar')}</Button>
      </Card>
      <Modal open={open} onClose={() => setOpen(false)} title={t('Como você vai usar o Study Quest?')}>
        <AccountSetup embedded onDone={() => { setOpen(false); void info.refetch(); }} />
      </Modal>
    </section>
  );
}
