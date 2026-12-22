import { useEffect, useState } from 'react';
import { Flame } from 'lucide-react';
import { streakReminder } from '../lib/streakReminder';

/** Aviso no Início a partir das 20h. Confere a hora a cada minuto, então aparece mesmo com o app aberto desde cedo. */
export function StreakReminder({ fire, goalMetToday }: { fire: { count: number; daysLeft: number }; goalMetToday: boolean }) {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const id = setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => clearInterval(id);
  }, []);
  const text = streakReminder(hour, fire, goalMetToday);
  if (!text) return null;
  return (
    <div role="status" className="mb-6 flex items-center gap-3 rounded-2xl border border-xp-500/50 bg-xp-500/10 px-4 py-3 text-sm">
      <Flame className="size-5 shrink-0 text-xp-500" />
      <span>{text}</span>
    </div>
  );
}
