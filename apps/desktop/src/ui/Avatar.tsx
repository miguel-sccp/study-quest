import { avatarFor } from '../lib/avatar';
import { usePlan } from '../lib/premium';
import { useProfile } from '../lib/settings';
import { cx } from './kit';

/** Avatar do perfil. No Premium ganha a moldura dourada. */
export function Avatar({ size = 36, className }: { size?: number; className?: string }) {
  const { profile } = useProfile();
  const premium = !!usePlan();
  const a = avatarFor(profile.avatar, premium);
  return (
    <span
      role="img"
      aria-label={`Avatar: ${a.label}${premium ? ' (Premium)' : ''}`}
      className={cx('inline-grid shrink-0 place-items-center rounded-full bg-ink-800', premium ? 'ring-2 ring-xp-500' : 'ring-1 ring-ink-600', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.55) }}
    >
      {a.emoji}
    </span>
  );
}
