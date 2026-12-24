import { useMemo, type CSSProperties } from 'react';
import { isChristmasSeason } from '../lib/season';

/**
 * Neve caindo por cima do app inteiro no tema de Natal (ver lib/season.ts).
 * Poucos flocos pequenos, não pega clique (pointer-events: none), fica abaixo das janelas e avisos
 * e some para quem pediu menos movimento no sistema.
 */
export function Snowfall() {
  const on = isChristmasSeason();
  const flakes = useMemo(() => {
    const small = typeof innerWidth === 'number' && innerWidth < 640;
    const count = small ? 18 : 32;
    // Gerador fixo: os flocos ficam no mesmo lugar a cada abertura (sem "pulos" ao renderizar de novo).
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    return Array.from({ length: count }, (_, i) => {
      const size = 2 + rnd() * 4;
      const duration = 9 + rnd() * 10;
      return {
        key: i,
        style: {
          // Faixa de 5% a 90% e desvio de até 16px: nenhum floco sai da largura da tela, nem no iPhone SE.
          left: `${(5 + rnd() * 85).toFixed(2)}%`,
          width: `${size.toFixed(1)}px`,
          height: `${size.toFixed(1)}px`,
          opacity: (0.45 + rnd() * 0.45).toFixed(2),
          animationDuration: `${duration.toFixed(1)}s`,
          animationDelay: `-${(rnd() * duration).toFixed(1)}s`,
          '--sq-drift': `${Math.round(rnd() * 32 - 16)}px`,
        } as CSSProperties,
      };
    });
  }, []);
  if (!on) return null;
  return (
    <div className="sq-snow" aria-hidden data-testid="snowfall">
      {flakes.map((f) => <span key={f.key} style={f.style} />)}
    </div>
  );
}
