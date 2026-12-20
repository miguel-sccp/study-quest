import { useQuery } from '@tanstack/react-query';
import { cloud, cloudConfigured, useSession } from './cloud';

/**
 * Títulos da conta, usados na saudação do Início. Sem servidor: nenhum.
 * founder = conta criada antes do lançamento oficial (1.0.0), marcada no banco no lançamento.
 * special = conta especial (moldura de coração), marcada no banco pelo hash do e-mail, nunca pelo e-mail no código.
 */
export interface Titles { owner: boolean; moderator: boolean; tester: boolean; founder?: boolean; special?: boolean }
const NONE: Titles = { owner: false, moderator: false, tester: false, founder: false, special: false };

export function useTitles() {
  const { session } = useSession();
  return useQuery({
    queryKey: ['titles', session?.user.id],
    enabled: cloudConfigured && !!session,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<Titles> => {
      const { data, error } = await cloud().rpc('my_titles');
      const row = (data as Titles[] | null)?.[0];
      return !error && row ? { owner: !!row.owner, moderator: !!row.moderator, tester: !!row.tester, founder: !!row.founder, special: !!row.special } : NONE;
    },
  });
}

/** Saudação do Início: dono > especial > moderador > desde o início > testador > normal. */
export function greetingFor(t: Titles | undefined, base: string, name: string): string {
  const who = name ? ` ${name}` : '';
  if (t?.owner) return 'Bem-vindo, mestre';
  if (t?.special) return 'Bem-vinda, princesa';
  if (t?.moderator) return `${base}, guardião${who}`;
  if (t?.founder) return `${base}, veterano${who}`;
  if (t?.tester) return `${base}, pioneiro${who}`;
  return `${base}${name ? `, ${name}` : ''}`;
}
