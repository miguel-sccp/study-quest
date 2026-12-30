import type { ReactNode } from 'react';
import { Crown, Lock } from 'lucide-react';
import { openPremiumSite } from '../lib/premium';
import { Button, Card } from './kit';
import { t } from '../lib/i18n';

/** Cartão de recurso do Premium: cadeado, o que a pessoa ganha e o botão "Torne-se Premium". */
export function PremiumLock({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <Card className="mx-auto max-w-md p-6 text-center">
      <Lock className="mx-auto size-7 text-xp-500" />
      <div className="mt-2 text-lg font-semibold">{title}</div>
      {children && <div className="mt-1 text-sm text-ink-400">{children}</div>}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button onClick={() => void openPremiumSite()}><Crown className="size-4" /> {t('Torne-se Premium')}</Button>
        {action}
      </div>
    </Card>
  );
}
