import { useQuery } from '@tanstack/react-query';
import { studiedDays } from '@sq/core';
import { avatarFor, frameFor, type FrameUnlocks } from '../lib/avatar';
import { useApp } from '../lib/app';
import { usePlan } from '../lib/premium';
import { useBadges, useMyPhoto } from '../lib/photo';
import { useProfile } from '../lib/settings';
import { useTitles } from '../lib/titles';
import { cx } from './kit';
import { t } from '../lib/i18n';

/** O que libera cada moldura para esta conta (Premium, testador no servidor, dias de estudo no aparelho). */
export function useFrameUnlocks(): FrameUnlocks {
  const { study } = useApp();
  const { profile } = useProfile();
  const plan = usePlan();
  const premium = !!plan;
  const badges = useBadges();
  const titles = useTitles();
  const stats = useQuery({ queryKey: ['stats'], queryFn: () => study.stats(profile.dailyGoalMinutes, profile.restWeekdays) });
  const studyDays = stats.data ? studiedDays(stats.data.minutesByDay).size : 0;
  return { premium, tester: !!badges.data?.some((b) => b === 'testador' || b === 'desde_inicio'), studyDays, owner: !!titles.data?.owner, teacher: plan === 'professor', special: !!titles.data?.special };
}

/**
 * Avatar do perfil: a foto aprovada (para todos) ou o avatar escolhido, com a moldura escolhida (Premium).
 * A foto pendente aparece só para a própria pessoa, com um aviso em Configurações.
 */
export function Avatar({ size = 36, className }: { size?: number; className?: string }) {
  const { profile } = useProfile();
  const unlocks = useFrameUnlocks();
  const photo = useMyPhoto();
  const a = avatarFor(profile.avatar, unlocks.premium);
  const frame = frameFor(profile.frame, unlocks);
  const photoUrl = photo.data?.status === 'aprovada' ? photo.data.url : null;
  return (
    <AvatarView size={size} className={className} frame={frame} label={t('Avatar: {nome}', { nome: t(a.label) })} emoji={a.emoji} photoUrl={photoUrl} />
  );
}

export function AvatarView({ size, className, frame, label, emoji, photoUrl }: { size: number; className?: string; frame: string; label: string; emoji: string; photoUrl?: string | null }) {
  const boom = frame === 'explosiva' || frame === 'explosiva-30' || frame === 'coroa' || frame === 'professor' || frame === 'coracao';
  const inner = (
    <span
      role="img"
      aria-label={label}
      className={cx('inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-ink-800', !boom && (frame === 'dourada' ? 'ring-2 ring-xp-500' : 'ring-1 ring-ink-600'), !boom && className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.55) }}
    >
      {photoUrl ? <img src={photoUrl} alt="" className="size-full object-cover" /> : emoji}
    </span>
  );
  if (frame === 'coroa')
    return (
      <span className={cx('frame-coroa relative inline-grid shrink-0', className)} style={{ paddingTop: Math.round(size * 0.28) }}>
        <span aria-hidden className="frame-coroa-icon" style={{ fontSize: Math.round(size * 0.42) }}>👑</span>
        <span className="rounded-full p-[3px] frame-coroa-ring">{inner}</span>
      </span>
    );
  if (frame === 'professor')
    return (
      <span className={cx('frame-coroa relative inline-grid shrink-0', className)} style={{ paddingTop: Math.round(size * 0.28) }}>
        <span aria-hidden className="frame-coroa-icon" style={{ fontSize: Math.round(size * 0.42) }}>🎓</span>
        <span className="rounded-full p-[3px] frame-prof-ring">{inner}</span>
      </span>
    );
  if (frame === 'coracao')
    return (
      <span className={cx('frame-coroa relative inline-grid shrink-0', className)} style={{ paddingTop: Math.round(size * 0.28) }}>
        <span aria-hidden className="frame-coroa-icon frame-coracao-icon" style={{ fontSize: Math.round(size * 0.4) }}>💕</span>
        <span className="rounded-full p-[3px] frame-coracao-ring">{inner}</span>
      </span>
    );
  if (!boom) return inner;
  return <span className={cx('frame-boom inline-grid shrink-0', `frame-${frame}`, className)}>{inner}</span>;
}
