import { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  Mail,
  Phone,
  ScanLine,
  XCircle,
} from 'lucide-react';
import { getPostgresPool } from '@/lib/postgres';
import { normalizeRHPublicWhitelist, RHPublicWhitelist } from '@/types/rh';
import { logRHCardScan } from '@/lib/rh-card-audit';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Vérification d’Agent • INPTIC Gabon',
  description: 'Portail officiel d’authentification des cartes professionnelles INPTIC.',
  robots: {
    index: false,
    follow: false,
  },
};

type AgentPageProps = {
  params: Promise<{ token: string }>;
};

type AgentPublicData = {
  status: 'valide';
  verifiedAt: string;
  institution: string;
  photoUrl?: string;
  matricule?: string;
  lastName?: string;
  firstName?: string;
  position?: string;
  direction?: string;
  service?: string;
  department?: string;
  agentStatus?: string;
  gender?: string;
  birthDate?: string;
  birthPlace?: string;
  phone?: string;
  email?: string;
};

type AgentLookupResult =
  | { status: 'inconnu'; message: string }
  | { status: 'journal_indisponible'; message: string }
  | { status: 'revoque'; message: string }
  | { status: 'valide'; data: AgentPublicData; scanReference: string };

async function getAgentData(
  token: string,
  requestHeaders: Pick<Headers, 'get'>,
): Promise<AgentLookupResult> {
  const { rows } = await getPostgresPool().query(
    'SELECT * FROM public.rh_profiles WHERE qr_token = $1 LIMIT 1',
    [token],
  );
  const profileData = rows[0];

  if (!profileData) {
    return { status: 'inconnu', message: 'Ce QR Code ne correspond à aucun profil enregistré auprès de l’INPTIC Gabon.' };
  }

  let scan: Awaited<ReturnType<typeof logRHCardScan>>;
  try {
    scan = await logRHCardScan(profileData, requestHeaders);
  } catch (error) {
    console.error('Erreur PostgreSQL lors de la journalisation du scan de carte RH:', {
      profileId: String(profileData.id),
      code: error && typeof error === 'object' && 'code' in error ? error.code : 'UNKNOWN_ERROR',
    });
    return {
      status: 'journal_indisponible',
      message: 'La vérification n’a pas été finalisée, car le scan n’a pas pu être enregistré dans le journal officiel. Veuillez réessayer.',
    };
  }

  if (profileData.qr_status !== 'actif' || profileData.is_archived) {
    return { status: 'revoque', message: 'Ce QR Code a été révoqué ou désactivé par l’administration de l’INPTIC. La carte n’est plus valide.' };
  }

  const whitelist: RHPublicWhitelist = normalizeRHPublicWhitelist(profileData.public_whitelist);
  const publicData: AgentPublicData = {
    status: 'valide',
    verifiedAt: scan.timestamp,
    institution: 'Institut National de la Poste, des Technologies de l’Information et de la Communication (INPTIC Gabon)',
  };

  if (whitelist.photo) publicData.photoUrl = profileData.photo_url || '';
  if (whitelist.matricule) publicData.matricule = profileData.matricule;
  if (whitelist.lastName) publicData.lastName = profileData.last_name;
  if (whitelist.firstName) publicData.firstName = profileData.first_name;
  if (whitelist.position) publicData.position = profileData.position;
  if (whitelist.department) {
    publicData.direction = profileData.direction || '';
    publicData.service = profileData.service || '';
    publicData.department =
      [publicData.direction, publicData.service].filter(Boolean).join(' / ') || profileData.department;
  }
  if (whitelist.status) publicData.agentStatus = profileData.status;

  if (whitelist.gender) publicData.gender = profileData.gender;
  if (whitelist.birthDate) publicData.birthDate = profileData.birth_date;
  if (whitelist.birthPlace) publicData.birthPlace = profileData.birth_place;
  if (whitelist.phone) publicData.phone = profileData.phone;
  if (whitelist.email) publicData.email = profileData.email;

  return { status: 'valide', data: publicData, scanReference: scan.id };
}

