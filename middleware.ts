import { NextRequest, NextResponse } from 'next/server';
import { isSuperAdminRole } from '@/lib/roles';

const BLOCKED_PATH_PATTERNS = [
  /(?:^|\/)\.env(?:[.-]|$)/i,
  /(?:^|\/)\.git(?:[.-]|\/|$)/i,
  /(?:^|\/)\.(?:npmrc|yarnrc|ds_store|editorconfig)/i,
  /(?:^|\/)(?:scripts|migration|strapi|Sohane)\//i,
  /\.(?:sql|sh|bash|sqlite|sqlite3|db|pem|key|crt|csr|log|bak|swp|env)$/i,
];

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  for (const pattern of BLOCKED_PATH_PATTERNS) {
    if (pattern.test(pathname)) {
      return new NextResponse(null, { status: 404 });
    }
  }

  if (!pathname.startsWith('/api/') && pathname !== '/sitemap.xml' && pathname !== '/robots.txt') {
    try {
      const cookie = request.headers.get('cookie');
      const headers = cookie ? { cookie } : undefined;
      const [visibilityResponse, sessionResponse] = await Promise.all([
        fetch(new URL('/api/site-visibility', request.nextUrl.origin), {
          cache: 'no-store',
          headers,
        }),
        fetch(new URL('/api/auth/session', request.nextUrl.origin), {
          cache: 'no-store',
          headers,
        }),
      ]);

      if (visibilityResponse.ok) {
        const visibilityPayload = await visibilityResponse.json().catch(() => ({})) as { hiddenPaths?: unknown };
        const sessionPayload = await sessionResponse.ok
          ? await sessionResponse.json().catch(() => ({})) as { session?: { user?: { app_metadata?: { role?: unknown } } } | null }
          : {};
        const role = sessionPayload.session?.user?.app_metadata?.role;

        if (!isSuperAdminRole(role)) {
          const hiddenPaths = Array.isArray(visibilityPayload.hiddenPaths)
            ? visibilityPayload.hiddenPaths.filter((path): path is string => typeof path === 'string')
            : [];
          const normalizedPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
          const isHidden = hiddenPaths.some((path) =>
            path === '/' ? normalizedPath === '/' : normalizedPath === path || normalizedPath.startsWith(`${path}/`)
          );

          if (isHidden) {
            const maintenanceResponse = NextResponse.rewrite(
              new URL('/page-maintenance', request.nextUrl.origin),
            );
            maintenanceResponse.headers.set('X-Robots-Tag', 'noindex, nofollow');
            return maintenanceResponse;
          }
        }
      }
    } catch (error) {
      console.error('[middleware] Page visibility check failed:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
    }
  }

  const response = NextResponse.next();

  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('X-XSS-Protection', '1; mode=block');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=*, geolocation=()');

  const cspHeader = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https:",
    "font-src 'self' data:",
    "connect-src 'self' https:",
    "frame-src 'self' https://www.youtube-nocookie.com https://player.vimeo.com https://www.google.com https://maps.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; ');

  response.headers.set('Content-Security-Policy', cspHeader);

  if (request.nextUrl.protocol === 'https:') {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, sitemap.xml, robots.txt (metadata files)
     */
    '/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)',
  ],
};
