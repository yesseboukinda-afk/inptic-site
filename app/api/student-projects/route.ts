'use node';

import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/postgres-auth';
import { getPostgresPool } from '@/lib/postgres';
import { deleteStoredFile, getPublicStorageUrl, saveStoredFile } from '@/lib/localStorage';
import { isSuperAdminRole } from '@/lib/roles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STORAGE_BUCKET = 'student-projects';
const IMAGE_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_PROJECT_IMAGES = 6;

function imageExtension(contents: Buffer) {
  if (contents.length >= 3 && contents[0] === 0xff && contents[1] === 0xd8 && contents[2] === 0xff) return 'jpg';
  if (contents.length >= 8 && contents.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (contents.length >= 12 && contents.toString('ascii', 0, 4) === 'RIFF' && contents.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

async function ensureTable() {
  await getPostgresPool().query(`
    CREATE TABLE IF NOT EXISTS public.student_projects (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 160),
      category TEXT NOT NULL DEFAULT 'Général',
      description TEXT NOT NULL CHECK (char_length(description) BETWEEN 20 AND 5000),
      author_user_id UUID NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      author_email TEXT NOT NULL,
      author_phone TEXT NOT NULL,
      author_photo_path TEXT,
      image_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
      status TEXT NOT NULL DEFAULT 'published',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await getPostgresPool().query(`
    CREATE INDEX IF NOT EXISTS idx_student_projects_created_at
    ON public.student_projects(created_at DESC)
  `);
}

function normalizeRow(row: Record<string, unknown>) {
  const imagePaths = Array.isArray(row.image_paths) ? row.image_paths as string[] : [];
  return {
    id: String(row.id),
    authorUserId: String(row.author_user_id),
    title: String(row.title),
    category: String(row.category),
    description: String(row.description),
    authorName: String(row.author_name),
    authorEmail: String(row.author_email),
    authorPhone: String(row.author_phone),
    authorPhotoUrl: row.author_photo_path ? getPublicStorageUrl(STORAGE_BUCKET, String(row.author_photo_path)) : null,
    imagePaths,
    imageUrls: imagePaths.map((imagePath) => getPublicStorageUrl(STORAGE_BUCKET, imagePath)),
    createdAt: String(row.created_at),
  };
}

export async function GET() {
  try {
    await ensureTable();
    const { rows } = await getPostgresPool().query(
      `SELECT * FROM public.student_projects
       WHERE status = 'published'
       ORDER BY created_at DESC
       LIMIT 200`,
    );
    return NextResponse.json({ data: rows.map((row) => normalizeRow(row)) }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    console.error('[Student projects GET]', error);
    return NextResponse.json({ error: 'Impossible de charger les projets étudiants.' }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: 'Connectez-vous pour publier un projet.' }, { status: 401 });
  }
  const ownerUserId = user.id;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Formulaire de projet invalide.' }, { status: 400 });
  }

  const title = typeof form.get('title') === 'string' ? String(form.get('title')).trim() : '';
  const category = typeof form.get('category') === 'string' ? String(form.get('category')).trim() : 'Général';
  const description = typeof form.get('description') === 'string' ? String(form.get('description')).trim() : '';
  const authorName = typeof form.get('authorName') === 'string' ? String(form.get('authorName')).trim() : '';
  const authorPhone = typeof form.get('authorPhone') === 'string' ? String(form.get('authorPhone')).trim() : '';
  const authorEmail = typeof form.get('authorEmail') === 'string'
    ? String(form.get('authorEmail')).trim().toLowerCase()
    : user.email;

  if (title.length < 3 || title.length > 160) return NextResponse.json({ error: 'Le titre doit contenir entre 3 et 160 caractères.' }, { status: 400 });
  if (description.length < 20 || description.length > 5000) return NextResponse.json({ error: 'La description doit contenir entre 20 et 5000 caractères.' }, { status: 400 });
  if (!authorName || authorName.length > 120) return NextResponse.json({ error: 'Le nom de l’auteur est requis.' }, { status: 400 });
  if (!authorPhone || authorPhone.length > 40) return NextResponse.json({ error: 'Le téléphone de l’auteur est requis.' }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authorEmail)) return NextResponse.json({ error: 'Adresse e-mail invalide.' }, { status: 400 });

  const projectFiles = form.getAll('images').filter((value): value is File => value instanceof File);
  if (projectFiles.length === 0) return NextResponse.json({ error: 'Ajoutez au moins une image du projet.' }, { status: 400 });
  if (projectFiles.length > MAX_PROJECT_IMAGES) return NextResponse.json({ error: `Vous pouvez ajouter jusqu’à ${MAX_PROJECT_IMAGES} images.` }, { status: 400 });

  const savedPaths: string[] = [];
  let authorPhotoPath: string | null = null;

  async function saveImage(file: File, folder: string) {
    if (file.size === 0 || file.size > MAX_IMAGE_SIZE) throw new Error('Chaque image doit peser entre 1 octet et 5 Mo.');
    if (!IMAGE_TYPES.has(file.type)) throw new Error('Formats acceptés : JPG, PNG et WebP.');
    const contents = Buffer.from(await file.arrayBuffer());
    const extension = imageExtension(contents);
    if (!extension || IMAGE_TYPES.get(file.type) !== extension) throw new Error('Le contenu d’une image est invalide.');
    const safeName = file.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 70) || 'image';
    const relativePath = `${folder}/${randomUUID()}-${safeName}.${extension}`;
    await saveStoredFile({
      bucket: STORAGE_BUCKET,
      relativePath,
      contents,
      originalFilename: file.name.slice(0, 200),
      mimeType: file.type,
      isPublic: true,
      ownerUserId,
    });
    return relativePath;
  }

  try {
    await ensureTable();
    const authorPhoto = form.get('authorPhoto');
    if (authorPhoto instanceof File && authorPhoto.size > 0) {
      authorPhotoPath = await saveImage(authorPhoto, 'authors');
    }
    for (const image of projectFiles) {
      savedPaths.push(await saveImage(image, 'projects'));
    }
    const { rows } = await getPostgresPool().query(
      `INSERT INTO public.student_projects
         (title, category, description, author_user_id, author_name, author_email, author_phone, author_photo_path, image_paths)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
       RETURNING *`,
      [title, category.slice(0, 80), description, user.id, authorName, authorEmail, authorPhone, authorPhotoPath, JSON.stringify(savedPaths)],
    );
    return NextResponse.json({ data: normalizeRow(rows[0]) }, { status: 201 });
  } catch (error) {
    for (const savedPath of savedPaths) await deleteStoredFile(STORAGE_BUCKET, savedPath).catch(() => undefined);
    if (authorPhotoPath) await deleteStoredFile(STORAGE_BUCKET, authorPhotoPath).catch(() => undefined);
    if (error instanceof Error && /image|photo|format|octet/i.test(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('[Student projects POST]', error);
    return NextResponse.json({ error: 'Impossible de publier le projet étudiant.' }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Session requise.' }, { status: 401 });
  const ownerUserId = user.id;

  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Identifiant requis.' }, { status: 400 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Formulaire de modification invalide.' }, { status: 400 });
  }

  const title = String(form.get('title') || '').trim();
  const category = String(form.get('category') || 'Général').trim();
  const description = String(form.get('description') || '').trim();
  const authorName = String(form.get('authorName') || '').trim();
  const authorPhone = String(form.get('authorPhone') || '').trim();
  const authorEmail = String(form.get('authorEmail') || user.email).trim().toLowerCase();

  if (title.length < 3 || title.length > 160) return NextResponse.json({ error: 'Le titre doit contenir entre 3 et 160 caractères.' }, { status: 400 });
  if (description.length < 20 || description.length > 5000) return NextResponse.json({ error: 'La description doit contenir entre 20 et 5000 caractères.' }, { status: 400 });
  if (!authorName || authorName.length > 120) return NextResponse.json({ error: 'Le nom de l’auteur est requis.' }, { status: 400 });
  if (!authorPhone || authorPhone.length > 40) return NextResponse.json({ error: 'Le téléphone de l’auteur est requis.' }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authorEmail)) return NextResponse.json({ error: 'Adresse e-mail invalide.' }, { status: 400 });

  try {
    await ensureTable();
    const { rows } = await getPostgresPool().query(
      `SELECT * FROM public.student_projects WHERE id = $1`,
      [id],
    );
    const project = rows[0];
    if (!project) return NextResponse.json({ error: 'Projet introuvable.' }, { status: 404 });
    if (String(project.author_user_id) !== user.id && !isSuperAdminRole(user.role)) {
      return NextResponse.json({ error: 'Vous ne pouvez modifier que vos propres projets.' }, { status: 403 });
    }

    const oldImagePaths = Array.isArray(project.image_paths) ? project.image_paths as string[] : [];
    let removedPaths: string[] = [];
    try {
      const parsed = JSON.parse(String(form.get('removedImages') || '[]'));
      if (Array.isArray(parsed)) removedPaths = parsed.filter((item): item is string => typeof item === 'string');
    } catch {
      removedPaths = [];
    }
    const removedSet = new Set(removedPaths);
    const remainingPaths = oldImagePaths.filter((imagePath) => !removedSet.has(imagePath));

    async function saveImage(file: File, folder: string) {
      if (file.size === 0 || file.size > MAX_IMAGE_SIZE) throw new Error('Chaque image doit peser entre 1 octet et 5 Mo.');
      if (!IMAGE_TYPES.has(file.type)) throw new Error('Formats acceptés : JPG, PNG et WebP.');
      const contents = Buffer.from(await file.arrayBuffer());
      const extension = imageExtension(contents);
      if (!extension || IMAGE_TYPES.get(file.type) !== extension) throw new Error('Le contenu d’une image est invalide.');
      const safeName = file.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 70) || 'image';
      const relativePath = `${folder}/${randomUUID()}-${safeName}.${extension}`;
      await saveStoredFile({
        bucket: STORAGE_BUCKET,
        relativePath,
        contents,
        originalFilename: file.name.slice(0, 200),
        mimeType: file.type,
        isPublic: true,
        ownerUserId,
      });
      return relativePath;
    }

    const newImagePaths: string[] = [];
    let nextAuthorPhotoPath = typeof project.author_photo_path === 'string' ? project.author_photo_path : null;
    const authorPhoto = form.get('authorPhoto');
    if (authorPhoto instanceof File && authorPhoto.size > 0) {
      const oldAuthorPhoto = nextAuthorPhotoPath;
      nextAuthorPhotoPath = await saveImage(authorPhoto, 'authors');
      if (oldAuthorPhoto) await deleteStoredFile(STORAGE_BUCKET, oldAuthorPhoto).catch(() => undefined);
    }

    const projectFiles = form.getAll('images').filter((value): value is File => value instanceof File && value.size > 0);
    if (remainingPaths.length + projectFiles.length > MAX_PROJECT_IMAGES) {
      return NextResponse.json({ error: `Vous pouvez conserver jusqu’à ${MAX_PROJECT_IMAGES} images au total.` }, { status: 400 });
    }
    for (const image of projectFiles) newImagePaths.push(await saveImage(image, 'projects'));

    const finalImagePaths = [...remainingPaths, ...newImagePaths];
    if (finalImagePaths.length === 0) {
      if (nextAuthorPhotoPath !== project.author_photo_path) await deleteStoredFile(STORAGE_BUCKET, nextAuthorPhotoPath).catch(() => undefined);
      for (const imagePath of newImagePaths) await deleteStoredFile(STORAGE_BUCKET, imagePath).catch(() => undefined);
      return NextResponse.json({ error: 'Le projet doit conserver au moins une image.' }, { status: 400 });
    }

    const { rows: updatedRows } = await getPostgresPool().query(
      `UPDATE public.student_projects
       SET title = $1, category = $2, description = $3, author_name = $4,
           author_phone = $5, author_email = $6, author_photo_path = $7,
           image_paths = $8::jsonb, updated_at = NOW()
       WHERE id = $9
       RETURNING *`,
      [title, category.slice(0, 80), description, authorName, authorPhone, authorEmail, nextAuthorPhotoPath, JSON.stringify(finalImagePaths), id],
    );

    for (const removedPath of removedPaths) {
      if (oldImagePaths.includes(removedPath)) await deleteStoredFile(STORAGE_BUCKET, removedPath).catch(() => undefined);
    }
    return NextResponse.json({ data: normalizeRow(updatedRows[0]) });
  } catch (error) {
    if (error instanceof Error && /image|photo|format|octet/i.test(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('[Student projects PATCH]', error);
    return NextResponse.json({ error: 'Modification impossible.' }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Session requise.' }, { status: 401 });
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Identifiant requis.' }, { status: 400 });

  try {
    await ensureTable();
    const { rows } = await getPostgresPool().query(
      `SELECT id, author_user_id, author_photo_path, image_paths
       FROM public.student_projects WHERE id = $1`,
      [id],
    );
    const project = rows[0];
    if (!project) return NextResponse.json({ error: 'Projet introuvable.' }, { status: 404 });
    if (String(project.author_user_id) !== user.id && !isSuperAdminRole(user.role)) {
      return NextResponse.json({ error: 'Vous ne pouvez supprimer que vos propres projets.' }, { status: 403 });
    }
    await getPostgresPool().query('DELETE FROM public.student_projects WHERE id = $1', [id]);
    if (project.author_photo_path) await deleteStoredFile(STORAGE_BUCKET, String(project.author_photo_path)).catch(() => undefined);
    for (const imagePath of Array.isArray(project.image_paths) ? project.image_paths as string[] : []) {
      await deleteStoredFile(STORAGE_BUCKET, imagePath).catch(() => undefined);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Student projects DELETE]', error);
    return NextResponse.json({ error: 'Suppression impossible.' }, { status: 503 });
  }
}
