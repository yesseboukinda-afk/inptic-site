import { withSiteAudit } from '@/lib/site-audit';
import { NextRequest, NextResponse } from 'next/server';
import { getPostgresPool } from '@/lib/postgres';
import { createAuthSession, getAuthenticatedUser, hashPassword, serializeAuthUser } from '@/lib/postgres-auth';

export const runtime = 'nodejs';

type AlumniSignupUser = {
  id: string;
  email: string;
  role: string;
  user_metadata: Record<string, unknown>;
};

function postgresErrorCode(error: unknown) {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : 'UNKNOWN';
}

async function siteAuditedPOST(request: NextRequest) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }
  if (!payload || typeof payload !== 'object') {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }

  const body = payload as {
    email?: unknown;
    password?: unknown;
    nom?: unknown;
    prenom?: unknown;
    filiere?: unknown;
    promotion?: unknown;
  };

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const nom = typeof body.nom === 'string' ? body.nom.trim() : '';
  const prenom = typeof body.prenom === 'string' ? body.prenom.trim() : '';
  const filiere = typeof body.filiere === 'string' ? body.filiere.trim() : '';
  const promotion = Number(body.promotion);
  if (await getAuthenticatedUser(request)) {
    return NextResponse.json({ error: 'Déconnectez-vous avant de créer un compte Alumni.' }, { status: 409 });
  }
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    password.length < 8 || password.length > 256 ||
    !nom || nom.length > 100 ||
    !prenom || prenom.length > 100 ||
    filiere.length > 120 ||
    !Number.isInteger(promotion) || promotion < 1900 || promotion > new Date().getFullYear() + 10
  ) {
    return NextResponse.json(
      { error: 'Vérifiez les champs requis, utilisez un mot de passe d’au moins 8 caractères et déconnectez-vous avant de créer un compte.' },
      { status: 400 },
    );
  }

  const pool = getPostgresPool();
  const passwordHash = await hashPassword(password);
  const fullName = `${prenom} ${nom}`;
  const metadata = { name: fullName, full_name: fullName, role: 'alumni' };
  const client = await pool.connect();
  let createdUser: AlumniSignupUser;

  try {
    await client.query('BEGIN');
    const userResult = await client.query<AlumniSignupUser>(
      `INSERT INTO public.app_users
         (email, password_hash, role, user_metadata, must_reset_password, email_verified_at)
       VALUES ($1, $2, 'alumni', $3::jsonb, FALSE, NOW())
       RETURNING id, email, role, user_metadata`,
      [email, passwordHash, JSON.stringify(metadata)],
    );
    const insertedUser = userResult.rows[0];
    if (!insertedUser) throw new Error('PostgreSQL n’a retourné aucun compte Alumni créé.');
    createdUser = insertedUser;
    await client.query(
      `INSERT INTO public.alumni (nom, prenom, filiere, promotion, owner_user_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [nom, prenom, filiere, promotion, createdUser.id],
    );
    await client.query('COMMIT');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('[Alumni signup] Transaction rollback failed:', rollbackError instanceof Error ? rollbackError.message : 'UNKNOWN_ERROR');
    }
    const code = postgresErrorCode(error);
    console.error('[Alumni signup] PostgreSQL error:', {
      code,
      message: error instanceof Error ? error.message : 'UNKNOWN_ERROR',
    });
    if (code === '23505') {
      return NextResponse.json({ error: 'Un compte existe déjà avec cette adresse e-mail.' }, { status: 409 });
    }
    if (code === '42P01' || code === '42703') {
      return NextResponse.json(
        { error: `Le schéma Alumni doit être mis à jour (PostgreSQL ${code}). Exécutez scripts/16_alumni_verified_ownership.sql.` },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: 'Impossible de créer le compte Alumni.' }, { status: 503 });
  } finally {
    client.release();
  }

  const user = serializeAuthUser(createdUser);
  const response = NextResponse.json({
    user,
    session: {
      access_token: 'cookie-session',
      token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
      user,
    },
    message: 'Compte Alumni créé et profil publié dans l’annuaire.',
  }, { status: 201 });
  await createAuthSession(createdUser.id, response);
  return response;
}

export const POST = withSiteAudit('Création de compte Alumni', siteAuditedPOST);
