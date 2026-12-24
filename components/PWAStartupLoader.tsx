'use client';

import { useEffect, useState } from 'react';
import StatusAnimation from './StatusAnimation';

const PWA_STARTUP_SHOWN_KEY = 'inptic-pwa-startup-shown';

export default function PWAStartupLoader() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    if (!standalone || sessionStorage.getItem(PWA_STARTUP_SHOWN_KEY)) return;

    sessionStorage.setItem(PWA_STARTUP_SHOWN_KEY, '1');
    setVisible(true);

    const startedAt = performance.now();
    const hideLoader = () => {
      const remaining = Math.max(0, 1100 - (performance.now() - startedAt));
      window.setTimeout(() => setVisible(false), remaining);
    };

    if (document.readyState === 'complete') {
      hideLoader();
    } else {
      window.addEventListener('load', hideLoader, { once: true });
    }

    return () => window.removeEventListener('load', hideLoader);
  }, []);

  if (!visible) return null;

  return (
    <div className="pwa-startup-loader" role="status" aria-live="polite" aria-label="Chargement de l’application INPTIC">
      <div className="pwa-startup-loader-inner">
        <StatusAnimation label="Un instant ..." size={256} mode="loading" />
        <p>Un instant ...</p>
      </div>
    </div>
  );
}
