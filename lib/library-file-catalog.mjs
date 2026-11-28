import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, realpath, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { libraryCsvField, parseLibraryCsv, safeLibraryAssetName } from './library-csv.mjs';

const ASSET_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const COLLATOR = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
const CATALOG_FILENAME = 'catalog.csv';
const CATALOG_HEADERS = [
  'id', 'title', 'auteur', 'description', 'categorie', 'langue', 'edition',
  'nb_pages', 'fichier_pdf', 'image', 'telechargements', 'likes_count', 'date_ajout',
];

function isWithinDirectory(file, directory) {
  const relative = path.relative(directory, file);
  return Boolean(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function isNotFound(error) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

function getAssetDirectory(kind) {
  const configured = kind === 'books' ? process.env.LIBRARY_BOOKS_DIR : process.env.LIBRARY_COVERS_DIR;
  return path.resolve(configured || path.join(
    process.cwd(),
    'app',
    'bibliotheque',
    kind === 'books' ? 'livres' : 'images',
  ));
}

function getCatalogPath() {
  return path.join(getAssetDirectory('books'), CATALOG_FILENAME);
}

function getSeedCatalogPath() {
  return path.join(process.cwd(), 'migration', 'library_books_from_pdf.csv');
}

function serializeLibraryCsv(rows) {
  const headers = [...new Set([...CATALOG_HEADERS, ...rows.flatMap((row) => Object.keys(row))])];
  const escape = (value) => {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return `${headers.join(',')}\n${rows.map((row) => headers.map((header) => escape(row[header])).join(',')).join('\n')}\n`;
}

async function readCatalogRows() {
  let source;
  try {
    source = await readFile(getCatalogPath(), 'utf8');
  } catch (error) {
    if (!isNotFound(error)) throw error;
    source = await readFile(getSeedCatalogPath(), 'utf8');
  }
  return parseLibraryCsv(source);
}

async function withCatalogLock(work) {
  const directory = getAssetDirectory('books');
  await mkdir(directory, { recursive: true });
  const lockPath = path.join(directory, '.catalog.lock');
  let lock;

  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      lock = await open(lockPath, 'wx', 0o600);
      break;
    } catch (error) {
      if (!error || error.code !== 'EEXIST') throw error;
      try {
        const lockStat = await stat(lockPath);
        if (Date.now() - lockStat.mtimeMs > 60_000) {
          await unlink(lockPath);
          continue;
        }
      } catch (statError) {
        if (isNotFound(statError)) continue;
        throw statError;
      }
      if (attempt === 119) throw new Error('Timed out waiting for the library catalog lock.');
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }

  if (!lock) throw new Error('Could not acquire the library catalog lock.');
  try {
    return await work();
  } finally {
    await lock.close();
    try {
      await unlink(lockPath);
    } catch (error) {
      if (!isNotFound(error)) throw error;
    }
  }
}

async function mutateCatalogRows(mutate) {
  return withCatalogLock(async () => {
    const rows = await readCatalogRows();
    const result = mutate(rows);
    const directory = getAssetDirectory('books');
    const tempPath = path.join(directory, `.${CATALOG_FILENAME}.${process.pid}.${randomUUID()}.tmp`);
    try {
      const file = await open(tempPath, 'wx', 0o640);
      try {
        await file.writeFile(serializeLibraryCsv(rows), 'utf8');
      } finally {
        await file.close();
      }
      await rename(tempPath, getCatalogPath());
    } catch (error) {
      try {
        await unlink(tempPath);
      } catch (cleanupError) {
        if (!isNotFound(cleanupError)) console.error('[Library API] Failed to remove a temporary catalog file:', cleanupError);
      }
      throw error;
    }
    return result;
  });
}

function nextCatalogId(rows) {
  const maxId = rows.reduce((max, row) => {
    if (!/^[1-9]\d{0,17}$/.test(row.id)) return max;
    const id = BigInt(row.id);
    return id > max ? id : max;
  }, 0n);
  if (maxId >= 999_999_999_999_999_999n) throw new Error('The library catalog has no available numeric IDs.');
  return String(maxId + 1n);
}

export async function addLibraryFileBook(book) {
  return mutateCatalogRows((rows) => {
    if (rows.some((row) => libraryCsvField(row, 'fichier_pdf', 'file_name').toLowerCase() === book.fileName.toLowerCase())) {
      throw new Error('A book already uses this PDF filename.');
    }
    const id = nextCatalogId(rows);
    rows.push({
      id,
      title: book.title,
      auteur: book.author,
      description: book.description,
      categorie: book.category,
      langue: book.language,
      edition: book.edition,
      nb_pages: String(book.pageCount),
      fichier_pdf: book.fileName,
      image: book.coverName || '',
      telechargements: '0',
      likes_count: '0',
      date_ajout: new Date().toISOString(),
    });
    return id;
  });
}

export async function updateLibraryFileBook(id, book) {
  return mutateCatalogRows((rows) => {
    const row = rows.find((item) => item.id === id);
    if (!row) return null;
    const previousFileName = libraryCsvField(row, 'fichier_pdf', 'file_name', 'legacy_file_name');
    const previousCoverName = libraryCsvField(row, 'image', 'cover', 'legacy_cover_name');
    if (book.onlyIfCoverMissing && previousCoverName) {
      return { skipped: true, previousFileName, previousCoverName };
    }
    row.title = book.title;
    row.auteur = book.author;
    row.description = book.description;
    row.categorie = book.category;
    row.langue = book.language;
    row.edition = book.edition;
    row.nb_pages = String(book.pageCount);
    if (book.fileName) row.fichier_pdf = book.fileName;
    if (book.coverName !== undefined) row.image = book.coverName || '';
    return { skipped: false, previousFileName, previousCoverName };
  });
}

export async function deleteLibraryFileBooks(ids) {
  return mutateCatalogRows((rows) => {
    const selectedIds = new Set(ids);
    const removed = rows
      .filter((row) => selectedIds.has(row.id))
      .map((row) => ({
        id: row.id,
        fileName: libraryCsvField(row, 'fichier_pdf', 'file_name', 'legacy_file_name'),
        coverName: libraryCsvField(row, 'image', 'cover', 'legacy_cover_name'),
      }));
    const remaining = rows.filter((row) => !selectedIds.has(row.id));
    rows.splice(0, rows.length, ...remaining);
    return removed;
  });
}

export async function importLibraryFileBooks(books, updateExisting) {
  return mutateCatalogRows((rows) => {
    let inserted = 0;
    let updated = 0;
    for (const book of books) {
      const existing = rows.find((row) =>
        libraryCsvField(row, 'fichier_pdf', 'file_name', 'legacy_file_name').toLowerCase() === book.fileName.toLowerCase(),
      );
      if (existing) {
        if (!updateExisting) continue;
        Object.assign(existing, {
          title: book.title,
          auteur: book.author,
          description: book.description,
          categorie: book.category,
          langue: book.language,
          edition: book.edition,
          nb_pages: String(book.pageCount),
          image: book.coverName || libraryCsvField(existing, 'image', 'cover', 'legacy_cover_name'),
        });
        updated += 1;
        continue;
      }
      rows.push({
        id: nextCatalogId(rows),
        title: book.title,
        auteur: book.author,
        description: book.description,
        categorie: book.category,
        langue: book.language,
        edition: book.edition,
        nb_pages: String(book.pageCount),
        fichier_pdf: book.fileName,
        image: book.coverName || '',
        telechargements: '0',
        likes_count: '0',
        date_ajout: new Date().toISOString(),
      });
      inserted += 1;
    }
    return { inserted, updated };
  });
}

export async function incrementLibraryFileDownloadCount(id) {
  return mutateCatalogRows((rows) => {
    const row = rows.find((item) => item.id === id);
    if (!row) throw new Error('The downloaded book is missing from the library catalog.');
    const count = nonNegativeInteger(libraryCsvField(row, 'telechargements', 'download_count'));
    row.telechargements = String(count + 1);
    return count + 1;
  });
}

async function findAsset(kind, filename, optional = false) {
  try {
    const root = await realpath(getAssetDirectory(kind));
    const file = await realpath(path.resolve(root, filename));
    if (!isWithinDirectory(file, root)) throw new Error('Invalid library asset path.');
    const fileStat = await stat(file);
    return fileStat.isFile() ? file : null;
  } catch (error) {
    if (optional && isNotFound(error)) return null;
    throw error;
  }
}

function normalizeDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

function nonNegativeInteger(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : 0;
}

async function loadLibraryFileCatalog() {
  const rows = await readCatalogRows();
  const ids = new Set();
  const books = [];
  let missingPdfs = 0;

  for (const [index, row] of rows.entries()) {
    const id = libraryCsvField(row, 'id');
    const title = libraryCsvField(row, 'title', 'titre');
    const filename = safeLibraryAssetName(libraryCsvField(row, 'fichier_pdf', 'file_name', 'legacy_file_name'), '.pdf');
    if (!/^[1-9]\d{0,17}$/.test(id) || ids.has(id) || !title || title.length > 300 || !filename) {
      throw new Error(`Invalid library file catalog entry at row ${index + 2}.`);
    }
    ids.add(id);

    if (!await findAsset('books', filename, true)) {
      missingPdfs += 1;
      continue;
    }

    const image = libraryCsvField(row, 'image', 'cover', 'legacy_cover_name');
    const extension = path.extname(image).toLowerCase();
    const coverName = ASSET_EXTENSIONS.includes(extension) ? safeLibraryAssetName(image, extension) : null;
    const coverPath = coverName && await findAsset('covers', coverName, true) ? coverName : null;
    const pageCount = nonNegativeInteger(libraryCsvField(row, 'nb_pages', 'page_count'));
    const downloads = nonNegativeInteger(libraryCsvField(row, 'telechargements', 'download_count'));

    books.push({
      id,
      title,
      author: libraryCsvField(row, 'auteur', 'author'),
      description: libraryCsvField(row, 'description'),
      category: libraryCsvField(row, 'categorie', 'category'),
      language: libraryCsvField(row, 'langue', 'language'),
      edition: libraryCsvField(row, 'edition'),
      pageCount,
      legacyFileName: filename,
      filePath: null,
      legacyCoverName: coverPath,
      coverPath: null,
      downloadCount: downloads,
      isPublic: true,
      ownerUserId: null,
      createdAt: normalizeDate(libraryCsvField(row, 'date_ajout', 'created_at')),
      currentPage: 0,
      progressPages: 0,
    });
  }

  if (missingPdfs) {
    console.warn(`[Library API] File catalog skipped ${missingPdfs} book(s) whose PDF files are missing.`);
  }
  return books;
}

export async function getLibraryFileCatalog() {
  return loadLibraryFileCatalog();
}

export function getLibraryFileBook(books, id) {
  return books.find((book) => book.id === id) || null;
}

function fold(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr');
}

function compareBookIds(left, right) {
  return Number(right.id) - Number(left.id);
}

function compareDateDescending(left, right) {
  return (Date.parse(right.createdAt) || 0) - (Date.parse(left.createdAt) || 0) || compareBookIds(left, right);
}

export function filterLibraryFileCatalog(books, options = {}) {
  const search = fold(options.search || '');
  const category = options.category || '';
  const language = options.language || '';
  const author = fold(options.author || '');
  const initial = (options.initial || 'ALL').toUpperCase();
  const page = Math.max(1, Math.min(10_000, Number(options.page) || 1));
  const limit = Math.max(1, Math.min(50, Number(options.limit) || 24));

  const filtered = books.filter((book) => {
    if (search && !fold(`${book.title} ${book.author} ${book.description}`).includes(search)) return false;
    if (category && category !== 'all' && book.category !== category) return false;
    if (language && language !== 'all' && book.language !== language) return false;
    if (author && !fold(book.author).includes(author)) return false;
    const first = fold(book.title.trim()).charAt(0).toUpperCase();
    if (initial === '#') return !/^[A-Z]$/.test(first);
    if (initial !== 'ALL' && first !== initial) return false;
    return true;
  });

  const sort = options.sort || 'date';
  filtered.sort((left, right) => {
    if (sort === 'downloads') return right.downloadCount - left.downloadCount || compareDateDescending(left, right);
    if (sort === 'title') return COLLATOR.compare(left.title, right.title) || compareBookIds(left, right);
    return compareDateDescending(left, right);
  });

  const offset = (page - 1) * limit;
  const featuredBooks = [...books]
    .sort((left, right) => right.downloadCount - left.downloadCount || compareDateDescending(left, right))
    .slice(0, 3);
  const collator = new Intl.Collator('fr', { sensitivity: 'base' });
  const categories = [...new Set(books.map((book) => book.category).filter(Boolean))].sort(collator.compare);
  const languages = [...new Set(books.map((book) => book.language).filter(Boolean))].sort(collator.compare);

  return {
    books: filtered.slice(offset, offset + limit),
    featuredBooks,
    total: filtered.length,
    totalPublicBooks: books.length,
    totalDownloads: books.reduce((total, book) => total + book.downloadCount, 0),
    page,
    pageCount: Math.max(1, Math.ceil(filtered.length / limit)),
    categories,
    languages,
  };
}

export function isLibraryDatabaseUnavailable(error) {
  const pending = [error];
  const visited = new Set();
  const unavailableCodes = new Set([
    'ECONNREFUSED',
    'ECONNRESET',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'ENOTFOUND',
    'EAI_AGAIN',
    'ETIMEDOUT',
    '57P03',
  ]);

  while (pending.length) {
    const current = pending.pop();
    if (!current || (typeof current !== 'object' && typeof current !== 'function') || visited.has(current)) continue;
    visited.add(current);

    if ('code' in current && typeof current.code === 'string') {
      if (unavailableCodes.has(current.code) || current.code.startsWith('08')) return true;
    }
    if (current instanceof Error && current.message.includes('DATABASE_URL must be configured')) return true;
    if ('cause' in current) pending.push(current.cause);
    if ('errors' in current && Array.isArray(current.errors)) pending.push(...current.errors);
  }
  return false;
}

export function shouldUseLibraryFileCatalog() {
  const source = process.env.LIBRARY_CATALOG_SOURCE?.trim().toLowerCase();
  return source !== 'database' && source !== 'auto';
}

export function shouldFallbackToLibraryFiles() {
  return process.env.LIBRARY_CATALOG_SOURCE?.trim().toLowerCase() !== 'database';
}

export function shouldUseLibraryFileCatalogForWrite() {
  return shouldUseLibraryFileCatalog() ||
    (!process.env.DATABASE_URL && shouldFallbackToLibraryFiles());
}
