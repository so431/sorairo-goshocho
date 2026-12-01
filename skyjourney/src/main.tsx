import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { StoreProvider } from './state/store';
import { DexieRepository } from './data/repository';
import { registerSW } from 'virtual:pwa-register';

const repo = new DexieRepository();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider repo={repo}>
      <App />
    </StoreProvider>
  </StrictMode>,
);

if ('serviceWorker' in navigator) registerSW({ immediate: true });
