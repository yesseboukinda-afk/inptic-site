import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getPostgresPool } from '@/lib/postgres';
import { getAuthSiteUrl, getAuthenticatedUser, hashOpaqueToken } from '@/lib/postgres-auth';
import { findClub, findClubSubclub } from '@/lib/clubs';
import { isSuperAdminRole } from '@/lib/roles';
import { sendSmtpEmail } from '@/lib/smtp-email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requireSuperAdmin(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return { user: null, response: NextResponse.json({ error: 'Session requise.' }, { status: 401 }) };
  }
  if (!isSuperAdminRole(user.role)) {
    return { user: null, response: NextResponse.json({ error: 'Action réservée au superadmin.' }, { status: 403 }) };
  }
  return { user, response: null };
}

function unavailable(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : '';
  const message = code === '42P01' || code === '42703'
    ? 'La gestion des administrateurs de clubs n’est pas installée. Exécutez la version actuelle de scripts/20_create_clubs.sql.'
    : code === '42501'
      ? 'Le compte PostgreSQL du site n’a pas les droits requis. Exécutez la version actuelle de scripts/20_create_clubs.sql.'
      : 'Impossible d’accéder à la gestion des administrateurs de clubs.';
  console.error('[Club admins API] PostgreSQL error:', code || 'UNKNOWN_ERROR', error instanceof Error ? error.message : '');
  return NextResponse.json({ error: message }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request: NextRequest) {
  const auth = await requireSuperAdmin(request);
  if (auth.response) return auth.response;

  try {
    const [admins, invitations] = await Promise.all([
      getPostgresPool().query(
        `SELECT admins.user_id AS id, users.email, admins.club_slug AS "clubSlug",
                admins.subclub_slug AS "subclubSlug",
                COALESCE(
                  NULLIF(BTRIM(users.user_metadata->>'full_name'), ''),
                  NULLIF(BTRIM(users.user_metadata->>'name'), ''),
                  SPLIT_PART(users.email, '@', 1)
                ) AS name
         FROM public.club_admins AS admins
         JOIN public.app_users AS users ON users.id = admins.user_id
         ORDER BY lower(users.email)`,
      ),
      getPostgresPool().query(
        `SELECT id, invited_email AS email, club_slug AS "clubSlug",
                subclub_slug AS "subclubSlug", expires_at AS "expiresAt"
         FROM public.club_admin_invitations
         WHERE accepted_at IS NULL AND revoked_at IS NULL AND expires_at > NOW()
         ORDER BY created_at DESC`,
      ),
    ]);
    return NextResponse.json(
      { admins: admins.rows, invitations: invitations.rows },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return unavailable(error);
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireSuperAdmin(request);
  if (auth.response || !auth.user) return auth.response;

  let body: { email?: unknown; clubSlug?: unknown; subclubSlug?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const club = findClub(body.clubSlug);
  const subclubSlug = typeof body.subclubSlug === 'string' && body.subclubSlug ? body.subclubSlug : null;
  const subclub = subclubSlug ? findClubSubclub(body.clubSlug, subclubSlug) : undefined;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !club ||
      (body.subclubSlug !== undefined && body.subclubSlug !== null && !subclub)) {
    return NextResponse.json({ error: 'Adresse e-mail, club ou sous-club invalide.' }, { status: 400 });
  }

  const token = randomBytes(32).toString('hex');
  const pool = getPostgresPool();
  const client = await pool.connect();
  let invitationId = '';
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      `SELECT admins.club_slug AS "clubSlug", admins.subclub_slug AS "subclubSlug"
       FROM public.club_admins AS admins
       JOIN public.app_users AS users ON users.id = admins.user_id
       WHERE lower(users.email) = $1
       FOR UPDATE OF admins`,
      [email],
    );
    if (existing.rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json(
        { error: existing.rows[0].clubSlug === club.slug && existing.rows[0].subclubSlug === subclubSlug
          ? 'Cette personne est déjà administratrice de cette affectation.'
          : existing.rows[0].clubSlug === club.slug
            ? 'Cette personne est déjà administratrice d’une autre partie de ce club. Réaffectez-la depuis la liste des administrateurs.'
            : 'Cette personne est déjà administratrice d’un autre club. Réaffectez-la depuis la liste des administrateurs.' },
        { status: 409 },
      );
    }

    await client.query(
      `UPDATE public.club_admin_invitations
       SET revoked_at = NOW()
       WHERE lower(invited_email) = $1 AND club_slug = $2
         AND accepted_at IS NULL AND revoked_at IS NULL`,
      [email, club.slug],
    );
    const inserted = await client.query(
      `INSERT INTO public.club_admin_invitations
         (invited_email, club_slug, subclub_slug, token_hash, invited_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '7 days')
       RETURNING id`,
      [email, club.slug, subclubSlug, hashOpaqueToken(token), auth.user.id],
    );
    invitationId = inserted.rows[0].id;
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    const code = error && typeof error === 'object' && 'code' in error ? error.code : '';
    if (code === '23505') {
      return NextResponse.json({ error: 'Une invitation valide existe déjà pour cette adresse.' }, { status: 409 });
    }
    return unavailable(error);
  } finally {
    client.release();
  }

  try {
    const inviteUrl = new URL(`/clubs/invitation?token=${encodeURIComponent(token)}`, getAuthSiteUrl(request));
    const assignmentName = `${club.name}${subclub ? ` — ${subclub.name}` : ''}`;
    const safeAssignmentName = assignmentName.replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character] || character);
    await sendSmtpEmail({
      to: email,
      subject: `Invitation à administrer ${assignmentName}`,
      text: `Vous êtes invité(e) à administrer ${assignmentName}. Acceptez l’invitation dans les 7 jours : ${inviteUrl}`,
      html: `<p>Vous êtes invité(e) à administrer <strong>${safeAssignmentName}</strong>.</p><p><a href="${inviteUrl}">Accepter l’invitation</a></p><p>Ce lien est valable 7 jours et ne peut être utilisé qu’une seule fois.</p>`,
    });
    return NextResponse.json({ success: true }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    await pool.query(
      'UPDATE public.club_admin_invitations SET revoked_at = NOW() WHERE id = $1 AND accepted_at IS NULL',
      [invitationId],
    );
    console.error('[Club admins POST] Invitation email failed:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
    return NextResponse.json(
      { error: 'L’invitation n’a pas pu être envoyée. Vérifiez la configuration e-mail du serveur.' },
      { status: 503 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireSuperAdmin(request);
  if (auth.response) return auth.response;

  let body: { userId?: unknown; clubSlug?: unknown; subclubSlug?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }
  const userId = typeof body.userId === 'string' ? body.userId : '';
  const club = findClub(body.clubSlug);
  const subclubSlug = typeof body.subclubSlug === 'string' && body.subclubSlug ? body.subclubSlug : null;
  const subclub = subclubSlug ? findClubSubclub(body.clubSlug, subclubSlug) : undefined;
  if (!UUID_PATTERN.test(userId) || !club ||
      (body.subclubSlug !== undefined && body.subclubSlug !== null && !subclub)) {
    return NextResponse.json({ error: 'Administrateur, club ou sous-club invalide.' }, { status: 400 });
  }

  const client = await getPostgresPool().connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `UPDATE public.club_admins SET club_slug = $2, subclub_slug = $3
       WHERE user_id = $1
       RETURNING user_id AS id, club_slug AS "clubSlug", subclub_slug AS "subclubSlug"`,
      [userId, club.slug, subclubSlug],
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return NextResponse.json({ error: 'Administrateur introuvable.' }, { status: 404 });
    }
    await client.query(
      `UPDATE public.app_users
       SET user_metadata = jsonb_set(
             jsonb_set(user_metadata, '{clubSlug}', to_jsonb($2::text), TRUE),
             '{subclubSlug}', COALESCE(to_jsonb($3::text), 'null'::jsonb), TRUE
           ),
           updated_at = NOW()
       WHERE id = $1
         AND role IN ('admin', 'administrateur', 'administrator')
         AND lower(COALESCE(user_metadata->>'service', user_metadata->>'department', '')) = 'clubs'`,
      [userId, club.slug, subclubSlug],
    );
    await client.query('COMMIT');
    return NextResponse.json({ admin: rows[0] }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return unavailable(error);
  } finally {
    client.release();
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireSuperAdmin(request);
  if (auth.response) return auth.response;

  let body: { userId?: unknown; invitationId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }
  if (typeof body.userId === 'string' && UUID_PATTERN.test(body.userId)) {
    const client = await getPostgresPool().connect();
    try {
      await client.query('BEGIN');
      const { rowCount } = await client.query(
        'DELETE FROM public.club_admins WHERE user_id = $1',
        [body.userId],
      );
      if (!rowCount) {
        await client.query('ROLLBACK');
        return NextResponse.json({ error: 'Administrateur introuvable.' }, { status: 404 });
      }
      await client.query(
        `UPDATE public.app_users
         SET user_metadata = user_metadata - 'clubSlug' - 'subclubSlug' - 'service' - 'department',
             updated_at = NOW()
         WHERE id = $1
           AND role IN ('admin', 'administrateur', 'administrator')
           AND lower(COALESCE(user_metadata->>'service', user_metadata->>'department', '')) = 'clubs'`,
        [body.userId],
      );
      await client.query('COMMIT');
      return NextResponse.json({ success: true });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      return unavailable(error);
    } finally {
      client.release();
    }
  }
  if (typeof body.invitationId === 'string' && UUID_PATTERN.test(body.invitationId)) {
    try {
      const { rowCount } = await getPostgresPool().query(
        `UPDATE public.club_admin_invitations SET revoked_at = NOW()
         WHERE id = $1 AND accepted_at IS NULL AND revoked_at IS NULL`,
        [body.invitationId],
      );
      if (!rowCount) return NextResponse.json({ error: 'Invitation introuvable ou déjà traitée.' }, { status: 404 });
      return NextResponse.json({ success: true });
    } catch (error) {
      return unavailable(error);
    }
  }
  return NextResponse.json({ error: 'Administrateur ou invitation invalide.' }, { status: 400 });
}
