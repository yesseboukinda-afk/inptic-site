'use client';

import { useEffect, useState } from 'react';
import { Loader2, LogIn, LogOut, Mail, Phone, Plus, Trash2, Upload, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { authClient } from '@/lib/auth-client';
import GoogleAuthButton from '@/components/GoogleAuthButton';

type StudentProject = {
  id: string;
  authorUserId: string;
  title: string;
  category: string;
  description: string;
  authorName: string;
  authorEmail: string;
  authorPhone: string;
  authorPhotoUrl: string | null;
  imagePaths: string[];
  imageUrls: string[];
  createdAt: string;
};

export default function Projets() {
  const { t } = useTranslation();
  const [projects, setProjects] = useState<StudentProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessionUser, setSessionUser] = useState<{ id: string; email?: string; user_metadata: Record<string, unknown>; app_metadata: Record<string, unknown> } | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [publishOpen, setPublishOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [activeProject, setActiveProject] = useState<StudentProject | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Génie Logiciel');
  const [description, setDescription] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [authorPhone, setAuthorPhone] = useState('');
  const [editingProject, setEditingProject] = useState<StudentProject | null>(null);
  const [removedImages, setRemovedImages] = useState<string[]>([]);

  async function loadProjects() {
    setLoading(true);
    try {
      const response = await fetch('/api/student-projects', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Chargement impossible.');
      setProjects(Array.isArray(payload.data) ? payload.data : []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProjects();
    authClient.auth.getSession().then(({ data }) => {
      const session = data.session;
      setSessionUser(session?.user || null);
      if (session?.user) {
        const metadata = session.user.user_metadata;
        setAuthorName(String(metadata.full_name || metadata.name || ''));
        setAuthorPhone(String(metadata.phone || ''));
      }
    });
    const { data: { subscription } } = authClient.auth.onAuthStateChange((_event, session) => {
      setSessionUser(session?.user || null);
      if (session?.user) {
        const metadata = session.user.user_metadata;
        setAuthorName(String(metadata.full_name || metadata.name || ''));
        setAuthorPhone(String(metadata.phone || ''));
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginBusy(true);
    setLoginError('');
    const result = await authClient.auth.signInWithPassword({
      email: loginEmail.trim(),
      password: loginPassword,
    });
    if (result.error) setLoginError(result.error.message);
    setLoginBusy(false);
  }

  async function signInWithGoogle() {
    setLoginBusy(true);
    setLoginError('');
    const result = await authClient.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: '/recherche/projets' },
    });
    if (result.error) setLoginError(result.error.message);
  }

  async function publish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const form = event.currentTarget;
      const formData = new FormData(form);
      formData.set('title', title);
      formData.set('category', category);
      formData.set('description', description);
      formData.set('authorName', authorName);
      formData.set('authorPhone', authorPhone);
      formData.set('authorEmail', sessionUser?.email || '');
      if (editingProject) formData.set('removedImages', JSON.stringify(removedImages));
      const response = editingProject
        ? await fetch(`/api/student-projects?id=${encodeURIComponent(editingProject.id)}`, { method: 'PATCH', body: formData })
        : await fetch('/api/student-projects', { method: 'POST', body: formData });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Publication impossible.');
      setPublishOpen(false);
      setEditingProject(null);
      setRemovedImages([]);
      setTitle('');
      setDescription('');
      setMessage(editingProject ? 'Projet modifié avec succès.' : 'Projet publié avec succès.');
      await loadProjects();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Publication impossible.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteProject(project: StudentProject) {
    if (!window.confirm(`Supprimer le projet « ${project.title} » ?`)) return;
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch(`/api/student-projects?id=${encodeURIComponent(project.id)}`, { method: 'DELETE' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Suppression impossible.');
      setActiveProject(null);
      await loadProjects();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Suppression impossible.');
    } finally {
      setSaving(false);
    }
  }

  function openEdit(project: StudentProject) {
    setEditingProject(project);
    setRemovedImages([]);
    setTitle(project.title);
    setCategory(project.category);
    setDescription(project.description);
    setAuthorName(project.authorName);
    setAuthorPhone(project.authorPhone);
    setPublishOpen(true);
  }

  async function signOut() {
    await authClient.auth.signOut();
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <section className="relative isolate overflow-hidden text-white">
        <img src="/banniere/page-projets-recherche.webp" alt="" loading="eager" decoding="async" className="absolute inset-y-0 right-0 z-0 h-full w-3/5 object-cover" aria-hidden="true" />
        <div className="absolute inset-0 z-[1] bg-gradient-to-r from-slate-950 via-slate-950/90 to-cyan-950/20" />
        <div className="relative z-20 mx-auto max-w-6xl px-4 py-16 md:px-8 md:py-20">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-blue-100">{t('header.research')}</p>
          <h1 className="text-4xl font-black md:text-6xl">{t('header.studentProjects')}</h1>
          <p className="mt-5 max-w-3xl text-lg leading-8 text-blue-50">
            Découvrez et publiez les réalisations innovantes des étudiants de l’INPTIC.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 md:px-8">
        {message && <p role="status" className="mb-6 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">{message}</p>}

        {!sessionUser ? (
          <section className="mb-10 grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm md:grid-cols-[minmax(0,1fr)_minmax(280px,420px)]">
            <div className="bg-slate-950 p-6 text-white md:p-8">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300">Espace étudiant</p>
              <h2 className="mt-3 text-2xl font-black">Publiez votre projet</h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">
                Connectez-vous pour présenter votre réalisation, vos résultats et vos coordonnées.
              </p>
            </div>
            <div className="p-6 md:p-8">
              <form onSubmit={signIn} className="space-y-4">
                <label className="block text-sm font-semibold text-slate-700">
                  Adresse e-mail
                  <input type="email" required value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-3" />
                </label>
                <label className="block text-sm font-semibold text-slate-700">
                  Mot de passe
                  <input type="password" required value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-3" />
                </label>
                {loginError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{loginError}</p>}
                <button type="submit" disabled={loginBusy} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-800 px-4 font-bold text-white hover:bg-blue-900 disabled:opacity-60">
                  {loginBusy ? <Loader2 size={18} className="animate-spin" /> : <LogIn size={18} />}
                  Se connecter
                </button>
              </form>
              <GoogleAuthButton
                onClick={() => void signInWithGoogle()}
                separatorLabel="ou"
                ariaLabel="Se connecter avec Google pour publier un projet"
                buttonLabel="Continuer avec Google"
                disabled={loginBusy}
              />
            </div>
          </section>
        ) : (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-cyan-200 bg-cyan-50 p-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-cyan-700">Session étudiant</p>
              <p className="mt-1 font-semibold text-slate-900">{sessionUser.email}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setEditingProject(null); setRemovedImages([]); setTitle(''); setCategory('Génie Logiciel'); setDescription(''); setPublishOpen(true); }} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-800 px-4 text-sm font-bold text-white hover:bg-blue-900">
                <Plus size={17} /> Publier un projet
              </button>
              <button type="button" onClick={() => void signOut()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700">
                <LogOut size={16} /> Déconnexion
              </button>
            </div>
          </div>
        )}

        {publishOpen && (
          <section className="mb-10 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">{editingProject ? 'Modification' : 'Nouvelle réalisation'}</p>
                <h2 className="mt-1 text-2xl font-black">{editingProject ? 'Modifier le projet étudiant' : 'Publier un projet étudiant'}</h2>
              </div>
              <button type="button" onClick={() => { setPublishOpen(false); setEditingProject(null); setRemovedImages([]); }} aria-label="Fermer" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={20} /></button>
            </div>
            <form onSubmit={publish} className="mt-6 grid gap-5 md:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">
                Titre du projet
                <input required minLength={3} maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-3" />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Domaine
                <select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-3">
                  <option>Génie Logiciel</option><option>Cybersécurité</option><option>Réseaux & Télécoms</option><option>Intelligence Artificielle</option><option>Monétique</option><option>Multimédia</option><option>Autre</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Nom de l’étudiant auteur
                <input required maxLength={120} value={authorName} onChange={(event) => setAuthorName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-3" />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Téléphone
                <input required maxLength={40} value={authorPhone} onChange={(event) => setAuthorPhone(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-3" />
              </label>
              <label className="text-sm font-semibold text-slate-700 md:col-span-2">
                Description du projet
                <textarea required minLength={20} maxLength={5000} rows={6} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1.5 w-full resize-y rounded-xl border border-slate-300 px-3 py-3" />
              </label>
              {editingProject && editingProject.imagePaths.length > 0 && (
                <div className="md:col-span-2">
                  <p className="text-sm font-semibold text-slate-700">Images actuelles</p>
                  <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {editingProject.imagePaths.map((imagePath, index) => (
                      <div key={imagePath} className={`relative overflow-hidden rounded-xl border ${removedImages.includes(imagePath) ? 'border-red-400 opacity-40' : 'border-slate-200'}`}>
                        <img src={editingProject.imageUrls[index]} alt={`Image ${index + 1}`} className="h-32 w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setRemovedImages((current) => current.includes(imagePath) ? current.filter((path) => path !== imagePath) : [...current, imagePath])}
                          className="absolute right-2 top-2 rounded-lg bg-white px-2 py-1 text-xs font-bold text-red-700 shadow"
                        >
                          {removedImages.includes(imagePath) ? 'Annuler' : 'Supprimer'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <label className="text-sm font-semibold text-slate-700">
                Photo de l’étudiant
                <input name="authorPhoto" type="file" accept="image/jpeg,image/png,image/webp" className="mt-1.5 w-full rounded-xl border border-slate-300 p-2" />
              </label>
              <label className="text-sm font-semibold text-slate-700">
                {editingProject ? 'Ajouter des images' : 'Images du projet (1 à 6)'}
                <input name="images" type="file" required={!editingProject} multiple accept="image/jpeg,image/png,image/webp" className="mt-1.5 w-full rounded-xl border border-slate-300 p-2" />
              </label>
              <button type="submit" disabled={saving} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-800 px-5 font-bold text-white hover:bg-blue-900 disabled:opacity-60 md:col-span-2 md:justify-self-start">
                {saving ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}
                {editingProject ? 'Enregistrer les modifications' : 'Publier le projet'}
              </button>
            </form>
          </section>
        )}

        {loading ? (
          <div className="flex min-h-52 items-center justify-center gap-2 text-slate-500"><Loader2 size={22} className="animate-spin" /> Chargement des projets…</div>
        ) : projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <h2 className="text-xl font-bold">Aucun projet publié</h2>
            <p className="mt-2 text-sm text-slate-500">Les projets étudiants apparaîtront ici après publication.</p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <article key={project.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <button type="button" onClick={() => setActiveProject(project)} className="block w-full text-left">
                  <div className="aspect-[16/10] bg-slate-950">
                    {project.imageUrls[0] && <img src={project.imageUrls[0]} alt={project.title} className="h-full w-full object-cover" />}
                  </div>
                  <div className="p-5">
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-cyan-700">{project.category}</p>
                    <h2 className="mt-2 text-xl font-black text-slate-900">{project.title}</h2>
                    <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-600">{project.description}</p>
                    <div className="mt-5 flex items-center gap-3 border-t border-slate-100 pt-4">
                      {project.authorPhotoUrl ? (
                        <img src={project.authorPhotoUrl} alt={project.authorName} className="h-11 w-11 rounded-full object-cover" />
                      ) : (
                        <div className="grid h-11 w-11 place-items-center rounded-full bg-slate-900 text-sm font-bold text-white">{project.authorName.slice(0, 1)}</div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-800">{project.authorName}</p>
                        <p className="text-xs text-slate-500">Étudiant auteur</p>
                      </div>
                    </div>
                  </div>
                </button>
                {(sessionUser?.id === project.authorUserId || sessionUser?.app_metadata.role === 'superadmin' || sessionUser?.app_metadata.role === 'super_admin') && (
                  <div className="border-t border-slate-100 px-5 py-3">
                    <button type="button" onClick={() => openEdit(project)} className="text-sm font-bold text-blue-700 hover:underline">
                      Modifier ce projet
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {activeProject && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-4" role="dialog" aria-modal="true" aria-label={activeProject.title}>
          <article className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-cyan-700">{activeProject.category}</p>
                <h2 className="mt-1 text-2xl font-black">{activeProject.title}</h2>
              </div>
              <button type="button" onClick={() => setActiveProject(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={22} /></button>
            </div>
            <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_280px] md:p-7">
              <div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {activeProject.imageUrls.map((url, index) => (
                    <img key={url} src={url} alt={`${activeProject.title} ${index + 1}`} className="h-64 w-full object-cover sm:last:col-span-2" />
                  ))}
                </div>
                <p className="mt-6 whitespace-pre-line text-sm leading-7 text-slate-700">{activeProject.description}</p>
              </div>
              <aside className="h-fit rounded-2xl bg-slate-950 p-5 text-white">
                <div className="flex items-center gap-3">
                  {activeProject.authorPhotoUrl ? (
                    <img src={activeProject.authorPhotoUrl} alt={activeProject.authorName} className="h-16 w-16 rounded-full object-cover" />
                  ) : (
                    <div className="grid h-16 w-16 place-items-center rounded-full bg-cyan-600 text-xl font-black">{activeProject.authorName.slice(0, 1)}</div>
                  )}
                  <div>
                    <p className="font-black">{activeProject.authorName}</p>
                    <p className="text-xs text-slate-300">Auteur du projet</p>
                  </div>
                </div>
                <div className="mt-5 space-y-3 text-sm">
                  <a href={`mailto:${activeProject.authorEmail}`} className="flex items-center gap-2 text-cyan-200"><Mail size={16} /> <span className="break-all">{activeProject.authorEmail}</span></a>
                  <a href={`tel:${activeProject.authorPhone}`} className="flex items-center gap-2 text-cyan-200"><Phone size={16} /> {activeProject.authorPhone}</a>
                </div>
                {(sessionUser?.id === activeProject.authorUserId || sessionUser?.app_metadata.role === 'superadmin' || sessionUser?.app_metadata.role === 'super_admin') && (
                  <button type="button" onClick={() => void deleteProject(activeProject)} disabled={saving} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-rose-400/40 px-3 py-2.5 text-sm font-bold text-rose-200 hover:bg-rose-500/10">
                    <Trash2 size={16} /> Supprimer
                  </button>
                )}
              </aside>
            </div>
          </article>
        </div>
      )}
    </main>
  );
}
