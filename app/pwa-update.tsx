'use client';

import { useEffect, useState } from 'react';

export default function PwaUpdate({ workerUrl }: { workerUrl: string }) {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let disposed = false;
    let registration: ServiceWorkerRegistration | undefined;
    let installing: ServiceWorker | null = null;

    function showUpdate() {
      if (!disposed && navigator.serviceWorker.controller) setWaiting(registration?.waiting ?? null);
    }

    function watchInstallation() {
      installing?.removeEventListener('statechange', showUpdate);
      installing = registration?.installing ?? null;
      installing?.addEventListener('statechange', showUpdate);
      showUpdate();
    }

    function checkForUpdate() {
      if (document.visibilityState === 'visible') void registration?.update().catch(() => {});
    }

    navigator.serviceWorker.register(workerUrl, { updateViaCache: 'none' }).then((result) => {
      if (disposed) return;
      registration = result;
      registration.addEventListener('updatefound', watchInstallation);
      document.addEventListener('visibilitychange', checkForUpdate);
      watchInstallation();
    }).catch((error) => console.error('TypeReady service worker registration failed:', error));

    return () => {
      disposed = true;
      registration?.removeEventListener('updatefound', watchInstallation);
      installing?.removeEventListener('statechange', showUpdate);
      document.removeEventListener('visibilitychange', checkForUpdate);
    };
  }, [workerUrl]);

  if (!waiting) return null;

  return (
    <aside className="shell pwa-update" role="status">
      A TypeReady update is ready. Save your current work before reloading.
      <button type="button" disabled={updating} onClick={() => {
        if (waiting.state === 'activated' || waiting.state === 'redundant') {
          window.location.reload();
          return;
        }
        navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
        setUpdating(true);
        waiting.postMessage('activate-update');
      }}>
        {updating ? 'Updating...' : 'Reload to update'}
      </button>
    </aside>
  );
}
