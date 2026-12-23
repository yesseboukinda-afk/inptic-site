'use client';

import { useEffect, useState } from 'react';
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

  useEffect(() => {
    let active = true;
    const sync = async () => {
      setLoaded(false);
      const [sessionResult, visibilityResponse] = await Promise.all([
        authClient.auth.getSession(),
        fetch('/api/site-visibility', { cache: 'no-store' }).then((response) => response.json().catch(() => ({}))),
      ]);
      if (!active) return;
      const role = sessionResult.data.session?.user.app_metadata?.role;
      setIsSuperAdmin(isSuperAdminRole(typeof role === 'string' ? role : null));
      setHiddenPaths(Array.isArray(visibilityResponse.hiddenPaths) ? visibilityResponse.hiddenPaths : []);
      setLoaded(true);
    };
    void sync();
    window.addEventListener('auth-state-changed', sync);
    return () => {
      active = false;
      window.removeEventListener('auth-state-changed', sync);
    };
  }, [pathname]);

  const normalizedPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  const isHidden = hiddenPaths.some((path) =>
    path === '/' ? normalizedPath === '/' : normalizedPath === path || normalizedPath.startsWith(`${path}/`)
  );

  useEffect(() => {
    if (!loaded || isSuperAdmin || !isHidden) return;
    const current = document.querySelector('main');
    if (!current) return;
    const originalDisplay = current.style.display;
    current.style.display = 'none';
    return () => {
      current.style.display = originalDisplay;
    };
  }, [isHidden, isSuperAdmin, loaded]);

  const toggleVisibility = async () => {
    if (pending) return;
    setPending(true);
    setActionError('');
    try {
      const response = await fetch('/api/site-visibility', {
        method: 'PATCH',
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
