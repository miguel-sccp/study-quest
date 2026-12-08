import { Link } from 'react-router';
import { Sparkles } from 'lucide-react';
import { Button } from './kit';

/** Placeholder until the AI layer is configured (see lib/ai). */
export function GenerateLessonButton({ lessonId }: { lessonId: string }) {
  void lessonId;
  return (
    <Link to="/configuracoes#ia"><Button size="sm" variant="boss"><Sparkles className="size-4" /> Gerar com IA</Button></Link>
  );
}
