'use client';

import { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, Loader2, PlayCircle, Plus, Trash2, Upload, Video } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { canAccessStaffService } from '@/lib/roles';
import { useTranslation } from 'react-i18next';
import TranslatedText from '@/components/TranslatedText';

type TrainingResource = {
  id: string;
  title: string;
  kind: 'pdf' | 'video';
  url: string;
  path: string | null;
  status: 'published' | 'draft';
};

function getVideoEmbedUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = url.pathname.slice(1).split('/')[0];
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (host.endsWith('youtube.com')) {
      const id = url.searchParams.get('v') || url.pathname.split('/').filter(Boolean).at(-1);
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (host.endsWith('vimeo.com')) {
      const id = url.pathname.split('/').filter(Boolean).at(-1);
      return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

function getDownloadUrl(resource: TrainingResource) {
  try {
    const url = new URL(resource.url);
    const fileName = resource.title.toLowerCase().endsWith('.pdf') ? resource.title : `${resource.title}.pdf`;
    url.searchParams.set('download', fileName);
    return url.toString();
  } catch {
    return resource.url;
  }
}

export default function TrainingCatalog() {
  const { t } = useTranslation();
  const [resources, setResources] = useState<TrainingResource[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [showManager, setShowManager] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'pdf' | 'video'>('pdf');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeVideoUrl, setActiveVideoUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [updatingResourceId, setUpdatingResourceId] = useState<string | null>(null);
  const [updatingAction, setUpdatingAction] = useState<'delete' | 'toggle' | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    authClient.auth.getSession().then(({ data }) => {
      const session = data.session;
      const role = session?.user?.app_metadata?.role ?? null;
      const assignedService = session?.user?.user_metadata?.service ?? session?.user?.user_metadata?.department;
      setToken(session?.access_token || null);
      setCanManage(Boolean(session && canAccessStaffService(role, 'formations', assignedService)));
    });
    const { data: { subscription } } = authClient.auth.onAuthStateChange((_event, session) => {
      const role = session?.user?.app_metadata?.role ?? null;
      const assignedService = session?.user?.user_metadata?.service ?? session?.user?.user_metadata?.department;
      setToken(session?.access_token || null);
      setCanManage(Boolean(session && canAccessStaffService(role, 'formations', assignedService)));
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    const headers = canManage && token ? { Authorization: `Bearer ${token}` } : undefined;
    fetch(`/api/formations/catalogue${canManage ? '?manage=1' : ''}`, { headers, cache: 'no-store' })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(t('training.loadFailed', 'Chargement impossible.'))))
      .then((payload) => {
        if (active) setResources(Array.isArray(payload.data) ? payload.data : []);
      })
      .catch(() => {
        if (active) setMessage(t('training.catalogUnavailable', 'Le catalogue est momentanément indisponible.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [canManage, token]);

  async function refreshResources() {
    const response = await fetch(`/api/formations/catalogue${canManage ? '?manage=1' : ''}`, {
      headers: canManage && token ? { Authorization: `Bearer ${token}` } : undefined,
      cache: 'no-store',
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || t('training.refreshFailed', 'Actualisation impossible.'));
    setResources(Array.isArray(payload.data) ? payload.data : []);
  }

  async function publishResource(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      if (!file) throw new Error(t('training.selectFile', 'Sélectionnez le fichier à publier.'));
      const uploadData = new FormData();
      uploadData.append('kind', kind);
      uploadData.append('files', file);
      const uploadResponse = await fetch('/api/formations/catalogue/upload', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: uploadData,
      });
      const uploadPayload = await uploadResponse.json();
      if (!uploadResponse.ok) throw new Error(uploadPayload.error || t('training.uploadFailed', 'Téléversement impossible.'));
      const path = uploadPayload.data[0].path;

      const response = await fetch('/api/formations/catalogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ title, kind, path }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || t('training.publishFailed', 'Publication impossible.'));
      setTitle('');
      setFile(null);
      setMessage(t('training.published', 'Ressource publiée.'));
      await refreshResources();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t('training.publishFailed', 'Publication impossible.'));
    } finally {
      setSaving(false);
    }
  }

  async function updateResource(resource: TrainingResource, action: 'delete' | 'toggle') {
    if (!token || saving || updatingResourceId) return;
    setUpdatingResourceId(resource.id);
    setUpdatingAction(action);
    setMessage('');
    try {
      const response = action === 'delete'
        ? await fetch(`/api/formations/catalogue?id=${encodeURIComponent(resource.id)}`, {
            method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
          })
        : await fetch('/api/formations/catalogue', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ id: resource.id, status: resource.status === 'published' ? 'draft' : 'published' }),
          });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || t('training.updateFailed', 'Modification impossible.'));
      await refreshResources();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t('training.updateFailed', 'Modification impossible.'));
    } finally {
      setUpdatingResourceId(null);
      setUpdatingAction(null);
    }
  }

  const publishedResources = resources.filter((resource) => resource.status === 'published');
  const pdfResources = publishedResources.filter((resource) => resource.kind === 'pdf');
  const videoResources = publishedResources.filter((resource) => resource.kind === 'video');
  const featuredPdf = pdfResources[0] || null;
  const featuredVideo = videoResources[0] || null;

  return (
    <section className="border-y border-slate-200 bg-white">
      <div className="mx-auto max-w-screen-2xl px-4 py-12 md:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase text-teal-700">INPTIC · {t('training.resources', 'Ressources')}</p>
            <h2 className="mt-1 text-2xl font-black text-slate-900">{t('training.title', 'Catalogue et formations vidéo')}</h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">{t('training.intro', 'Consultez le catalogue officiel et les vidéos publiées par l’INPTIC.')}</p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowManager((visible) => !visible)}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload size={16} aria-hidden="true" />
              {showManager ? t('training.closeManagement', 'Fermer la gestion') : t('training.manageCatalog', 'Gérer le catalogue')}
            </button>
          )}
        </header>

        {canManage && showManager && (
          <div className="mt-8 border-y border-slate-200 py-6">
            <h3 className="text-lg font-bold text-slate-900">{t('training.publishResource', 'Publier une ressource')}</h3>
            <p className="mt-1 text-sm text-slate-600">{t('training.singlePublicationInfo', 'Le catalogue public présente une seule vidéo et un seul PDF à la fois. Une nouvelle publication remplace la précédente.')}</p>
            <form onSubmit={publishResource} className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">
                {t('training.titleLabel', 'Titre')}
                <input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={160} className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 px-3" />
              </label>
              <label className="text-sm font-medium text-slate-700">
                {t('training.typeLabel', 'Type')}
                <select value={kind} onChange={(event) => { setKind(event.target.value as 'pdf' | 'video'); setFile(null); }} className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3">
                  <option value="pdf">{t('training.pdfCatalog', 'Catalogue PDF')}</option>
                  <option value="video">{t('training.videoCatalog', 'Catalogue vidéo complet')}</option>
                </select>
              </label>
              <label className="text-sm font-medium text-slate-700">
                {kind === 'pdf' ? t('training.pdfFile', 'Fichier PDF') : t('training.videoFile', 'Fichier vidéo (MP4/WebM)')}
                <input
                  type="file"
                  required
                  accept={kind === 'pdf' ? 'application/pdf,.pdf' : 'video/mp4,video/webm,.mp4,.webm'}
                  onChange={(event) => setFile(event.target.files?.[0] || null)}
                  className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <span className="mt-1 block text-xs font-normal text-slate-500">
                  {kind === 'pdf'
                    ? t('training.pdfFileHelp', 'Sélectionnez le fichier PDF à téléverser (60 Mo maximum).')
                    : t('training.videoFileHelp', 'Sélectionnez le fichier vidéo à téléverser (15 Mo maximum).')}
                </span>
              </label>
              <button type="submit" disabled={saving || Boolean(updatingResourceId)} aria-busy={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 md:col-span-2 md:justify-self-start">
                {saving ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                {saving ? t('training.saving', 'Téléversement et publication…') : t('training.publishOnline', 'Publier en ligne')}
              </button>
            </form>

            <div className="mt-7 divide-y divide-slate-200 border-y border-slate-200">
              {loading && resources.length === 0 ? (
                <p role="status" className="flex items-center gap-2 py-5 text-sm text-slate-500">
                  <Loader2 size={16} className="animate-spin text-teal-700" aria-hidden="true" />
                  {t('training.loadingResources', 'Chargement des ressources…')}
                </p>
              ) : resources.map((resource) => {
                const updating = updatingResourceId === resource.id;
                return (
                <div key={resource.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {resource.kind === 'pdf' ? <FileText size={18} className="shrink-0 text-teal-700" /> : <Video size={18} className="shrink-0 text-teal-700" />}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{resource.title}</p>
                      <p className="text-xs text-slate-500">{resource.kind === 'pdf' ? 'PDF' : t('training.video', 'Vidéo')} · {resource.status === 'published' ? t('training.online', 'En ligne') : t('training.draft', 'Brouillon')}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button type="button" disabled={saving || Boolean(updatingResourceId)} onClick={() => void updateResource(resource, 'toggle')} aria-busy={updating && updatingAction === 'toggle'} className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-teal-800 hover:underline disabled:cursor-wait disabled:opacity-60">
                      {updating && updatingAction === 'toggle' && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
                      {updating && updatingAction === 'toggle' ? t('training.updating', 'Mise à jour…') : resource.status === 'published' ? t('training.unpublish', 'Dépublier') : t('training.publish', 'Publier')}
                    </button>
                    <button type="button" disabled={saving || Boolean(updatingResourceId)} onClick={() => void updateResource(resource, 'delete')} aria-label={updating && updatingAction === 'delete' ? t('training.deletingResource', 'Suppression de {{title}}', { title: resource.title }) : t('training.deleteResource', 'Supprimer {{title}}', { title: resource.title })} aria-busy={updating && updatingAction === 'delete'} className="rounded p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-wait disabled:opacity-60">
                      {updating && updatingAction === 'delete' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        )}

        {message && <p role="status" className="mt-4 text-sm text-slate-600">{message}</p>}
        <section className="mt-10" aria-labelledby="training-video-title">
          <div className="prime-video-shell mx-auto max-w-5xl overflow-hidden">
            <header className="flex flex-col gap-3 px-5 py-5 text-white sm:px-7 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300">INPTIC · {t('training.presentation', 'Présentation générale')}</p>
                <h3 id="training-video-title" className="mt-2 text-2xl font-black md:text-3xl">{t('training.discover', 'Découvrez nos formations')}</h3>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">{t('training.discoverIntro', 'Explorez les spécialités, les débouchés et les parcours proposés par l’Institut dans une présentation complète.')}</p>
              </div>
              <div className="flex items-center gap-2 self-start rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-2 text-xs font-bold text-cyan-100 md:self-auto">
                <Video size={15} className="text-cyan-300" aria-hidden="true" />
                {t('training.officialCatalog', 'Catalogue officiel')}
              </div>
            </header>
          <div className="grid items-stretch gap-0 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div className="prime-video-screen relative aspect-video overflow-hidden">
              {loading ? (
                <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-slate-300"><Loader2 size={18} className="animate-spin" aria-hidden="true" />{t('training.loadingVideo', 'Chargement de la vidéo…')}</div>
              ) : featuredVideo ? (() => {
                const embedUrl = getVideoEmbedUrl(featuredVideo.url);
                const isVideoFile = /\.(mp4|webm)(\?|$)/i.test(featuredVideo.url);
                if (isVideoFile) {
                  return <video controls preload="none" playsInline className="absolute inset-0 h-full w-full bg-slate-950 object-contain" src={featuredVideo.url} />;
                }
                if (embedUrl) {
                  if (activeVideoUrl === featuredVideo.url) {
                    return <iframe title={featuredVideo.title} src={embedUrl} loading="lazy" className="absolute inset-0 h-full w-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />;
                  }
                  return (
                    <button
                      type="button"
                      onClick={() => setActiveVideoUrl(featuredVideo.url)}
                      aria-label={`Lire la vidéo : ${featuredVideo.title}`}
                      className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.16),_transparent_32%),linear-gradient(135deg,#0f172a,#172033_55%,#0c4a4e)] p-6 text-center text-white transition hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-cyan-300"
                    >
                      <span className="grid h-20 w-20 place-items-center rounded-full border border-cyan-300/40 bg-cyan-400/10 shadow-[0_0_35px_rgba(34,211,238,0.18)]">
                        <PlayCircle size={44} className="text-cyan-200" aria-hidden="true" />
                      </span>
                      <span className="text-base font-black">{t('training.watchCatalog', 'Voir le catalogue des formations')}</span>
                      <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-xs text-slate-300">{t('training.watchPresentation', 'Lire la présentation')}</span>
                    </button>
                  );
                }
                return (
                  <a href={featuredVideo.url} target="_blank" rel="noopener noreferrer" className="absolute inset-0 flex items-center justify-center gap-3 p-5 text-white transition hover:bg-slate-900">
                    <PlayCircle size={36} aria-hidden="true" />
                    <span className="font-semibold">{t('training.openPresentation', 'Ouvrir la présentation vidéo')}</span>
                    <ExternalLink size={16} aria-hidden="true" />
                  </a>
                );
              })() : (
                <div className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-slate-300">
                  {t('training.videoPending', 'La vidéo de présentation de toutes les formations sera affichée ici après sa publication.')}
                </div>
              )}
            </div>
            <aside className="flex flex-col justify-center gap-4 border-t border-white/10 bg-slate-900 p-5 text-white lg:border-l lg:border-t-0 lg:p-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300">{t('training.completeSupport', 'Support complet')}</p>
                <p className="mt-2 text-sm leading-6 text-slate-300">{t('training.downloadDetails', 'Téléchargez les informations détaillées des formations publiées.')}</p>
              </div>
              {featuredPdf ? (
                <a
                  href={getDownloadUrl(featuredPdf)}
                  download={featuredPdf.title.toLowerCase().endsWith('.pdf') ? featuredPdf.title : `${featuredPdf.title}.pdf`}
                  className="catalogue-download-button inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-black text-slate-950 shadow-lg transition hover:bg-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                >
                  <Download size={17} aria-hidden="true" />
                  {t('training.downloadPdf', 'Télécharger le PDF')}
                </a>
              ) : (
                <button type="button" disabled className="inline-flex min-h-12 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-3 text-sm font-bold text-slate-500">
                  <Download size={17} aria-hidden="true" />
                  {t('training.pdfPending', 'Catalogue PDF à venir')}
                </button>
              )}
              <p className="text-xs leading-5 text-slate-400">
                {featuredPdf ? <TranslatedText text={featuredPdf.title} /> : t('training.downloadPending', 'Le téléchargement sera activé dès la publication du PDF.')}
              </p>
            </aside>
          </div>
            {featuredVideo && (
              <footer className="prime-video-controls border-t border-white/10 px-5 py-3 text-white sm:px-7">
                <div className="mb-2 h-1 w-full overflow-hidden rounded-full bg-white/15">
                  <div className="h-full w-[18%] rounded-full bg-cyan-400" />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <PlayCircle size={20} className="text-cyan-300" aria-hidden="true" />
                    <span className="max-w-[22rem] truncate text-sm font-semibold text-slate-100">
                      <TranslatedText text={featuredVideo.title} />
                    </span>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-slate-400">INPTIC</span>
                </div>
              </footer>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}