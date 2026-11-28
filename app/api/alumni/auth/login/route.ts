import { withSiteAudit } from '@/lib/site-audit';
import { NextRequest, NextResponse } from 'next/server';
import { getPostgresPool } from '@/lib/postgres';
import { createAuthSession, serializeAuthUser, verifyPassword } from '@/lib/postgres-auth';
import { isAlumniRole, normalizeRole } from '@/lib/roles';

export const runtime = 'nodejs';

type AlumniAuthRow = {
  id: string;
  email: string;
  role: string;
  user_metadata: Record<string, unknown>;
  password_hash: string | null;
  email_verified_at: Date | null;
};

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

  const body = payload as { email?: unknown; password?: unknown };
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password || password.length > 256) {
    return NextResponse.json({ error: 'Adresse e-mail et mot de passe requis.' }, { status: 400 });
  }

  const result = await getPostgresPool().query<AlumniAuthRow>(
    `SELECT id, email, role, user_metadata, password_hash, email_verified_at
     FROM public.app_users WHERE email = $1 LIMIT 1`,
    [email],
  );
  const row = result.rows[0];
  if (!row || !(await verifyPassword(password, row.password_hash))) {
    return NextResponse.json({ error: 'Adresse e-mail ou mot de passe invalide.' }, { status: 401 });
  }

  const legacyAlumniProfile = normalizeRole(row.role) === 'etudiant'
    ? await getPostgresPool().query(
      'SELECT 1 FROM public.alumni WHERE owner_user_id = $1 LIMIT 1',
      [row.id],
    )
    : null;
  if (!isAlumniRole(row.role) && !legacyAlumniProfile?.rowCount) {
    return NextResponse.json({ error: 'Ce compte n’est pas un compte Alumni. Créez votre compte depuis la page Alumni.' }, { status: 403 });
  }

  if (!row.email_verified_at) {
    await getPostgresPool().query(
      'UPDATE public.app_users SET email_verified_at = NOW(), updated_at = NOW() WHERE id = $1',
      [row.id],
    );
  }

  const user = serializeAuthUser(row);
  const response = NextResponse.json({
    user,
    session: {
      access_token: 'cookie-session',
      token_type: 'bearer',
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
      user,
    },
  });
  await createAuthSession(row.id, response);
  return response;
}

export const POST = withSiteAudit('Connexion Alumni', siteAuditedPOST);
