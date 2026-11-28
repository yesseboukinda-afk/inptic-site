import { withSiteAudit } from '@/lib/site-audit';
import { NextRequest, NextResponse } from 'next/server';
import { getPostgresPool } from '@/lib/postgres';
import { createAuthSession, serializeAuthUser, verifyPassword } from '@/lib/postgres-auth';
import { isAlumniRole } from '@/lib/roles';

export const runtime = 'nodejs';

async function siteAuditedPOST(request: NextRequest) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password || password.length > 256) {
    return NextResponse.json({ error: 'Adresse e-mail et mot de passe requis.' }, { status: 400 });
  }

  const result = await getPostgresPool().query(
    `SELECT id, email, role, user_metadata, password_hash, email_verified_at, must_reset_password
     FROM public.app_users WHERE email = $1 LIMIT 1`,
    [email],
  );
  const row = result.rows[0];
  if (!row || !(await verifyPassword(password, row.password_hash))) {
    return NextResponse.json({ error: 'Adresse e-mail ou mot de passe invalide.' }, { status: 401 });
  }
  if (isAlumniRole(row.role)) {
    return NextResponse.json({ error: 'Connectez-vous depuis la page Alumni.' }, { status: 403 });
  }
  if (!row.email_verified_at) {
    await getPostgresPool().query(
      'UPDATE public.app_users SET email_verified_at = NOW(), updated_at = NOW() WHERE id = $1',
      [row.id],
    );
  }

  const response = NextResponse.json({
    user: serializeAuthUser(row),
    session: {
      access_token: 'cookie-session',
      token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
    },
  });
  await createAuthSession(row.id, response);
  return response;
}

export const POST = withSiteAudit("Connexion par identifiants", siteAuditedPOST);
