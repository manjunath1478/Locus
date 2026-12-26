import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from '@/App';
import { usePwaUpdateStore } from '@/stores/usePwaUpdateStore';
import '@/index.css';
import '@/theme/studyPulse.css';
import '@/theme/study.css';
import '@/theme/workspacePolish.css';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    const key = 'locus_preload_reload_at';
    const last = Number(window.sessionStorage.getItem(key) || '0');
    if (Date.now() - last > 15_000) {
      window.sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  });
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const updateSW = registerSW({
    immediate: false,
    onNeedRefresh() {
      usePwaUpdateStore.getState().setUpdateReady(() => updateSW(true));
    },
  });
}

const rootEl = document.getElementById('root');

if (!rootEl) {
  throw new Error('Root mount element #root was not found.');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
