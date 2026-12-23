import { withSiteAudit } from '@/lib/site-audit';
import { NextRequest, NextResponse } from 'next/server';
import { getPostgresPool } from '@/lib/postgres';
import { getAuthenticatedUser } from '@/lib/postgres-auth';
import { canAccessStaffService, isAlumniRole } from '@/lib/roles';
import { isAdmissionRegistrationOpen } from '@/lib/admissionsWorkflow';

async function authorizeStaff(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return null;
  return canAccessStaffService(user.role, 'preinscriptions', user.user_metadata.service ?? user.user_metadata.department);
}

export async function GET(request: NextRequest) {
  if (!await authorizeStaff(request)) {
    return NextResponse.json({ error: 'Accès réservé au personnel autorisé.' }, { status: 403 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: 'Base PostgreSQL indisponible.' }, { status: 503 });
  }

  const concoursSlug = request.nextUrl.searchParams.get('concours');
  try {
    const { rows } = await getPostgresPool().query(
      `SELECT * FROM public.concours_preinscriptions
       WHERE ($1::text IS NULL OR concours_slug = $1)
       ORDER BY created_at DESC`,
      [concoursSlug],
    );
    return NextResponse.json({ data: rows });
  } catch (error) {
    console.error('Erreur PostgreSQL lors du chargement des préinscriptions:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
    return NextResponse.json({ error: 'Impossible de charger les préinscriptions.' }, { status: 503 });
  }
}

async function siteAuditedPOST(request: NextRequest) {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: 'Service de préinscription indisponible.' }, { status: 503 });
  }

  const user = await getAuthenticatedUser(request);
  if (!user?.email) {
    return NextResponse.json({ error: 'Connectez-vous à votre compte candidat avant de vous préinscrire.' }, { status: 401 });
  }
  if (isAlumniRole(user.role)) {
    return NextResponse.json({ error: 'Les comptes Alumni ne peuvent pas effectuer de préinscription candidat.' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const concoursSlug = typeof body?.concoursSlug === 'string' ? body.concoursSlug.trim() : null;
  if (!concoursSlug) {
    return NextResponse.json({ error: 'Sélectionnez un concours ouvert avant de vous préinscrire.' }, { status: 400 });
  }
  const metadataName = user.user_metadata.full_name ?? user.user_metadata.name;
  const fullName = typeof body?.fullName === 'string' && body.fullName.trim()
    ? body.fullName.trim()
    : typeof metadataName === 'string' && metadataName.trim()
      ? metadataName.trim()
      : user.email.split('@')[0];
  const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
  const email = user.email.trim().toLowerCase();

  if (fullName.length > 160 || phone.length > 40 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ error: 'Les informations du compte candidat ne sont pas valides.' }, { status: 400 });
  }

  let concours;
  try {
    const { rows } = await getPostgresPool().query(
      'SELECT slug, status, calendar FROM public.concours WHERE slug = $1',
      [concoursSlug],
    );
    concours = rows[0];
  } catch (error) {
    console.error('Erreur PostgreSQL lors de la vérification du concours:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
    return NextResponse.json({ error: 'Vérification du concours impossible.' }, { status: 503 });
  }
  if (!concours || !isAdmissionRegistrationOpen(concours)) {
    return NextResponse.json({ error: 'La session sélectionnée n’est pas ouverte aux préinscriptions.' }, { status: 400 });
  }

  try {
    const { rows } = await getPostgresPool().query(
      `INSERT INTO public.concours_preinscriptions
         (user_id, concours_slug, full_name, email, phone)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE
       SET concours_slug = EXCLUDED.concours_slug,
           full_name = EXCLUDED.full_name,
           email = EXCLUDED.email,
           phone = EXCLUDED.phone
       RETURNING id, concours_slug, created_at`,
      [user.id, concoursSlug, fullName, email, phone],
    );
    const preRegistration = rows[0];
    if (!preRegistration) {
      return NextResponse.json({ error: 'Enregistrement impossible. Réessayez plus tard.' }, { status: 503 });
    }
    const year = new Date(preRegistration.created_at).getUTCFullYear();
    const compactId = String(preRegistration.id).replace(/-/g, '').toUpperCase();
    const reference = `PR-${year}-${compactId.slice(0, 8)}-${compactId.slice(-8)}`;
    return NextResponse.json({
      success: true,
      data: {
        reference,
        concoursSlug: preRegistration.concours_slug,
        createdAt: preRegistration.created_at,
      },
    }, { status: 201 });
  } catch (error) {
    console.error('Erreur PostgreSQL lors de l’enregistrement de la préinscription:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
    return NextResponse.json({ error: 'Enregistrement impossible. Réessayez plus tard.' }, { status: 503 });
  }
}

export const POST = withSiteAudit("Préinscription à un concours", siteAuditedPOST);
