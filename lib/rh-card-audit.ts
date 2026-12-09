import 'server-only';
import { getPostgresPool } from '@/lib/postgres';

type RHCardScanProfile = {
  id: string | number;
  first_name: string;
  last_name: string;
  position?: string | null;
  qr_status: string;
  is_archived: boolean;
};

export async function logRHCardScan(
  profile: RHCardScanProfile,
  requestHeaders: Pick<Headers, 'get'>,
) {
  const forwardedIp = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ipAddress = (
    requestHeaders.get('x-real-ip')?.trim() ||
    forwardedIp ||
    ''
  ).slice(0, 255);
  const cardStatus = profile.qr_status === 'actif' && !profile.is_archived ? 'valide' : 'invalide';
  const targetName = [profile.first_name, profile.last_name].filter(Boolean).join(' ');

  const { rows } = await getPostgresPool().query(
    `INSERT INTO public.rh_audit_logs
       (user_id, user_email, action, target_id, target_name, details, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, timestamp`,
    [
      'public-qr-scan',
      'Visiteur public',
      'SCAN_CARD',
      String(profile.id),
      targetName,
      `Scan du QR Code : carte ${cardStatus}. Fonction : ${profile.position?.trim() || 'non renseignée'}.`,
      ipAddress || null,
    ],
  );

  return {
    id: String(rows[0].id),
    timestamp: new Date(rows[0].timestamp).toISOString(),
  };
}
