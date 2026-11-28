import { getPostgresPool } from '@/lib/postgres';
import { authorizeLibraryAdmin, LIBRARY_NO_STORE_HEADERS } from '@/lib/library';
import { getLibraryFileCatalog, shouldUseLibraryFileCatalog } from '@/lib/library-file-catalog.mjs';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await authorizeLibraryAdmin(request);
  if ('error' in auth) return auth.error;
  try {
    if (shouldUseLibraryFileCatalog()) {
      const books = await getLibraryFileCatalog();
      return NextResponse.json({
        stats: {
          books: books.length,
          downloads: books.reduce((total, book) => total + book.downloadCount, 0),
        },
      }, { headers: LIBRARY_NO_STORE_HEADERS });
    }
    const { rows } = await getPostgresPool().query(
      `SELECT
         (SELECT COUNT(*)::int FROM public.library_books) AS books,
         (SELECT COUNT(*)::int FROM public.app_users) AS users,
         (SELECT COALESCE(SUM(download_count), 0)::bigint FROM public.library_books) AS downloads`,
    );
    return NextResponse.json({ stats: rows[0] }, { headers: LIBRARY_NO_STORE_HEADERS });
  } catch (error) {
    console.error('[Library admin API] Statistics query failed:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
    return NextResponse.json({ error: 'Statistiques de la bibliothèque indisponibles.' }, { status: 503 });
  }
}
