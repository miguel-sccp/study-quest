import { Sparkles } from 'lucide-react';
import { Card, SectionTitle } from '../ui/kit';

export function AiSettings() {
  return (
    <section id="ia">
      <SectionTitle><span className="flex items-center gap-2"><Sparkles className="size-4" /> Inteligência artificial</span></SectionTitle>
      <Card className="text-sm text-ink-300">Em breve: configure provedores de IA para gerar explicações e exercícios.</Card>
    </section>
  );
}
