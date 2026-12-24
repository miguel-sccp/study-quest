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
import { Splash, splashEnabled } from './ui/Splash';
import { Snowfall } from './ui/Snowfall';

applyTheme();
installClickSounds();

/** Abertura (Study Quest + gatinho + som) por cima do app enquanto ele carrega. */
function Opening() {
  const [show, setShow] = useState(splashEnabled);
  const done = useCallback(() => setShow(false), []);
  return show ? <Splash onDone={done} /> : null;
}

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 5_000, refetchOnWindowFocus: false, retry: false } } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <HashRouter>
            <App />
            <Snowfall />
            <Opening />
          </HashRouter>
        </ToastProvider>
      </QueryClientProvider>
    </AppProvider>
  </StrictMode>,
);
