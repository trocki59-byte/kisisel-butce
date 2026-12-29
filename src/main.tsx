import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

const UPDATE_CHECK_INTERVAL_MS = 60_000;
const RELOAD_GUARD_KEY = 'kb_auto_reloaded_version';

let isReloadingForUpdate = false;

async function applyAutomaticUpdate(targetVersion?: string) {
  if (isReloadingForUpdate) return;
  if (targetVersion) {
    try {
      if (sessionStorage.getItem(RELOAD_GUARD_KEY) === targetVersion) {
        return;
      }
      sessionStorage.setItem(RELOAD_GUARD_KEY, targetVersion);
    } catch {
      // Ignore storage access restrictions
    }
  }
  isReloadingForUpdate = true;
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // Ignore cache clear failures
  }
  window.location.reload();
}

async function checkForNewVersion() {
  if (import.meta.env.DEV || isReloadingForUpdate) return;
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) return;
    const data = (await res.json()) as { version?: string };
    if (data.version && data.version !== __APP_VERSION__) {
      await applyAutomaticUpdate(data.version);
    }
  } catch {
    // Offline or transient network error; skip silently
  }
}

function setupAutomaticUpdates() {
  if (import.meta.env.DEV) return;

  let swRegistration: ServiceWorkerRegistration | null = null;

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) {
        void applyAutomaticUpdate();
      }
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          swRegistration = reg;
          void reg.update().catch(() => {});
        })
        .catch(() => {
          // Optional in restricted preview frames
        });
    });
  }

  const runCheck = () => {
    if (document.visibilityState === 'hidden') return;
    void swRegistration?.update().catch(() => {});
    void checkForNewVersion();
  };

  window.addEventListener('load', () => {
    void checkForNewVersion();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      runCheck();
    }
  });

  window.addEventListener('focus', runCheck);
  window.addEventListener('online', runCheck);
  window.setInterval(runCheck, UPDATE_CHECK_INTERVAL_MS);
}

setupAutomaticUpdates();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
