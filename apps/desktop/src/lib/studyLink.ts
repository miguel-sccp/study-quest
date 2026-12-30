/** Endereço do "Estudar um tema" já preenchido com a matéria, o assunto e o que cai na prova. */
export function studyLink(o: { subject?: string | null; topic: string; focus?: string; examId?: string | null }) {
  const p = new URLSearchParams();
  if (o.subject) p.set('materia', o.subject);
  p.set('tema', o.topic.slice(0, 140));
  if (o.focus?.trim()) p.set('foco', o.focus.trim().slice(0, 200));
  if (o.examId) p.set('prova', o.examId);
  return `/estudar?${p.toString()}`;
}
