import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useApp } from './app';

const IDLE_MS = 90_000;

/**
 * Measures *active* study time: the clock only runs while the window is visible and the
 * student interacted recently (no XP or goal credit for leaving the app open).
 */
export function useStudyTimer(trackId: string | null, lessonId: string | null, enabled = true) {
  const { repo } = useApp();
  const qc = useQueryClient();
  const sessionId = useRef<string | null>(null);
  const active = useRef(0);
  useEffect(() => {
    if (!enabled) return;
    let lastInteraction = Date.now();
    let lastTick = Date.now();
    let cancelled = false;
    const mark = () => (lastInteraction = Date.now());
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'mousemove'] as const;
    events.forEach((e) => addEventListener(e, mark, { passive: true }));
    repo.startSession(trackId, lessonId).then((s) => {
      if (cancelled) void repo.updateSession(s.id, 0, true);
      else sessionId.current = s.id;
    });
    const tick = setInterval(() => {
      const now = Date.now();
      if (document.visibilityState === 'visible' && now - lastInteraction < IDLE_MS) active.current += now - lastTick;
      lastTick = now;
    }, 1000);
    const save = setInterval(() => sessionId.current && repo.updateSession(sessionId.current, active.current, false), 15_000);
    return () => {
      cancelled = true;
      clearInterval(tick);
      clearInterval(save);
      events.forEach((e) => removeEventListener(e, mark));
      if (sessionId.current) {
        void repo.updateSession(sessionId.current, active.current, true).then(() => qc.invalidateQueries({ queryKey: ['stats'] }));
      }
    };
  }, [repo, trackId, lessonId, enabled, qc]);
  return { sessionId, activeMs: active };
}
