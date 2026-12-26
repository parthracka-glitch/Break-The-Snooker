import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/index.css';
import { logger } from './utils/logger';

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    logger.error('GlobalError', event.message || 'Unhandled window error', event.error || event.filename);
  });
  window.addEventListener('unhandledrejection', (event) => {
    logger.error('UnhandledRejection', 'Unhandled promise rejection', event.reason);
  });
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Ensure no stale service workers or cached chunks corrupt Vite development
if (typeof window !== 'undefined') {
  const isLocalDev =
    import.meta.env.DEV ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.port === '5173';

  if (isLocalDev) {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const registration of registrations) {
          registration.unregister().catch((error) => {
            console.warn('[BREAK PWA] Failed to unregister dev service worker:', error);
          });
        }
      });
    }
    if ('caches' in window) {
      caches.keys().then((keys) => {
        for (const key of keys) {
          caches.delete(key);
        }
      });
    }
  } else if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          registration.update().catch(() => {});
        })
        .catch((error) => {
          console.warn('[BREAK PWA] ServiceWorker registration failed:', error);
        });
    });
  }
}

