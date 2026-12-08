import { newId, type Concept, type FillBlankQ, type ID, type Lesson, type LessonSection, type Question, type TrackTree, type Unit } from '@sq/core';
import type { DraftStructure } from './structure';

/**
 * Converts a reviewed draft into a stored track. Lessons start with the material's own text
 * (with page references) and are marked `needs_content` until explanations/exercises are generated.
 * Definitions found literally in the text yield cloze questions that work fully offline.
 */
export function draftToTrackTree(draft: DraftStructure, opts: { subjectId: ID; materialId: ID | null; title?: string }): TrackTree {
  const trackId = newId('trk_');
  const unitIds = new Map(draft.units.map((u) => [u.key, newId('unt_')]));
  const units: Unit[] = [];
  const lessons: Lesson[] = [];
  const concepts: Concept[] = [];
  const questions: Question[] = [];
  const ref = (page: number, excerpt?: string) => (opts.materialId ? [{ materialId: opts.materialId, page, ...(excerpt ? { excerpt: excerpt.slice(0, 200) } : {}) }] : []);

  draft.units.forEach((du, ui) => {
    const unitId = unitIds.get(du.key)!;
    units.push({
      id: unitId,
      trackId,
      ord: ui + 1,
      title: du.title,
      summary: '',
      difficulty: du.difficulty,
      importance: du.importance,
      estMinutes: du.estMinutes,
      prerequisiteIds: du.prerequisiteKeys.map((k) => unitIds.get(k)).filter((x): x is string => !!x),
      sourceRefs: ref(du.pageFrom),
    });
    let ord = 0;
    for (const dl of du.lessons) {
      const lessonId = newId('les_');
      const conceptIds: string[] = [];
      for (const dc of dl.concepts) {
        const c: Concept = { id: newId('cpt_'), trackId, unitId, name: dc.name, definition: dc.definition, kind: dc.kind, sourceRefs: ref(dc.page, dc.excerpt) };
        concepts.push(c);
        conceptIds.push(c.id);
        const cloze = clozeFromDefinition(c, unitId, lessonId, dc.page);
        if (cloze) questions.push({ ...cloze, sourceRefs: ref(dc.page, dc.excerpt) });
      }
      const sections: LessonSection[] = [];
      if (dl.text.trim())
        sections.push({
          kind: 'source_text',
          title: dl.pageFrom === dl.pageTo ? `Do material (p. ${dl.pageFrom})` : `Do material (p. ${dl.pageFrom}–${dl.pageTo})`,
          body: dl.text,
          sourceRefs: ref(dl.pageFrom),
        });
      if (dl.concepts.length)
        sections.push({
          kind: 'summary',
          title: 'Definições encontradas no material',
          body: dl.concepts.map((c) => `- **${c.name}**: ${c.definition}`).join('\n'),
        });
      lessons.push({
        id: lessonId,
        unitId,
        ord: ++ord,
        kind: dl.isExercises ? 'practice' : 'lesson',
        title: dl.title,
        sections,
        conceptIds,
        estMinutes: dl.estMinutes,
        status: 'needs_content',
        origin: 'material',
      });
    }
    // Every unit ends with a boss challenge (questions are drawn from the whole unit).
    lessons.push({
      id: newId('les_'),
      unitId,
      ord: ++ord,
      kind: 'boss',
      title: `Desafio final: ${du.title}`,
      sections: [],
      conceptIds: lessons.filter((l) => l.unitId === unitId).flatMap((l) => l.conceptIds),
      estMinutes: Math.max(10, Math.round(du.estMinutes * 0.2 / 5) * 5),
      status: 'ready',
      origin: 'heuristic',
    });
  });

  return {
    track: {
      id: trackId,
      subjectId: opts.subjectId,
      materialId: opts.materialId,
      title: opts.title ?? draft.title,
      description: '',
      status: 'active',
      origin: 'material',
      createdAt: new Date().toISOString(),
    },
    units,
    concepts,
    lessons,
    questions,
  };
}

/** "Mitocôndria é a organela responsável…" → "____ é a organela responsável…" (answer: Mitocôndria). */
export function clozeFromDefinition(c: Concept, unitId: ID, lessonId: ID, page: number): FillBlankQ | null {
  const def = c.definition.trim();
  if (def.length < 15 || c.name.length > 60) return null;
  // The definition must not contain the term itself (it would give the answer away).
  if (def.toLowerCase().includes(c.name.toLowerCase())) return null;
  void page;
  return {
    id: newId('qst_'),
    type: 'fill_blank',
    lessonId,
    unitId,
    conceptIds: [c.id],
    difficulty: 2,
    prompt: 'Complete com o termo correto, de acordo com o material:',
    template: `{{0}} ${def}`,
    blanks: [{ accepted: [c.name] }],
    explanation: `Segundo o material: **${c.name}** ${def}`,
    hints: [`Começa com "${c.name.charAt(0)}" e tem ${c.name.length} caracteres.`],
    variantGroup: `def:${c.id}`,
    sourceRefs: [],
    origin: 'heuristic',
    validated: true,
  };
}
