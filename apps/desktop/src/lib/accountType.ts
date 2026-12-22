import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cloud, cloudConfigured, cloudError } from './cloud';

/** Tela de início depois de criar a conta: professor, aluno ou "Só quero estudar" (padrão). */
export type AccountRole = 'professor' | 'aluno' | 'estudante';
export const ROLES: { id: AccountRole; label: string; hint: string }[] = [
  { id: 'estudante', label: 'Só quero estudar', hint: 'Para estudar por conta própria, no seu ritmo.' },
  { id: 'aluno', label: 'Sou aluno', hint: 'Você pode entrar na turma do seu professor com o código.' },
  { id: 'professor', label: 'Sou professor', hint: 'Crie turmas, passe atividades e acompanhe os alunos.' },
];
export const DEFAULT_ROLE: AccountRole = 'estudante';
export interface School { id: string; name: string; city: string; uf: string }

const DONE_KEY = 'sq-account-type';
export const localRole = (): AccountRole | null => {
  try {
    return (localStorage.getItem(DONE_KEY) as AccountRole | null) ?? null;
  } catch {
    return null;
  }
};

/** Já respondeu? Sem internet ou servidor antigo: não trava o app (volta a perguntar depois). */
export function useAccountRole(userId: string | null) {
  return useQuery({
    queryKey: ['account-role', userId],
    enabled: cloudConfigured && !!userId && !localRole(),
    retry: false,
    queryFn: async (): Promise<{ role: AccountRole | null; error: boolean }> => {
      const { data, error } = await cloud().rpc('my_account_info');
      if (error) return { role: null, error: true };
      const row = (data as { role: AccountRole }[] | null)?.[0];
      if (row) localStorage.setItem(DONE_KEY, row.role);
      return { role: row?.role ?? null, error: false };
    },
  });
}

export function schoolLabel(s: School): string {
  const place = [s.city, s.uf].filter(Boolean).join('/');
  return place ? `${s.name} (${place})` : s.name;
}

export async function searchSchools(q: string): Promise<School[]> {
  if (q.trim().length < 2) return [];
  const { data, error } = await cloud().rpc('search_schools', { p_query: q.trim() });
  if (error) throw cloudError(error);
  return (data as School[]) ?? [];
}

/** Valida antes de mandar: professor precisa de uma escola do catálogo ou do nome em "Outra". */
export function accountFormError(role: AccountRole, schoolId: string | null, other: string): string | null {
  if (role !== 'professor') return null;
  if (schoolId) return null;
  if (other.trim().length >= 2) return null;
  return 'Escolha sua escola na lista ou escreva o nome em "Outra".';
}

export function useSaveAccountRole() {
  const qc = useQueryClient();
  return async (role: AccountRole, schoolId: string | null, other: string, city: string) => {
    const { error } = await cloud().rpc('set_account_info', { p_role: role, p_school: schoolId, p_other: role === 'professor' && !schoolId ? other.trim() : null, p_city: city.trim() || null });
    if (error) {
      if (/school_required/.test(error.message)) throw new Error('Escolha sua escola.');
      throw cloudError(error);
    }
    localStorage.setItem(DONE_KEY, role);
    qc.setQueriesData({ queryKey: ['account-role'] }, { role, error: false });
  };
}
