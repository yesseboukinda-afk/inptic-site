import 'server-only';
import type { AuthUser } from '@/lib/postgres-auth';
import { getPostgresPool } from '@/lib/postgres';
import { findClub } from '@/lib/clubs';
import { isStandardAdminRole, isSuperAdminRole, normalizeStaffService } from '@/lib/roles';

export async function getClubManagerScope(user: AuthUser | null): Promise<string | 'all' | null> {
  if (!user) return null;
  if (isSuperAdminRole(user.role)) return 'all';

  const { rows } = await getPostgresPool().query<{ clubSlug: string }>(
    'SELECT club_slug AS "clubSlug" FROM public.club_admins WHERE user_id = $1 LIMIT 1',
    [user.id],
  );
  if (rows[0] && findClub(rows[0].clubSlug)) return rows[0].clubSlug;

  const service = normalizeStaffService(user.user_metadata.service ?? user.user_metadata.department);
  const clubSlug = user.user_metadata.clubSlug;
  if (isStandardAdminRole(user.role) && service === 'clubs' && typeof clubSlug === 'string' && findClub(clubSlug)) return clubSlug;
  return null;
}
