'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, LoaderCircle, Mail, Paperclip, Send, X } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { isCommunicationRole, isSuperAdminRole } from '@/lib/roles';

export default function CommunicationNewsletterPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    void authClient.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) {
        setError('La session ne peut pas être vérifiée.');
        setLoading(false);
        return;
      }
      const role = data.session?.user.app_metadata?.role;
      if (!data.session || (!isSuperAdminRole(role) && !isCommunicationRole(role))) {
        router.replace('/candidat');
        return;
      }
      setAuthorized(true);
      setLoading(false);
    });
    return () => { active = false; };
  }, [router]);

  const sendNewsletter = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!subject.trim() || !title.trim() || content.trim().length < 10) {
      setError('Renseignez le sujet, le titre et un contenu d’au moins 10 caractères.');
      return;
    }
    if (!window.confirm('Envoyer cette newsletter aux abonnés actifs ?')) return;

    setSending(true);
    setError('');
    setMessage('');
    try {
      const form = new FormData();
      form.set('subject', subject.trim());
      form.set('title', title.trim());
      form.set('content', content.trim());
      attachments.forEach((file) => form.append('attachments', file));
      const response = await fetch('/api/admin/newsletter/send', { method: 'POST', body: form });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Impossible d’envoyer la newsletter.');
      setMessage(`Newsletter envoyée : ${result.sent} réussi(s), ${result.failed} échec(s).`);
      setSubject('');
      setTitle('');
      setContent('');
      setAttachments([]);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Impossible d’envoyer la newsletter.');
    } finally {
      setSending(false);
    }
  };

  if (!authorized) {
    return (
      <main className="grid min-h-[60vh] place-items-center bg-slate-50 px-4">
        <p className="text-sm font-medium text-slate-500">{loading ? 'Vérification de l’accès…' : error || 'Redirection…'}</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-950">
          <ArrowLeft size={16} aria-hidden="true" />
          Retour au site
        </Link>
        <header className="mt-5 flex items-center justify-between rounded-3xl bg-slate-950 px-6 py-8 text-white shadow-xl sm:px-10">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-blue-200">Administration communication</p>
            <h1 className="mt-2 text-3xl font-black">Rédiger une newsletter</h1>
          </div>
          <Mail size={36} className="text-blue-200" aria-hidden="true" />
        </header>

        {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {message && <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <form onSubmit={sendNewsletter} className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-bold">Sujet de l’e-mail</span>
                <input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" />
              </label>
              <label className="block">
                <span className="mb-2 block text-sm font-bold">Titre affiché</span>
                <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" />
              </label>
            </div>
            <label className="block">
              <span className="mb-2 block text-sm font-bold">Contenu</span>
              <textarea value={content} onChange={(event) => setContent(event.target.value)} maxLength={50000} rows={14} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm leading-7" />
            </label>
            <div>
              <span className="mb-2 block text-sm font-bold">Images, vidéos et documents</span>
              <label className="flex cursor-pointer items-center justify-center gap-3 rounded-xl border-2 border-dashed border-slate-300 px-4 py-8 text-sm font-semibold text-slate-600">
                <Paperclip size={20} aria-hidden="true" />
                Ajouter des fichiers
                <input type="file" multiple accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip" className="sr-only" onChange={(event) => setAttachments((current) => [...current, ...Array.from(event.target.files || [])])} />
              </label>
              {attachments.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {attachments.map((file, index) => (
                    <li key={`${file.name}-${file.size}-${index}`} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
                      <span className="truncate">{file.name}</span>
                      <button type="button" onClick={() => setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="p-1 text-slate-400" aria-label={`Retirer ${file.name}`}><X size={16} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex justify-end border-t border-slate-200 pt-5">
              <button type="submit" disabled={sending} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-60">
                {sending ? <LoaderCircle size={17} className="animate-spin" /> : <Send size={17} />}
                {sending ? 'Envoi en cours…' : 'Envoyer la newsletter'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
