import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { useApp } from '../lib/app';
import { saveEnemMock, useEnemMocks } from '../lib/enem';
import { t } from '../lib/i18n';
import { classExamToMock, myClassExams } from '../lib/teacher';
import { useToast } from './kit';

/**
 * Prova ou simulado que o professor passou: o aluno faz dentro do app (na tela do Simulado ENEM)
 * e o acerto vai para o professor ao terminar. Usado na lista de simulados e nas atividades da turma.
 */
export function useStartClassExam() {
  const { repo } = useApp();
  const nav = useNavigate();
  const toast = useToast();
  const exams = useQuery({ queryKey: ['cloud', 'class-exams'], queryFn: myClassExams });
  const mocks = useEnemMocks(repo);
  const start = useMutation({
    mutationFn: async (id: string) => {
      const e = (exams.data ?? []).find((x) => x.id === id && !x.isOwner);
      if (!e) throw new Error(t('Essa prova não está disponível agora. Atualize a página e tente de novo.'));
      const existing = mocks.data?.find((m) => m.classExamId === e.id);
      const mock = existing ?? classExamToMock(e);
      if (!mock.questions.length) throw new Error(t('Esse simulado não tem questões.'));
      if (!existing) await saveEnemMock(repo, mock);
      return mock.id;
    },
    onSuccess: (mockId) => nav('/enem', { state: { openMockId: mockId } }),
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  /** Situação do aluno nessa prova: feita (com acertos), começada ou ainda não. */
  const status = (id: string) => {
    const e = exams.data?.find((x) => x.id === id);
    const done = e?.myCorrect != null && e.myTotal != null ? { correct: e.myCorrect, total: e.myTotal } : null;
    const started = !done && !!mocks.data?.some((m) => m.classExamId === id && !m.finishedAt);
    return { exists: !!e, done, started };
  };
  return { exams, start, status };
}
