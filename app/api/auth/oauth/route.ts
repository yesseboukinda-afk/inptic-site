import { withSiteAudit } from '@/lib/site-audit';
import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthSiteUrl } from '@/lib/postgres-auth';

export const runtime = 'nodejs';

async function siteAuditedGET(request: NextRequest) {
  const provider = request.nextUrl.searchParams.get('provider');
  if (provider !== 'google') {
    return NextResponse.json({ error: 'Fournisseur OAuth non pris en charge.' }, { status: 400 });
  }
  const requestedAudience = request.nextUrl.searchParams.get('audience');
  if (requestedAudience && requestedAudience !== 'candidate' && requestedAudience !== 'alumni') {
    return NextResponse.json({ error: 'Type de compte OAuth non pris en charge.' }, { status: 400 });
  }
  const audience = requestedAudience || 'candidate';
  const requestedRedirectTo = request.nextUrl.searchParams.get('redirectTo');
  if (requestedRedirectTo && requestedRedirectTo !== '/concours') {
    return NextResponse.json({ error: 'Destination OAuth non prise en charge.' }, { status: 400 });
  }
  if (audience === 'alumni' && requestedRedirectTo) {
    return NextResponse.json({ error: 'Destination OAuth non prise en charge pour ce compte.' }, { status: 400 });
  }
  const redirectTo = requestedRedirectTo || (audience === 'alumni' ? '/alumni' : '/candidat');

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return NextResponse.json({ error: 'La connexion Google n’est pas configurée sur le serveur.' }, { status: 503 });
  }

  const state = randomBytes(32).toString('hex');
  const redirectUri = new URL('/api/auth/oauth/callback', getAuthSiteUrl(request));
  const authorizationUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authorizationUrl.searchParams.set('client_id', clientId);
  authorizationUrl.searchParams.set('redirect_uri', redirectUri.toString());
  authorizationUrl.searchParams.set('response_type', 'code');
  authorizationUrl.searchParams.set('state', state);
  authorizationUrl.searchParams.set('scope', 'openid email profile');

  const response = NextResponse.redirect(authorizationUrl);
  response.cookies.set('inptic_oauth_state', `${provider}:${state}:${audience}:${redirectTo}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth/oauth/callback',
    maxAge: 600,
  });
  return response;
}

export const GET = withSiteAudit("Démarrage de connexion Google", siteAuditedGET);
