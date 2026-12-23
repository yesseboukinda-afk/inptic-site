import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { withSiteAudit } from '@/lib/site-audit';
import { getAuthenticatedUser } from '@/lib/postgres-auth';
import { getPostgresPool } from '@/lib/postgres';
import { isCommunicationRole, isSuperAdminRole } from '@/lib/roles';
import { isSmtpEmailConfigured, sendSmtpEmail } from '@/lib/smtp-email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE = 15 * 1024 * 1024;
const MAX_TOTAL_SIZE = 25 * 1024 * 1024;

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function siteAuditedPOST(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Session requise.' }, { status: 401 });
  if (!isSuperAdminRole(user.role) && !isCommunicationRole(user.role)) {
    return NextResponse.json({ error: 'Accès réservé à la communication ou au superadmin.' }, { status: 403 });
  }
  if (!isSmtpEmailConfigured()) {
    return NextResponse.json({ error: 'La configuration SMTP n’est pas disponible.' }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Le formulaire envoyé est invalide.' }, { status: 400 });
  }

  const subject = String(form.get('subject') || '').trim();
  const title = String(form.get('title') || '').trim();
  const content = String(form.get('content') || '').trim();
  if (subject.length < 3 || subject.length > 200) {
    return NextResponse.json({ error: 'Le sujet doit contenir entre 3 et 200 caractères.' }, { status: 400 });
  }
  if (title.length < 2 || title.length > 200) {
    return NextResponse.json({ error: 'Le titre doit contenir entre 2 et 200 caractères.' }, { status: 400 });
  }
  if (content.length < 10 || content.length > 50000) {
    return NextResponse.json({ error: 'Le contenu doit contenir entre 10 et 50 000 caractères.' }, { status: 400 });
  }

  const files = form.getAll('attachments').filter((item): item is File => item instanceof File);
  let totalSize = 0;
  for (const file of files) {
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: `Le fichier ${file.name} dépasse 15 Mo.` }, { status: 413 });
    }
    totalSize += file.size;
  }
  if (totalSize > MAX_TOTAL_SIZE) {
    return NextResponse.json({ error: 'Les pièces jointes dépassent au total 25 Mo.' }, { status: 413 });
  }

  let subscribers;
  try {
    const { rows } = await getPostgresPool().query(
      `SELECT email, unsubscribe_token
       FROM public.subscribers
       WHERE is_active = TRUE AND is_blocked = FALSE
       ORDER BY lower(email)`,
    );
    subscribers = rows;
  } catch (error) {
    console.error('[Admin newsletter send] Subscriber query error:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
    return NextResponse.json({ error: 'Impossible de charger les abonnés actifs.' }, { status: 503 });
  }
  if (!subscribers.length) {
    return NextResponse.json({ error: 'Aucun abonné actif.' }, { status: 404 });
  }

  const siteUrl = (
    process.env.NEWSLETTER_SITE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'https://inptic-ga.org'
  ).replace(/\/+$/, '');
  const publicationId = `manual-${randomUUID()}`;
  const imageFiles = files.filter((file) => file.type.startsWith('image/'));
  const attachmentFiles = files.filter((file) => !file.type.startsWith('image/'));
  const paragraphs = content
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  let sent = 0;
  let failed = 0;
  for (const subscriber of subscribers) {
    const email = String(subscriber.email);
    const token = typeof subscriber.unsubscribe_token === 'string' ? subscriber.unsubscribe_token : '';
    if (!token) {
      failed += 1;
      continue;
    }

    const unsubscribeUrl = `${siteUrl}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
    const inlineImages = await Promise.all(imageFiles.map(async (file, index) => {
      const cid = `newsletter-image-${index}-${randomUUID()}@inptic`;
      return {
        cid,
        name: file.name,
        buffer: Buffer.from(await file.arrayBuffer()),
        type: file.type,
      };
    }));
    const documentAttachments = await Promise.all(attachmentFiles.map(async (file) => ({
      filename: file.name,
      content: Buffer.from(await file.arrayBuffer()),
      contentType: file.type || 'application/octet-stream',
    })));

    const imageHtml = inlineImages.map((image, index) =>
      `<figure style="margin:20px 0">
        <img src="cid:${image.cid}" alt="${escapeHtml(image.name || `Image ${index + 1}`)}" style="display:block;width:100%;max-width:520px;height:auto;border-radius:12px">
      </figure>`,
    ).join('');
    const attachmentHtml = documentAttachments.length
      ? `<p style="font-size:13px;color:#475569"><strong>Pièces jointes :</strong> ${documentAttachments.map((item) => escapeHtml(item.filename)).join(', ')}</p>`
      : '';
    const contentHtml = paragraphs
      .map((paragraph) => `<p style="font-size:16px;line-height:1.75;color:#334155;margin:0 0 16px">${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
      .join('');
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:680px;margin:0 auto;background:#ffffff;color:#0f172a">
        <div style="padding:28px 24px;text-align:center;border-bottom:1px solid #e2e8f0">
          <img src="${escapeHtml(`${siteUrl}/logoinptic.ico`)}" alt="INPTIC Gabon" width="180" style="display:inline-block;width:180px;max-width:100%;height:auto">
        </div>
        <div style="padding:28px 24px">
          <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:.12em;color:#1d4ed8;text-transform:uppercase">Newsletter INPTIC Gabon</p>
          <h1 style="margin:0 0 22px;font-size:30px;line-height:1.25">${escapeHtml(title)}</h1>
          ${contentHtml}
          ${imageHtml}
          ${attachmentHtml}
          <hr style="border:0;border-top:1px solid #e2e8f0;margin:28px 0">
          <p style="font-size:12px;line-height:1.6;color:#64748b">Vous recevez cette newsletter parce que vous êtes abonné aux informations de l’INPTIC.</p>
          <p style="font-size:12px"><a href="${escapeHtml(unsubscribeUrl)}" style="color:#64748b">Se désabonner</a></p>
        </div>
      </div>`;
    const text = [
      title,
      '',
      content,
      '',
      ...attachmentFiles.map((file) => `Pièce jointe : ${file.name}`),
      '',
      `Se désabonner : ${unsubscribeUrl}`,
    ].join('\n');

    try {
      await sendSmtpEmail({
        to: email,
        subject,
        html,
        text,
        attachments: [
          ...inlineImages.map((image) => ({
            filename: image.name,
            content: image.buffer,
            contentType: image.type,
            cid: image.cid,
          })),
          ...documentAttachments,
        ],
        headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      });
      sent += 1;
    } catch (error) {
      failed += 1;
      console.error('[Admin newsletter send] SMTP error:', error instanceof Error ? error.message : 'SMTP_ERROR', publicationId);
    }
  }

  return NextResponse.json(
    { success: true, sent, failed, subscribers: subscribers.length, publicationId },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export const POST = withSiteAudit('Envoi manuel d’une newsletter', siteAuditedPOST);
