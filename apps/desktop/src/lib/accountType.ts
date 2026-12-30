import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cloud, cloudConfigured, cloudError } from './cloud';
import { t, tk } from './i18n';

/** Tela de início depois de criar a conta: aluno, professor ou "Só quero estudar". Nenhuma vem marcada. */
export type AccountRole = 'professor' | 'aluno' | 'estudante';
export const ROLES: { id: AccountRole; label: string; hint: string }[] = [
  { id: 'aluno', label: tk('Sou aluno'), hint: tk('Estude e entre na turma do seu professor com o código.') },
  { id: 'professor', label: tk('Sou professor'), hint: tk('Crie turmas, passe atividades e acompanhe os alunos.') },
  { id: 'estudante', label: tk('Só quero estudar'), hint: tk('Estude por conta própria, no seu ritmo.') },
];
/** Série do aluno (o servidor aceita só estes valores). */
export type Grade = 'f1-5' | 'f6' | 'f7' | 'f8' | 'f9' | '1' | '2' | '3' | 'faculdade';
export const GRADES: { id: Grade; label: string; group: string }[] = [
  { id: 'f1-5', label: tk('1º ao 5º ano'), group: tk('Ensino fundamental') },
  { id: 'f6', label: tk('6º ano'), group: tk('Ensino fundamental') },
  { id: 'f7', label: tk('7º ano'), group: tk('Ensino fundamental') },
  { id: 'f8', label: tk('8º ano'), group: tk('Ensino fundamental') },
  { id: 'f9', label: tk('9º ano'), group: tk('Ensino fundamental') },
  { id: '1', label: tk('1ª série'), group: tk('Ensino médio') },
  { id: '2', label: tk('2ª série'), group: tk('Ensino médio') },
  { id: '3', label: tk('3ª série'), group: tk('Ensino médio') },
  { id: 'faculdade', label: tk('Faculdade'), group: tk('Faculdade') },
];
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
export function accountFormError(role: AccountRole | null, schoolId: string | null, other: string, grade: Grade | null = null): string | null {
  if (!role) return t('Escolha uma opção.');
  if (role === 'aluno') return grade ? null : t('Escolha sua série.');
  if (role !== 'professor') return null;
  if (schoolId) return null;
  if (other.trim().length >= 2) return null;
  return t('Escolha sua escola na lista ou escreva o nome em "Outra".');
}

export function useSaveAccountRole() {
  const qc = useQueryClient();
  /** `then`: roda depois de salvar e antes de liberar a próxima tela (ex.: idade e autorização do responsável). */
  return async (role: AccountRole, schoolId: string | null, other: string, city: string, grade: Grade | null, then?: () => Promise<void>) => {
    const prof = role === 'professor';
    const { error } = await cloud().rpc('set_account_info', {
      p_role: role, p_school: prof ? schoolId : null, p_other: prof && !schoolId ? other.trim() : null, p_city: prof ? city.trim() || null : null, p_grade: role === 'aluno' ? grade : null,
    });
    if (error) {
      if (/school_required/.test(error.message)) throw new Error(t('Escolha sua escola.'));
      if (/grade_required/.test(error.message)) throw new Error(t('Escolha sua série.'));
      throw cloudError(error);
    }
    if (then) await then();
    localStorage.setItem(DONE_KEY, role);
    qc.setQueriesData({ queryKey: ['account-role'] }, { role, error: false });
  };
}
