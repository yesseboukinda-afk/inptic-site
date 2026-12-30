'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { isSuperAdminRole } from '@/lib/roles';

export default function PageVisibilityControl() {
  const pathname = usePathname();
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [hiddenPaths, setHiddenPaths] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState('');
  const [visibilityStatus, setVisibilityStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const syncRequestRef = useRef(0);

  useEffect(() => {
    let active = true;
    const sync = async () => {
      const requestId = ++syncRequestRef.current;
      const [sessionResult, visibilityResult] = await Promise.all([
        authClient.auth.getSession(),
        fetch('/api/site-visibility', { credentials: 'same-origin', cache: 'no-store' })
          .then(async (response) => ({
            response,
            payload: await response.json().catch(() => ({})) as { hiddenPaths?: unknown },
          }))
          .catch(() => null),
      ]);
      if (!active || requestId !== syncRequestRef.current) return;
      const role = sessionResult.data.session?.user.app_metadata?.role;
      setIsSuperAdmin(isSuperAdminRole(typeof role === 'string' ? role : null));
      if (visibilityResult && visibilityResult.response.ok && Array.isArray(visibilityResult.payload.hiddenPaths)) {
        setHiddenPaths(visibilityResult.payload.hiddenPaths.filter((path): path is string => typeof path === 'string'));
        setVisibilityStatus('ready');
      } else {
        setVisibilityStatus('error');
      }
      setLoaded(true);
    };
    void sync();
    window.addEventListener('auth-state-changed', sync);
    window.addEventListener('site-visibility-changed', sync);
    return () => {
      active = false;
      window.removeEventListener('auth-state-changed', sync);
      window.removeEventListener('site-visibility-changed', sync);
    };
  }, [pathname]);

  const normalizedPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  const isHidden = hiddenPaths.some((path) =>
    path === '/' ? normalizedPath === '/' : normalizedPath === path || normalizedPath.startsWith(`${path}/`)
  );

  useEffect(() => {
    if (!loaded || isSuperAdmin) return;
    if (visibilityStatus !== 'ready' || !isHidden) return;

    const originalDisplays = new WeakMap<HTMLElement, string>();

    const hideMainElements = () => {
      document.querySelectorAll<HTMLElement>('main').forEach((current) => {
        if (!originalDisplays.has(current)) {
          originalDisplays.set(current, current.style.display);
        }
        current.style.display = 'none';
      });
    };

    hideMainElements();
    const observer = new MutationObserver(hideMainElements);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      document.querySelectorAll<HTMLElement>('main').forEach((current) => {
        if (originalDisplays.has(current)) {
          current.style.display = originalDisplays.get(current) || '';
        }
      });
    };
  }, [isHidden, isSuperAdmin, loaded, visibilityStatus]);

  const toggleVisibility = async () => {
    if (pending) return;
    setPending(true);
    setActionError('');
    try {
      const response = await fetch('/api/site-visibility', {
        method: 'PATCH',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: normalizedPath, hidden: !isHidden }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Modification impossible.');
      setHiddenPaths(Array.isArray(payload.hiddenPaths) ? payload.hiddenPaths : []);
      window.dispatchEvent(new Event('site-visibility-changed'));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Modification impossible.');
    } finally {
      setPending(false);
    }
  };

  if (!loaded) return null;
  if (!isSuperAdmin) return null;

  return (
    <div className="fixed right-4 top-20 z-[55] flex flex-col items-end gap-2">
      {actionError && (
        <div role="alert" className="max-w-xs rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 shadow-lg">
          {actionError}
        </div>
      )}
      <button
        type="button"
        onClick={() => void toggleVisibility()}
        disabled={pending}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-lg transition hover:border-blue-400 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        aria-label={isHidden ? 'Afficher cette page' : 'Masquer cette page'}
        title={isHidden ? 'Afficher cette page aux utilisateurs' : 'Masquer cette page aux utilisateurs'}
      >
        {pending ? <LoaderCircle size={15} className="animate-spin" /> : isHidden ? <Eye size={15} /> : <EyeOff size={15} />}
        {isHidden ? 'Afficher' : 'Masquer'}
      </button>
    </div>
  );
}
