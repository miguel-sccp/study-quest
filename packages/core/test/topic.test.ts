import { describe, expect, it } from 'vitest';
import { buildLessonRequest, buildTopicOutlineRequest, parseGeneratedLesson, parseTopicOutline, topicLevelFromDescription, topicFocusFromDescription, topicOutlineToTrackTree, TOPIC_GOAL_TITLE, type TopicInput } from '../src';

const input: TopicInput = { subject: 'Matemática', topic: 'Equações do 2º grau', level: 'beginner', size: 'short', focus: 'para o ENEM' };

const outlineReply = {
  title: 'Equações do 2º grau',
  units: [
    { title: '1. O que é uma equação do 2º grau', summary: 'Forma geral e coeficientes.', difficulty: 2, lessons: [
      { title: 'Forma geral', goal: 'Reconhecer ax² + bx + c = 0.', minutes: 12 },
      { title: 'Lição 2: Coeficientes', goal: 'Identificar a, b e c.', minutes: 99 },
      { title: '' },
    ] },
    { title: 'Bhaskara', difficulty: 9, lessons: [{ title: 'Fórmula de Bhaskara', goal: 'Resolver com Bhaskara.' }] },
    { title: 'Vazia', lessons: [] },
  ],
};

describe('estudar por matéria e tema', () => {
  it('pede o sumário só com matéria, tema, nível e foco', () => {
    const r = buildTopicOutlineRequest(input);
    const text = r.messages[0]!.content;
    expect(text).toContain('Equações do 2º grau');
    expect(text).toContain('iniciante');
    expect(text).toContain('para o ENEM');
    expect(r.json).toBe(true);
  });

  it('valida o sumário e limpa numeração', () => {
    const o = parseTopicOutline(outlineReply, input);
    expect(o.units.map((u) => u.title)).toEqual(['O que é uma equação do 2º grau', 'Bhaskara']);
    expect(o.units[0]!.lessons.map((l) => l.title)).toEqual(['Forma geral', 'Coeficientes']);
    // Trilha rápida: as lições encolhem para caber em 1 hora; na completa, o teto por lição é 25.
    expect(o.units.flatMap((u) => u.lessons).reduce((n, l) => n + l.estMinutes, 0)).toBeLessThanOrEqual(48);
    expect(parseTopicOutline(outlineReply, { ...input, size: 'full' }).units[0]!.lessons[1]!.estMinutes).toBe(25);
    expect(o.units[1]!.difficulty).toBe(2);
    expect(() => parseTopicOutline({ units: [] }, input)).toThrow();
  });

  it('cria a trilha sem material, com lições a preparar e desafio por unidade', () => {
    const tree = topicOutlineToTrackTree(parseTopicOutline(outlineReply, input), { subjectId: 's1', input });
    expect(tree.track.materialId).toBeNull();
    expect(tree.track.origin).toBe('ai');
    expect(topicLevelFromDescription(tree.track.description)).toBe('beginner');
    expect(topicFocusFromDescription(tree.track.description)).toBe('para o ENEM');
    const regular = tree.lessons.filter((l) => l.kind === 'lesson');
    expect(regular).toHaveLength(3);
    expect(regular.every((l) => l.status === 'needs_content' && l.origin === 'ai')).toBe(true);
    expect(regular[0]!.sections[0]!.title).toBe(TOPIC_GOAL_TITLE);
    expect(tree.lessons.filter((l) => l.kind === 'boss')).toHaveLength(2);
    expect(tree.units[1]!.prerequisiteIds).toEqual([tree.units[0]!.id]);
  });

  it('gera a lição sem material e não marca nada como complemento externo', () => {
    const tree = topicOutlineToTrackTree(parseTopicOutline(outlineReply, input), { subjectId: 's1', input });
    const lesson = tree.lessons[0]!;
    const ctx = { trackId: tree.track.id, trackTitle: tree.track.title, unitTitle: tree.units[0]!.title, lesson, sourceText: '', materialId: null, pages: [], existingConcepts: [], level: 'beginner' as const, topic: { subject: 'Matemática', goal: 'Reconhecer ax² + bx + c = 0.' } };
    const req = buildLessonRequest(ctx);
    expect(req.messages[0]!.content).toContain('OBJETIVO DA LIÇÃO: Reconhecer');
    expect(req.messages[0]!.content).not.toContain('MATERIAL (marcadores');
    const g = parseGeneratedLesson({
      sections: [
        { kind: 'intro', body: 'Vamos conhecer a equação do segundo grau e para que ela serve.', external: true },
        { kind: 'explanation', body: 'Uma equação do 2º grau tem a forma $ax^2 + bx + c = 0$, com $a$ diferente de zero. O número $a$ acompanha o $x^2$, o $b$ acompanha o $x$ e o $c$ fica sozinho. Ela aparece quando calculamos áreas: por exemplo, um terreno quadrado de lado $x$ com 3 metros a mais de um lado tem área $x(x+3)$. Se essa área for 10, chegamos a $x^2 + 3x - 10 = 0$. Resolver a equação é achar os valores de $x$ que deixam a igualdade verdadeira. Aqui, $x = 2$ funciona, porque $4 + 6 - 10 = 0$. Saber identificar a, b e c é o primeiro passo para usar a fórmula de Bhaskara depois, então vale treinar com calma.', external: true },
        { kind: 'curiosity', body: 'Os babilônios já resolviam equações assim.' },
        { kind: 'summary', body: '- A forma geral é $ax^2 + bx + c = 0$, com $a$ diferente de zero.\n- $a$, $b$ e $c$ são os coeficientes.\n- Resolver é achar os valores de $x$ que tornam a igualdade verdadeira.\n- Equações do 2º grau aparecem em problemas de área e de movimento.' },
      ],
      questions: [
        { type: 'true_false', prompt: 'Em 2x² + 3x + 1 = 0, a = 2.', answer: true },
        { type: 'true_false', prompt: 'Em x² − 4 = 0, b = 0.', answer: true },
        { type: 'true_false', prompt: 'Em 5x + 1 = 0 temos uma equação do 2º grau.', answer: false },
      ],
    }, ctx);
    expect(g.sections.every((s) => !s.external)).toBe(true);
  });
});
