import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, PlayCircle } from 'lucide-react';
import type { Lesson } from '@sq/core';
import { useApp } from '../lib/app';
import { VIDEO_CHANNELS, videoSearchUrl, videoSubject } from '../lib/videoLessons';
import { isTauri } from '../platform/env';
import { t } from '../lib/i18n';

async function openExternal(url: string) {
  if (isTauri) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

/** "Ver videoaula": só no fim da lição. Mostra 2 ou 3 canais da matéria e abre a busca do tema no YouTube. */
export function VideoLessonButton({ lesson, trackTitle }: { lesson: Lesson; trackTitle: string }) {
  const { repo } = useApp();
  const [open, setOpen] = useState(false);
  const subjectName = useQuery({
    queryKey: ['lesson-subject-name', lesson.unitId],
    queryFn: async () => {
      const unit = await repo.getUnit(lesson.unitId);
      const track = unit ? await repo.getTrack(unit.trackId) : null;
      if (!track) return null;
      return (await repo.listSubjects()).find((s) => s.id === track.subjectId)?.name ?? null;
    },
  });
  const subject = videoSubject([subjectName.data, trackTitle, lesson.title]);
  const channels = VIDEO_CHANNELS[subject];
  const topic = lesson.title;
  return (
    <div className="mt-12 overflow-hidden rounded-lg border border-ink-700 bg-folha">
      <button onClick={() => setOpen((x) => !x)} aria-expanded={open} className="flex w-full items-center gap-3 px-5 py-4 text-left text-[15px] font-semibold hover:bg-ink-800">
        <PlayCircle className="size-6 text-danger-400" /> <span className="flex-1">{t('Ver videoaula')}</span>
        <span className="text-[13px] font-normal text-ink-400">{t('no YouTube')}</span>
      </button>
      {open && (
        <ul className="sq-rise divide-y divide-ink-700 border-t border-ink-700">
          {channels.map((c) => (
            <li key={c}>
              <button onClick={() => void openExternal(videoSearchUrl(topic, c))} className="flex w-full items-center gap-3 px-5 py-3 text-left text-[15px] text-ink-200 hover:bg-ink-800">
                <span className="flex-1">{c}</span> <ExternalLink className="size-4 text-ink-400" />
              </button>
            </li>
          ))}
          <li>
            <button onClick={() => void openExternal(videoSearchUrl(`${topic} ${trackTitle}`))} className="flex w-full items-center gap-3 px-5 py-3 text-left text-[14px] text-ink-400 hover:bg-ink-800">
              <span className="flex-1">{t('Buscar no YouTube todo')}</span> <ExternalLink className="size-4" />
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