function VerificationMessage({
  title,
  message,
  type,
}: {
  title: string;
  message: string;
  type: 'error' | 'warning';
}) {
  const Icon = type === 'error' ? XCircle : AlertTriangle;
  const colors = type === 'error'
    ? 'bg-red-50 text-red-600'
    : 'bg-amber-50 text-amber-700';

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f8f6] px-5 py-10 text-slate-900">
      <section className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl shadow-slate-900/5">
        <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${colors}`}>
          <Icon size={34} aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-2xl font-bold">{title}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{message}</p>
        <Link
          href="/"
          className="mt-7 inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700"
        >
          Retour au site officiel
        </Link>
      </section>
    </main>
  );
}

export default async function AgentPublicPage({ params }: AgentPageProps) {
  const { token } = await params;
  const result = await getAgentData(token, await headers());

  if (result.status === 'inconnu') {
    return (
      <VerificationMessage
        title="Carte non reconnue"
        message={result.message}
        type="error"
      />
    );
  }

  if (result.status === 'journal_indisponible') {
    return (
      <VerificationMessage
        title="Vérification indisponible"
        message={result.message}
        type="warning"
      />
    );
  }

  if (result.status === 'revoque') {
    return (
      <VerificationMessage
        title="Carte révoquée ou invalide"
        message={result.message}
        type="warning"
      />
    );
  }

  const agent = result.data;
  const verificationDate = new Date(agent.verifiedAt);
  const verifiedAtFormatted = new Intl.DateTimeFormat('fr-GA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Libreville',
  }).format(verificationDate);
  const birthDate = agent.birthDate ? new Date(`${agent.birthDate}T00:00:00`) : null;
  const birthDateFormatted = birthDate && !Number.isNaN(birthDate.getTime())
    ? new Intl.DateTimeFormat('fr-GA', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Africa/Libreville',
      }).format(birthDate)
    : '';
  const fullName = [agent.firstName, agent.lastName].filter(Boolean).join(' ');
  const publicDetails = [
    { label: 'Matricule', value: agent.matricule },
    { label: 'Fonction', value: agent.position },
    { label: 'Direction', value: agent.direction },
    { label: 'Service', value: agent.service },
    { label: 'Affectation', value: !agent.direction && !agent.service ? agent.department : '' },
    { label: 'Statut professionnel', value: agent.agentStatus },
    { label: 'Genre', value: agent.gender === 'F' ? 'Féminin' : agent.gender === 'M' ? 'Masculin' : agent.gender },
    { label: 'Date de naissance', value: birthDateFormatted },
    { label: 'Lieu de naissance', value: agent.birthPlace },
    { label: 'E-mail', value: agent.email },
    { label: 'Téléphone', value: agent.phone },
  ].filter(({ value }) => Boolean(value));

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f8f9f7] px-5 py-10 text-slate-900">
      <article className="w-full max-w-md text-center">
        <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-emerald-100">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-900/15">
            <Check size={46} strokeWidth={3} aria-hidden="true" />
          </div>
        </div>

        <h1 className="mt-8 text-3xl font-bold tracking-tight text-slate-900">
          Confirmation réussie
        </h1>
        <p className="mx-auto mt-4 max-w-sm text-lg leading-7 text-slate-600">
          Votre QR code a été scanné avec succès.
        </p>

        <dl className="mt-9 divide-y divide-slate-100 rounded-3xl bg-white px-6 text-left shadow-lg shadow-slate-900/5">
          <div className="flex items-center gap-4 py-5">
            <ScanLine size={25} className="shrink-0 text-emerald-700" aria-hidden="true" />
            <div className="min-w-0">
              <dt className="text-sm text-slate-500">Référence :</dt>
              <dd className="mt-0.5 break-all font-semibold text-slate-900">
                #QR-{result.scanReference.slice(0, 8).toUpperCase()}
              </dd>
            </div>
          </div>
          <div className="flex items-center gap-4 py-5">
            <CalendarDays size={25} className="shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              <dt className="text-sm text-slate-500">Date :</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">{verifiedAtFormatted}</dd>
            </div>
          </div>
        </dl>

        <details className="group mt-10 text-left">
          <summary className="mx-auto flex w-fit cursor-pointer list-none items-center gap-3 py-2 text-base font-semibold text-slate-900 marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
            <span>Voir les détails</span>
            <ArrowRight
              size={22}
              className="text-emerald-700 transition-transform group-open:rotate-90"
              aria-hidden="true"
            />
          </summary>
          <section className="mt-5 rounded-3xl bg-white p-5 text-left shadow-lg shadow-slate-900/5">
            {(agent.photoUrl || fullName) && (
              <div className="mb-5 flex items-center gap-4">
                {agent.photoUrl && (
                  <img
                    src={agent.photoUrl}
                    alt={fullName ? `Photo de ${fullName}` : 'Photo du titulaire du badge'}
                    className="h-16 w-16 rounded-full object-cover"
                  />
                )}
                <div className="min-w-0">
                  {fullName && <h2 className="break-words text-lg font-bold text-slate-900">{fullName}</h2>}
                  {agent.position && <p className="mt-1 text-sm text-slate-600">{agent.position}</p>}
                </div>
              </div>
            )}

            {publicDetails.length > 0 ? (
              <dl className="divide-y divide-slate-100">
                {publicDetails.map(({ label, value }) => (
                  <div key={label} className="flex items-start justify-between gap-4 py-3">
                    <dt className="inline-flex shrink-0 items-center gap-2 text-sm text-slate-500">
                      {label === 'E-mail' && <Mail size={15} aria-hidden="true" />}
                      {label === 'Téléphone' && <Phone size={15} aria-hidden="true" />}
                      {label}
                    </dt>
                    <dd className="break-words text-right text-sm font-medium text-slate-900">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-slate-600">
                Aucune information supplémentaire n’est autorisée à l’affichage public.
              </p>
            )}

            <p className="mt-4 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
              {agent.institution}
            </p>
          </section>
        </details>

        <p className="mt-10 text-xs text-slate-500">
          Vérification officielle d’un badge professionnel INPTIC.
        </p>
        <Link href="/" className="mt-4 inline-block text-sm font-semibold text-emerald-800 underline underline-offset-4">
          Site officiel INPTIC
        </Link>
      </article>
    </main>
  );
}
