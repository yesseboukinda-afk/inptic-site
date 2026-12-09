import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { revalidateTag, unstable_cache } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { getPostgresPool } from '@/lib/postgres';
import { resolveStoredFilePath } from '@/lib/localStorage';
import { SITE_IMAGE_SLOTS } from '@/lib/site-content';
import { PUBLIC_CACHE_20_MINUTES } from '@/lib/public-cache';

const BUCKET = 'site-media';
const MEDIA_CACHE_CONTROL = PUBLIC_CACHE_20_MINUTES;

type StoredSiteMedia = {
  storage_path: string;
  mime_type: string | null;
};

const getCachedSiteMedia = unstable_cache(
  async (slot: string): Promise<StoredSiteMedia | null> => {
    const { rows } = await getPostgresPool().query<StoredSiteMedia>(
      `SELECT media.storage_path, stored_file.mime_type
       FROM public.site_media AS media
       LEFT JOIN public.private_files AS stored_file
         ON stored_file.bucket = $2
        AND stored_file.path = media.storage_path
        AND stored_file.is_public = TRUE
       WHERE media.slot = $1`,
      [slot, BUCKET],
    );
    return rows[0] ?? null;
  },
  ['public-site-media-v1'],
  { revalidate: 1200, tags: ['site-media'] },
);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ asset: string[] }> },
) {
  const { asset } = await context.params;
  const slot = asset.join('/');
  const image = SITE_IMAGE_SLOTS.find((candidate) => candidate.path === slot);
  if (!image) {
    return NextResponse.json({ error: 'Photo introuvable.' }, { status: 404 });
  }

  if (process.env.DATABASE_URL) {
    let media: StoredSiteMedia | null = null;
    try {
      media = await getCachedSiteMedia(slot);
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : null;
      if (code !== '42P01') {
        console.error('Erreur PostgreSQL lors du chargement d’une photo:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
        return NextResponse.json({ error: 'Stockage des photos indisponible.' }, { status: 503 });
      }
    }

    if (media?.storage_path) {
      const { storage_path: storagePath, mime_type: mimeType } = media;
      if (!mimeType) {
        return NextResponse.json({ error: 'Photo introuvable dans le stockage.' }, { status: 404 });
      }
      const etag = createImageEtag(storagePath);
      if (matchesIfNoneMatch(request.headers.get('if-none-match'), etag)) {
        return notModifiedResponse(etag);
      }
      try {
        const filePath = resolveStoredFilePath(BUCKET, storagePath);
        const fileStats = await stat(filePath);
        return imageResponse(toWebStream(createReadStream(filePath)), fileStats.size, mimeType, etag);
      } catch (error) {
        const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : null;
        if (code === 'ENOENT') {
          return NextResponse.json({ error: 'Photo introuvable dans le stockage.' }, { status: 404 });
        }
        console.error('Erreur de lecture d’une photo du site:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
        return NextResponse.json({ error: 'Stockage des photos indisponible.' }, { status: 503 });
      }
    }
  }

  try {
    const fallbackAsset = 'fallback' in image ? image.fallback : slot;
    const filePath = path.join(process.cwd(), 'public', ...fallbackAsset.split('/'));
    const contents = await readFile(filePath);
    const etag = createImageEtag(contents);
    if (matchesIfNoneMatch(request.headers.get('if-none-match'), etag)) {
      return notModifiedResponse(etag);
    }
    return staticImageResponse(contents, getMimeType(slot), etag);
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : null;
    if (code !== 'ENOENT') {
      console.error('Erreur de lecture d’une photo statique:', error instanceof Error ? error.message : 'UNKNOWN_ERROR');
    }
    return NextResponse.json({ error: 'Photo introuvable.' }, { status: 404 });
  }
}

function imageResponse(body: ReadableStream<Uint8Array>, size: number, mimeType: string, etag: string) {
  return new NextResponse(body, {
    headers: getImageHeaders(size, mimeType, etag),
  });
}

function staticImageResponse(contents: Buffer, mimeType: string, etag: string) {
  return new NextResponse(new Uint8Array(contents), {
    headers: getImageHeaders(contents.byteLength, mimeType, etag),
  });
}

function getImageHeaders(size: number, mimeType: string, etag: string) {
  return {
    'Content-Type': mimeType,
    'Content-Length': String(size),
    'Cache-Control': MEDIA_CACHE_CONTROL,
    ETag: etag,
    'X-Content-Type-Options': 'nosniff',
  };
}

function notModifiedResponse(etag: string) {
  return new NextResponse(null, {
    status: 304,
    headers: {
      'Cache-Control': MEDIA_CACHE_CONTROL,
      ETag: etag,
    },
  });
}

function toWebStream(source: ReturnType<typeof createReadStream>) {
  const iterator = source[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await iterator.next();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (error) {
        controller.error(error);
      }
    },
    cancel() {
      source.destroy();
    },
  });
}

function createImageEtag(value: string | Buffer) {
  return `"${createHash('sha256').update(value).digest('hex')}"`;
}

function matchesIfNoneMatch(header: string | null, etag: string) {
  return header
    ?.split(',')
    .map((value) => value.trim())
    .some((value) => value === '*' || value === etag || value === `W/${etag}`) ?? false;
}

function getMimeType(slot: string) {
  if (slot.endsWith('.jpg') || slot.endsWith('.jpeg')) return 'image/jpeg';
  if (slot.endsWith('.png')) return 'image/png';
  return 'image/webp';
}
