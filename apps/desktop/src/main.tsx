import { StrictMode, useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HashRouter } from 'react-router';
import './styles.css';
import { AppProvider } from './lib/app';
import { ToastProvider } from './ui/kit';
import { App } from './App';
import { applyTheme } from './lib/theme';
import { installClickSounds } from './lib/sound';
import { installFullscreen } from './lib/fullscreen';
import { Splash, splashEnabled } from './ui/Splash';
import { initLang, useLang } from './lib/i18n';
import { Snowfall } from './ui/Snowfall';
import { takeRecovery, useRecovery } from './lib/recovery';
import { NewPasswordScreen } from './pages/PasswordReset';

// Antes das rotas: o link "esqueci minha senha" traz os dados dele depois do "#".
takeRecovery();
applyTheme();
installClickSounds();
installFullscreen();

/** Abertura (Study Quest + gatinho + som) por cima do app enquanto ele carrega. */
function Opening() {
  const [show, setShow] = useState(splashEnabled);
  const done = useCallback(() => setShow(false), []);
  return show ? <Splash onDone={done} /> : null;
}

/** Ao trocar o idioma, redesenha as telas (a rota fica no endereço, então o aluno não sai da página). */
function Localized() {
  const lang = useLang();
  const recovery = useRecovery();
  if (recovery) return <NewPasswordScreen recovery={recovery} />;
  return <App key={lang} />;
}

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 5_000, refetchOnWindowFocus: false, retry: false } } });

void initLang().then(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <HashRouter>
            <Localized />
            <Snowfall />
            <Opening />
          </HashRouter>
        </ToastProvider>
      </QueryClientProvider>
    </AppProvider>
  </StrictMode>,
));
