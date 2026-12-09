'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LoaderCircle } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { canAccessStaffService } from '@/lib/roles';
import TechVeilleFeed from '@/components/TechVeilleFeed';
import EReputationDashboard from '@/components/EReputationDashboard';

export default function VeilleClient() {
  const router = useRouter();
  const [accessToken, setAccessToken] = useState('');
  const [canViewReputation, setCanViewReputation] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [activeView, setActiveView] = useState<'it' | 'reputation'>('it');

  useEffect(() => {
    let active = true;
    void authClient.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      const session = data.session;
      if (error || !session) {
        router.replace('/candidat');
        return;
      }

      const role = session.user.app_metadata?.role ?? session.user.app_metadata?.roles;
      const assignedService = session.user.user_metadata?.service ?? session.user.user_metadata?.department;
      if (!canAccessStaffService(role, 'announcements', assignedService)) {
        router.replace('/candidat');
        return;
      }

      setAccessToken(session.access_token);
      setCanViewReputation(canAccessStaffService(role, 'reputation', assignedService));
      setCheckingAccess(false);
    });

    return () => {
      active = false;
    };
  }, [router]);

  if (checkingAccess) {
    return (
      <main className="grid min-h-[60vh] place-items-center bg-slate-50">
        <p className="inline-flex items-center gap-2 text-sm font-medium text-slate-600">
          <LoaderCircle size={18} className="animate-spin" /> Vérification de votre accès…
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {canViewReputation && (
          <div
            role="tablist"
            aria-label="Choisir une veille"
            className="mx-auto mb-6 flex w-fit max-w-full rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
          >
            <button
              id="veille-it-tab"
              type="button"
              role="tab"
              aria-selected={activeView === 'it'}
              aria-controls="veille-it-panel"
              onClick={() => setActiveView('it')}
              className={`rounded-lg px-4 py-2.5 text-sm font-bold transition ${
                activeView === 'it'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              Veille IT &amp; IA
            </button>
            <button
              id="veille-reputation-tab"
              type="button"
              role="tab"
              aria-selected={activeView === 'reputation'}
              aria-controls="veille-reputation-panel"
              onClick={() => setActiveView('reputation')}
              className={`rounded-lg px-4 py-2.5 text-sm font-bold transition ${
                activeView === 'reputation'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              E-réputation
            </button>
          </div>
        )}

        {canViewReputation ? (
          <div
            id={activeView === 'reputation' ? 'veille-reputation-panel' : 'veille-it-panel'}
            role="tabpanel"
            aria-labelledby={activeView === 'reputation' ? 'veille-reputation-tab' : 'veille-it-tab'}
            tabIndex={0}
          >
            {activeView === 'reputation'
              ? <EReputationDashboard accessToken={accessToken} />
              : <TechVeilleFeed accessToken={accessToken} />}
          </div>
        ) : (
          <TechVeilleFeed accessToken={accessToken} />
        )}
      </div>
    </main>
  );
}
