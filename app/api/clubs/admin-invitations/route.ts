import { NextRequest, NextResponse } from 'next/server';
import { findClub, findClubSubclub } from '@/lib/clubs';
import { getPostgresPool } from '@/lib/postgres';
import { getAuthenticatedUser, hashOpaqueToken } from '@/lib/postgres-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function validToken(token: string) {
  return /^[a-f0-9]{64}$/i.test(token);
}

function unavailable(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : '';
  const message = code === '42P01' || code === '42703'
    ? 'La gestion des invitations de clubs n’est pas installée. Exécutez la version actuelle de scripts/20_create_clubs.sql.'
    : 'Impossible de vérifier l’invitation au club.';
  console.error('[Club invitation API] PostgreSQL error:', code || 'UNKNOWN_ERROR', error instanceof Error ? error.message : '');
  return NextResponse.json({ error: message }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token') || '';
  if (!validToken(token)) return NextResponse.json({ error: 'Lien d’invitation invalide.' }, { status: 400 });

  try {
    const { rows } = await getPostgresPool().query(
      `SELECT invited_email AS email, club_slug AS "clubSlug",
              subclub_slug AS "subclubSlug", expires_at AS "expiresAt"
       FROM public.club_admin_invitations
       WHERE token_hash = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > NOW()
       LIMIT 1`,
      [hashOpaqueToken(token)],
    );
    const invitation = rows[0];
    const club = invitation ? findClub(invitation.clubSlug) : undefined;
    const subclub = invitation?.subclubSlug
      ? findClubSubclub(invitation.clubSlug, invitation.subclubSlug)
      : undefined;
    if (!invitation || !club || (invitation.subclubSlug && !subclub)) {
      return NextResponse.json({ error: 'Cette invitation est invalide ou a expiré.' }, { status: 404 });
    }
    return NextResponse.json({
      invitation: {
        email: invitation.email,
        clubSlug: club.slug,
        clubName: club.name,
        subclubSlug: subclub?.slug ?? null,
        subclubName: subclub?.name ?? null,
        expiresAt: invitation.expiresAt,
      },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return unavailable(error);
  }
}

export async function POST(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Connectez-vous avec l’adresse invitée pour accepter.' }, { status: 401 });

  let body: { token?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }
  const token = typeof body.token === 'string' ? body.token : '';
  if (!validToken(token)) return NextResponse.json({ error: 'Lien d’invitation invalide.' }, { status: 400 });

  const pool = getPostgresPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT id, invited_email, club_slug, subclub_slug, invited_by
       FROM public.club_admin_invitations
       WHERE token_hash = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > NOW()
       FOR UPDATE`,
      [hashOpaqueToken(token)],
    );
    const invitation = rows[0];
    if (!invitation) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Cette invitation est invalide ou a expiré.' }, { status: 404 });
    }
    if (user.email.toLowerCase() !== invitation.invited_email.toLowerCase()) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Connectez-vous avec l’adresse e-mail qui a reçu cette invitation.' }, { status: 403 });
    }
    const existing = await client.query(
      'SELECT club_slug, subclub_slug FROM public.club_admins WHERE user_id = $1 FOR UPDATE',
      [user.id],
    );
    if (existing.rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: existing.rows[0].club_slug === invitation.club_slug &&
          existing.rows[0].subclub_slug === invitation.subclub_slug
          ? 'Vous êtes déjà administrateur de cette affectation.'
          : existing.rows[0].club_slug === invitation.club_slug
            ? 'Vous êtes déjà administrateur d’une autre partie de ce club. Demandez au superadmin de modifier votre attribution.'
            : 'Vous êtes déjà administrateur d’un autre club. Demandez au superadmin de modifier votre attribution.' },
        { status: 409 },
      );
    }

    await client.query(
      `INSERT INTO public.club_admins (user_id, club_slug, subclub_slug, assigned_by)
       VALUES ($1, $2, $3, $4)`,
      [user.id, invitation.club_slug, invitation.subclub_slug, invitation.invited_by],
    );
    await client.query(
      'UPDATE public.club_admin_invitations SET accepted_at = NOW() WHERE id = $1',
      [invitation.id],
    );
    await client.query('COMMIT');
    return NextResponse.json({ success: true, clubSlug: invitation.club_slug }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    const code = error && typeof error === 'object' && 'code' in error ? error.code : '';
    if (code === '23505') {
      return NextResponse.json({ error: 'Une invitation est déjà en cours pour cette adresse.' }, { status: 409 });
    }
    return unavailable(error);
  } finally {
    client.release();
  }
}
