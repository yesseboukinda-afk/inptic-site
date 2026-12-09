import { getPostgresPool } from '@/lib/postgres';
import { getLibraryFileCatalog, shouldUseLibraryFileCatalog } from '@/lib/library-file-catalog.mjs';
import { PUBLIC_CACHE_20_MINUTES } from '@/lib/public-cache';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (shouldUseLibraryFileCatalog()) {
      const books = await getLibraryFileCatalog();
      return NextResponse.json({ total: books.length }, { headers: { 'Cache-Control': PUBLIC_CACHE_20_MINUTES } });
    }
    const { rows } = await getPostgresPool().query<{ total: number }>(
      'SELECT COUNT(*)::int AS total FROM public.library_books WHERE is_public = TRUE',
    );
    return NextResponse.json({ total: Number(rows[0]?.total) || 0 }, { headers: { 'Cache-Control': PUBLIC_CACHE_20_MINUTES } });
  } catch (error) {
    console.error('[Library mobile API] Stats query failed:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
    return NextResponse.json({ error: 'Impossible de récupérer les statistiques.' }, { status: 503 });
  }
}
