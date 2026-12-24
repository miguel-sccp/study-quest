import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AtSign } from 'lucide-react';
import { cloudConfigured, getMyUsername, normalizeUsername, setMyUsername, useSession, USERNAME_RE } from '../lib/cloud';
import { isOffensiveName } from '../lib/names';
import { Button, Card, Field, Input, SectionTitle, useToast } from '../ui/kit';
import { t } from '../lib/i18n';

/** Escolher o nome de usuário, para entrar sem digitar o e-mail. */
export function UsernameSettings() {
  const { session } = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const current = useQuery({ queryKey: ['cloud', 'username', session?.user.id], enabled: !!session, queryFn: getMyUsername });
  const [value, setValue] = useState('');
  useEffect(() => setValue(current.data ?? ''), [current.data]);
  const save = useMutation({
    mutationFn: () => setMyUsername(value),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['cloud', 'username'] });
      toast(value.trim() ? t('Pronto: agora você pode entrar com {usuario}.', { usuario: normalizeUsername(value) }) : t('Nome de usuário removido.'));
    },
  });

  if (!cloudConfigured || !session) return null;
  const clean = normalizeUsername(value);
  const problem = !clean
    ? null
    : !USERNAME_RE.test(clean)
      ? t('Use de 3 a 20 letras minúsculas, números, "_" ou ".", sem espaço nem acento.')
      : isOffensiveName(clean)
        ? t('Esse nome tem palavras ofensivas. Escolha outro.')
        : null;
  const changed = clean !== (current.data ?? '');

  return (
    <section id="usuario">
      <SectionTitle>{t('Nome de usuário')}</SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink-300">{t('Com um nome de usuário, você pode entrar digitando ele no lugar do e-mail. Seu e-mail continua só com você.')}</p>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (!problem && changed) save.mutate(); }}>
          <Field label={t('Nome de usuário')} className="min-w-48 flex-1" hint={problem ? <span className="text-danger-400">{problem}</span> : save.error ? <span className="text-danger-400">{(save.error as Error).message}</span> : undefined}>
            <div className="flex items-center gap-2">
              <AtSign className="size-4 shrink-0 text-ink-400" />
              <Input value={value} maxLength={21} onChange={(e) => setValue(e.target.value.toLowerCase())} placeholder={t('ex.: maria_estuda')} autoCapitalize="none" autoComplete="off" spellCheck={false} />
            </div>
          </Field>
          <Button type="submit" variant="secondary" loading={save.isPending} disabled={!!problem || !changed || current.isLoading}>{t('Salvar')}</Button>
        </form>
      </Card>
    </section>
  );
}
