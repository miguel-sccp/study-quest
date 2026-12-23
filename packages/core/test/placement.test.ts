import { describe, expect, it } from 'vitest';
import {
  buildPlacementRequest,
  parsePlacementTest,
  placementLevel,
  placementScore,
  topicDescription,
  topicLevelFromDescription,
  TOPIC_LEVEL_LABEL,
  TOPIC_LEVELS_OFFERED,
} from '../src';

const reply = {
  questions: [
    { prompt: 'Quanto é 2 + 2?', options: ['3', '4', '5', '6'], correct: 1, difficulty: 1 },
    { prompt: 'Difícil', options: ['A) x = 1', 'B) x = 2', 'C) x = 3', 'D) x = 4'], correct: 'C', difficulty: 5 },
    { prompt: 'Média', options: ['a', 'b', 'c', 'd'], answer: 'c', difficulty: 3 },
    { prompt: 'Repetida', options: ['1', '1', '2', '3'], correct: 0, difficulty: 2 },
    { prompt: 'Índice fora', options: ['1', '2'], correct: 7, difficulty: 2 },
    { prompt: '<b>Raiz</b> de 9', options: ['3', '9'], correct: '0', difficulty: 2 },
    { prompt: '', options: ['1', '2'], correct: 0 },
  ],
};

describe('teste de nível (Deixa a IA decidir)', () => {
  it('pede só matéria, tema e foco, em JSON', () => {
    const req = buildPlacementRequest({ subject: 'Matemática', topic: 'Equações', focus: 'ENEM' });
    expect(req.json).toBe(true);
    const user = req.messages[0]!.content;
    expect(user).toContain('MATÉRIA: Matemática');
    expect(user).toContain('TEMA: Equações');
    expect(user).toContain('FOCO DO ESTUDANTE: ENEM');
    expect(req.system).toContain('5 questões');
  });

  it('valida as questões, descarta as ruins e ordena por dificuldade', () => {
    const qs = parsePlacementTest(reply);
    expect(qs.map((q) => q.prompt)).toEqual(['Quanto é 2 + 2?', 'Raiz de 9', 'Média', 'Difícil']);
    expect(qs[0]!.correctIndex).toBe(1);
    expect(qs[2]!.correctIndex).toBe(2); // resposta pelo texto da alternativa
    expect(qs[3]!.options).toEqual(['x = 1', 'x = 2', 'x = 3', 'x = 4']); // tira "A)"
    expect(qs[3]!.correctIndex).toBe(2); // letra C
  });

  it('embaralha as alternativas mantendo a certa', () => {
    let seed = 0.37;
    const rng = () => (seed = (seed * 9301 + 0.49297) % 1);
    for (const q of parsePlacementTest(reply, { rng })) {
      const orig = parsePlacementTest(reply).find((o) => o.prompt === q.prompt)!;
      expect(q.options[q.correctIndex]).toBe(orig.options[orig.correctIndex]);
      expect([...q.options].sort()).toEqual([...orig.options].sort());
    }
  });

  it('descarta questão sem enunciado de verdade ou com alternativa vazia', () => {
    const qs = parsePlacementTest({
      questions: [
        ...reply.questions.slice(0, 3),
        { prompt: '  ?  ', options: ['1', '2', '3'], correct: 0, difficulty: 2 },
        { prompt: 'Como se diz "bom dia"?', options: ['A) ', 'B) Good afternoon', 'C) Good night', 'D) Good morning'], correct: 'Good morning', difficulty: 2 },
      ],
    });
    expect(qs.map((q) => q.prompt)).toEqual(['Quanto é 2 + 2?', 'Média', 'Difícil']);
  });

  it('recusa respostas sem questões suficientes', () => {
    expect(() => parsePlacementTest({ questions: [reply.questions[0]] })).toThrow();
    expect(() => parsePlacementTest('oi')).toThrow();
  });

  it('conta acertos e escolhe o nível', () => {
    const qs = parsePlacementTest(reply);
    expect(placementScore(qs, [1, 0, 2, null])).toBe(3);
    expect([0, 1, 2, 3, 4, 5].map((n) => placementLevel(n, 5))).toEqual(['beginner', 'beginner', 'advanced', 'advanced', 'expert', 'expert']);
    expect(placementLevel(3, 4)).toBe('advanced');
    expect(placementLevel(4, 4)).toBe('expert');
    expect(placementLevel(0, 0)).toBe('beginner');
  });

  it('níveis oferecidos e trilhas antigas continuam lidos', () => {
    expect(TOPIC_LEVELS_OFFERED.map((l) => TOPIC_LEVEL_LABEL[l])).toEqual(['iniciante', 'avançado', 'super avançado']);
    for (const level of ['beginner', 'basic', 'intermediate', 'advanced', 'expert'] as const) {
      const d = topicDescription({ subject: 'Física', topic: 'Leis de Newton', level, size: 'short', focus: 'ENEM' });
      expect(topicLevelFromDescription(d)).toBe(level);
      expect(topicLevelFromDescription(topicDescription({ subject: 'Física', topic: 'Leis', level, size: 'short' }))).toBe(level);
    }
    expect(topicLevelFromDescription('Tema escolhido: X · Nível: básico · Foco: y')).toBe('basic');
  });
});
