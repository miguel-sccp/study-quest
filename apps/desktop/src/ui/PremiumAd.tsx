import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Play, X } from 'lucide-react';
import { useApp } from '../lib/app';
import { PRICES, priceLabel } from '../lib/prices';
import { t, useLang } from '../lib/i18n';
import { PeekScene } from './PeekCat';
import { useCatBreed } from './CatBreedPicker';

const file = (name: string) => new URL(`anuncio/${name}`, document.baseURI).href;

/**
 * Anúncio do próprio Premium, em tela inteira depois da lição. Marcado como anúncio, com o Fechar valendo na hora.
 * O vídeo só toca quando a pessoa aperta (nada de som de surpresa na sala). A voz do Otto é em português:
 * em inglês e espanhol, ou se o vídeo não abrir, quem fala é o Otto do próprio app, com o texto traduzido.
 */
export function PremiumAd({ onClose }: { onClose: () => void }) {
  const { study } = useApp();
  const streak = useQuery({ queryKey: ['fire'], queryFn: async () => (await study.stats(1)).fire.count }).data ?? 0;
  const lang = useLang();
  const breed = useCatBreed();
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const withVideo = lang === 'pt' && !failed;
  const price = t('{mes} por mês ou {ano} por ano', { mes: priceLabel(PRICES.premium.month), ano: priceLabel(PRICES.premium.year ?? PRICES.premium.month * 12) });

  return (
    <div className="sq-campo flex min-h-full flex-col" data-anuncio>
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-titulo text-[15px] font-bold leading-tight">
          <span className="rounded-[4px] border-2 border-white px-2 py-0.5">{t('Anúncio')}</span> {t('do próprio Study Quest')}
        </p>
        <button type="button" onClick={onClose} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[10px] px-3 font-titulo text-[16px] font-bold hover:bg-white/15">
          {t('Fechar')} <X className="size-5" />
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center px-4 pb-6">
        {withVideo ? (
          <div className="relative mx-auto aspect-[3/4] max-h-[54vh] max-w-full overflow-hidden rounded-[6px]">
            <video ref={video} className="size-full" src={file('premium.mp4')} poster={file('premium.jpg')} preload="none" playsInline controls={playing}
              aria-label={t('Vídeo do Otto sobre o Premium')} onPlay={() => setPlaying(true)} onError={() => setFailed(true)} />
            {!playing && (
              <button type="button" onClick={() => { void video.current?.play().catch(() => setFailed(true)); }} className="absolute inset-0 grid place-items-end justify-center pb-5">
                <span className="inline-flex h-12 items-center gap-2 rounded-[10px] bg-[#0b4a2e] px-5 font-titulo text-[17px] font-bold text-white shadow-lg">
                  <Play className="size-5 fill-current" /> {t('Ver o vídeo, com som')}
                </span>
              </button>
            )}
          </div>
        ) : (
          <PeekScene streak={streak} breed={breed} phrase={t('Lição feita. Agora, um anúncio meu.')}>
            <h1 className="text-[32px] font-extrabold leading-none tracking-[-0.02em]">Premium</h1>
            <ul className="mt-3 divide-y divide-ink-700 border-y border-ink-700 font-titulo text-[17px] font-bold">
              <li className="py-2.5">{t('Redação ENEM ilimitada')}</li>
              <li className="py-2.5">{t('Revisão dos erros')}</li>
            </ul>
          </PeekScene>
        )}

        <p className="mt-4 text-center font-titulo text-[17px] font-bold">{price}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className="h-[52px] rounded-[10px] bg-white px-3 font-titulo text-[17px] font-bold hover:bg-white/90" style={{ color: '#0b4a2e' }}>{t('Continuar')}</button>
          <Link to="/premium" className="inline-flex h-[52px] items-center justify-center rounded-[10px] border-2 border-white px-3 text-center font-titulo text-[17px] font-bold leading-tight hover:bg-white/15">{t('Ver o Premium')}</Link>
        </div>
        <p className="mt-3 text-center text-[14px] leading-snug text-white/90">
          {t('Menor de 18 anos: quem assina é o responsável.')}{withVideo && <> {t('Voz do Otto feita com IA.')}</>}
        </p>
      </div>
    </div>
  );
}
