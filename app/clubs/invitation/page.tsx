'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { LoaderCircle, ShieldCheck } from 'lucide-react';
import { authClient } from '@/lib/auth-client';

type Invitation = {
  email: string;
  clubSlug: string;
  clubName: string;
  subclubSlug: string | null;
  subclubName: string | null;
  expiresAt: string;
};

type SignedInUser = {
  email: string;
};

export default function ClubInvitationPage() {
  const [token, setToken] = useState('');
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [user, setUser] = useState<SignedInUser | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const invitationToken = new URLSearchParams(window.location.search).get('token') || '';
    setToken(invitationToken);
    if (!invitationToken) {
      setError('Lien d’invitation invalide.');
      setLoading(false);
      return;
    }

    void Promise.all([
      fetch(`/api/clubs/admin-invitations?token=${encodeURIComponent(invitationToken)}`, { cache: 'no-store' })
        .then(async (response) => {
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || 'Invitation introuvable.');
          setInvitation(result.invitation as Invitation);
        }),
      authClient.auth.getSession().then(({ data }) => {
        if (data.session?.user.email) setUser({ email: data.session.user.email });
      }),
    ]).catch((loadError: unknown) => {
      setError(loadError instanceof Error ? loadError.message : 'Impossible de charger cette invitation.');
    }).finally(() => setLoading(false));
  }, []);

  const acceptInvitation = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/clubs/admin-invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible d’accepter cette invitation.');
      setMessage('Invitation acceptée. Votre attribution de responsable est maintenant active.');
      window.setTimeout(() => window.location.assign('/clubs'), 900);
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : 'Impossible d’accepter cette invitation.');
    } finally {
      setSaving(false);
    }
  };

  const authenticateAndAccept = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!invitation) return;
    setSaving(true);
    setError('');
    try {
      if (mode === 'signup') {
        const result = await authClient.auth.signUp({
          email: invitation.email,
          password,
          options: { data: { name } },
        });
        if (result.error) throw result.error;
        if (!result.data.session) throw new Error('Le compte a été créé, mais la connexion n’a pas abouti. Connectez-vous pour continuer.');
        setUser({ email: invitation.email });
      } else {
        const result = await authClient.auth.signInWithPassword({ email: invitation.email, password });
        if (result.error) throw result.error;
        setUser({ email: result.data.user?.email || invitation.email });
      }

      const response = await fetch('/api/clubs/admin-invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible d’accepter cette invitation.');
      setMessage('Invitation acceptée. Votre attribution de responsable est maintenant active.');
      window.setTimeout(() => window.location.assign('/clubs'), 900);
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Connexion ou création du compte impossible.');
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    const result = await authClient.auth.signOut();
    if (result.error) {
      setError(result.error.message);
      return;
    }
    setUser(null);
  };

  const matchingAccount = user && invitation && user.email.toLowerCase() === invitation.email.toLowerCase();

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-lg sm:p-9">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-blue-800">
          <ShieldCheck size={25} aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-2xl font-black text-slate-900">Invitation à administrer un club</h1>
        {loading ? (
          <div className="flex items-center gap-2 py-10 text-sm text-slate-600"><LoaderCircle size={18} className="animate-spin" /> Vérification de l’invitation…</div>
        ) : invitation ? (
          <>
            <p className="mt-3 leading-7 text-slate-600">
              Vous êtes invité(e) à administrer{' '}
              <strong className="text-slate-900">{invitation.subclubName || invitation.clubName}</strong>
              {invitation.subclubName && <> au sein du club <strong className="text-slate-900">{invitation.clubName}</strong></>}.
              L’invitation a été envoyée à <strong className="text-slate-900">{invitation.email}</strong>.
            </p>
            {matchingAccount ? (
              <div className="mt-6 rounded-xl bg-blue-50 p-4">
                <p className="text-sm text-slate-700">Connecté en tant que {user.email}.</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void acceptInvitation()}
                    disabled={saving}
                    className="rounded-lg bg-blue-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
                  >
                    {saving ? 'Acceptation…' : 'Accepter l’invitation'}
                  </button>
                  <button type="button" onClick={() => void signOut()} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">
                    Changer de compte
                  </button>
                </div>
              </div>
            ) : user ? (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm text-amber-900">Connecté avec {user.email}. Connectez-vous avec l’adresse invitée pour continuer.</p>
                <button type="button" onClick={() => void signOut()} className="mt-3 rounded-lg border border-amber-300 px-4 py-2 text-sm font-semibold text-amber-900">
                  Changer de compte
                </button>
              </div>
            ) : (
              <div className="mt-6">
                <div className="flex gap-2 border-b border-slate-200">
                  <button type="button" onClick={() => setMode('login')} className={`px-3 py-2 text-sm font-semibold ${mode === 'login' ? 'border-b-2 border-blue-800 text-blue-900' : 'text-slate-500'}`}>
                    J’ai déjà un compte
                  </button>
                  <button type="button" onClick={() => setMode('signup')} className={`px-3 py-2 text-sm font-semibold ${mode === 'signup' ? 'border-b-2 border-blue-800 text-blue-900' : 'text-slate-500'}`}>
                    Créer un compte
                  </button>
                </div>
                <form onSubmit={(event) => void authenticateAndAccept(event)} className="mt-4 space-y-4">
                  {mode === 'signup' && (
                    <label className="block text-sm font-semibold text-slate-700">
                      Nom complet
                      <input
                        required
                        autoComplete="name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"
                      />
                    </label>
                  )}
                  <label className="block text-sm font-semibold text-slate-700">
                    Mot de passe
                    <input
                      required
                      type="password"
                      minLength={mode === 'signup' ? 6 : undefined}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
                  >
                    {saving && <LoaderCircle size={16} className="animate-spin" />}
                    {mode === 'signup' ? 'Créer mon compte et accepter' : 'Me connecter et accepter'}
                  </button>
                </form>
              </div>
            )}
          </>
        ) : null}
        {error && <p role="alert" className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
        {message && <p role="status" className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}
        <Link href="/clubs" className="mt-7 inline-block text-sm font-semibold text-blue-800 hover:underline">Retour aux clubs</Link>
      </section>
    </main>
  );
}
