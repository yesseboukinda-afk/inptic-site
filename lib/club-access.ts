import 'server-only';
import type { AuthUser } from '@/lib/postgres-auth';
import { getPostgresPool } from '@/lib/postgres';
import { findClub, findClubSubclub } from '@/lib/clubs';
import { isStandardAdminRole, isSuperAdminRole, normalizeStaffService } from '@/lib/roles';

export type ClubManagerScope = {
  clubSlug: string;
  subclubSlug: string | null;
};

export async function getClubManagerScope(user: AuthUser | null): Promise<ClubManagerScope | 'all' | null> {
  if (!user) return null;
  if (isSuperAdminRole(user.role)) return 'all';

  const { rows } = await getPostgresPool().query<{ clubSlug: string; subclubSlug: string | null }>(
    'SELECT club_slug AS "clubSlug", subclub_slug AS "subclubSlug" FROM public.club_admins WHERE user_id = $1 LIMIT 1',
    [user.id],
  );
  if (rows[0] && findClub(rows[0].clubSlug) &&
      (!rows[0].subclubSlug || findClubSubclub(rows[0].clubSlug, rows[0].subclubSlug))) {
    return rows[0];
  }

  const service = normalizeStaffService(user.user_metadata.service ?? user.user_metadata.department);
  const clubSlug = user.user_metadata.clubSlug;
  const subclubSlug = user.user_metadata.subclubSlug;
  if (isStandardAdminRole(user.role) && service === 'clubs' && typeof clubSlug === 'string' && findClub(clubSlug)) {
    if (subclubSlug !== undefined && subclubSlug !== null &&
        (typeof subclubSlug !== 'string' || !findClubSubclub(clubSlug, subclubSlug))) return null;
    return { clubSlug, subclubSlug: typeof subclubSlug === 'string' ? subclubSlug : null };
  }
  return null;
}
