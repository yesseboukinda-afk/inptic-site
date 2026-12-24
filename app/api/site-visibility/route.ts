import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/postgres-auth';
import { getPostgresPool } from '@/lib/postgres';
import { isSuperAdminRole } from '@/lib/roles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function normalizePath(value: unknown) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed.startsWith('/') || trimmed.includes('://')) return '';
  return trimmed === '/' ? '/' : `/${trimmed.slice(1).replace(/\/+/g, '/').replace(/\/+$/, '')}`;
}

async function ensureHiddenPagesTable() {
  const pool = getPostgresPool();
  try {
    await pool.query('SELECT 1 FROM public.hidden_pages LIMIT 1');
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
    if (code !== '42P01') throw error;

    await pool.query(
      `CREATE TABLE IF NOT EXISTS public.hidden_pages (
         path TEXT PRIMARY KEY,
         hidden_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
         updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
       )`,
    );
    await pool.query(
      `CREATE INDEX IF NOT EXISTS idx_hidden_pages_hidden_at
       ON public.hidden_pages(hidden_at DESC)`,
    );
  }
}

export async function GET() {
  try {
    await ensureHiddenPagesTable();
    const { rows } = await getPostgresPool().query(
      'SELECT path FROM public.hidden_pages ORDER BY hidden_at DESC',
    );
    return NextResponse.json(
      { hiddenPaths: rows.map((row) => String(row.path)) },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[Site visibility GET] PostgreSQL error:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
    return NextResponse.json(
      { error: 'Impossible de charger la visibilité des pages.', hiddenPaths: [] },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: 'Session requise.' }, { status: 401 });
  }
  if (!isSuperAdminRole(user.role)) {
    return NextResponse.json({ error: 'Accès réservé au superadmin.' }, { status: 403 });
  }

  let body: { path?: unknown; hidden?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }

  const path = normalizePath(body.path);
  if (!path || typeof body.hidden !== 'boolean') {
    return NextResponse.json({ error: 'Chemin ou état de visibilité invalide.' }, { status: 400 });
  }

  try {
    await ensureHiddenPagesTable();
    if (body.hidden) {
      await getPostgresPool().query(
        `INSERT INTO public.hidden_pages(path, hidden_at, updated_at)
         VALUES ($1, NOW(), NOW())
         ON CONFLICT(path) DO UPDATE
         SET hidden_at = NOW(), updated_at = NOW()`,
        [path],
      );
    } else {
      await getPostgresPool().query('DELETE FROM public.hidden_pages WHERE path = $1', [path]);
    }

    const { rows } = await getPostgresPool().query(
      'SELECT path FROM public.hidden_pages ORDER BY hidden_at DESC',
    );
    return NextResponse.json(
      { hiddenPaths: rows.map((row) => String(row.path)) },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[Site visibility PATCH] PostgreSQL error:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
    return NextResponse.json({ error: 'Impossible de modifier la visibilité de cette page.' }, { status: 503 });
  }
}
