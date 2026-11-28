import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { libraryCsvField, parseLibraryCsv, safeLibraryAssetName } from '../lib/library-csv.mjs';
import {
  filterLibraryFileCatalog,
  addLibraryFileBook,
  deleteLibraryFileBooks,
  getLibraryFileCatalog,
  importLibraryFileBooks,
  incrementLibraryFileDownloadCount,
  isLibraryDatabaseUnavailable,
  shouldUseLibraryFileCatalog,
  shouldUseLibraryFileCatalogForWrite,
  updateLibraryFileBook,
} from '../lib/library-file-catalog.mjs';

test('parses UTF-8 BOM, escaped quotes, and embedded newlines', () => {
  const rows = parseLibraryCsv('\uFEFFtitle,author\r\n"Book, ""Two""","A. Author\nSecond line"\r\n');
  assert.deepEqual(rows, [{ title: 'Book, "Two"', author: 'A. Author\nSecond line' }]);
});

test('rejects malformed or ambiguous CSV headers and rows', () => {
  assert.throws(() => parseLibraryCsv('title,title\none,two\n'), /en-tête vide ou en double/);
  assert.throws(() => parseLibraryCsv('title\n"unfinished'), /champ entre guillemets non terminé/);
  assert.throws(() => parseLibraryCsv('title\none,two\n'), /trop de colonnes/);
});

test('reads CSV aliases and accepts only safe, supported asset names', () => {
  assert.equal(libraryCsvField({ titre: 'Book' }, 'title', 'titre'), 'Book');
  assert.equal(safeLibraryAssetName('école 2.pdf', '.pdf'), 'école 2.pdf');
  assert.equal(safeLibraryAssetName('../secret.pdf', '.pdf'), null);
  assert.equal(safeLibraryAssetName('cover.exe', '.exe'), null);
  assert.equal(safeLibraryAssetName('cover.jpg', '.jpg'), 'cover.jpg');
});

test('file catalog preserves search, filter, initial, sort, and pagination controls', () => {
  const books = [
    { id: '1', title: 'École du numérique', author: 'Marie Nguema', description: '', category: 'Web', language: 'fr', createdAt: '', downloadCount: 3, likesCount: 0 },
    { id: '2', title: '42 exercices', author: 'Auteur', description: '', category: 'Maths', language: 'fr', createdAt: '', downloadCount: 0, likesCount: 0 },
    { id: '3', title: 'Alpha', author: 'Auteur', description: '', category: 'Web', language: 'en', createdAt: '', downloadCount: 1, likesCount: 0 },
    { id: '4', title: 'Bravo', author: 'Auteur', description: '', category: 'Web', language: 'en', createdAt: '', downloadCount: 2, likesCount: 0 },
  ];

  const search = filterLibraryFileCatalog(books, {
    search: 'ecole',
    author: 'marie',
    category: 'Web',
    language: 'fr',
    initial: 'E',
    sort: 'title',
  });
  assert.deepEqual(search.books.map((book) => book.id), ['1']);

  const page = filterLibraryFileCatalog(books, { sort: 'title', page: 2, limit: 2 });
  assert.deepEqual(page.books.map((book) => book.id), ['4', '1']);
  assert.equal(page.pageCount, 2);

  const nonAlphabetic = filterLibraryFileCatalog(books, { initial: '#', limit: 48 });
  assert.deepEqual(nonAlphabetic.books.map((book) => book.id), ['2']);
});

test('recognizes database connectivity failures but not query errors', () => {
  assert.equal(isLibraryDatabaseUnavailable(Object.assign(new Error('refused'), { code: 'ECONNREFUSED' })), true);
  assert.equal(isLibraryDatabaseUnavailable(Object.assign(new Error('missing table'), { code: '42P01' })), false);
});

test('uses the file catalog by default and honors explicit source overrides', () => {
  const previous = process.env.LIBRARY_CATALOG_SOURCE;
  try {
    delete process.env.LIBRARY_CATALOG_SOURCE;
    assert.equal(shouldUseLibraryFileCatalog(), true);
    process.env.LIBRARY_CATALOG_SOURCE = 'database';
    assert.equal(shouldUseLibraryFileCatalog(), false);
    process.env.LIBRARY_CATALOG_SOURCE = 'auto';
    assert.equal(shouldUseLibraryFileCatalog(), false);
    process.env.LIBRARY_CATALOG_SOURCE = 'file';
    assert.equal(shouldUseLibraryFileCatalog(), true);
  } finally {
    if (previous === undefined) delete process.env.LIBRARY_CATALOG_SOURCE;
    else process.env.LIBRARY_CATALOG_SOURCE = previous;
  }
});

test('book uploads can use files without a database URL unless database mode is forced', () => {
  const previousSource = process.env.LIBRARY_CATALOG_SOURCE;
  const previousDatabaseUrl = process.env.DATABASE_URL;
  try {
    delete process.env.LIBRARY_CATALOG_SOURCE;
    delete process.env.DATABASE_URL;
    assert.equal(shouldUseLibraryFileCatalogForWrite(), true);
    process.env.LIBRARY_CATALOG_SOURCE = 'auto';
    assert.equal(shouldUseLibraryFileCatalogForWrite(), true);
    process.env.DATABASE_URL = 'postgres://configured';
    assert.equal(shouldUseLibraryFileCatalogForWrite(), false);
    process.env.LIBRARY_CATALOG_SOURCE = 'database';
    delete process.env.DATABASE_URL;
    assert.equal(shouldUseLibraryFileCatalogForWrite(), false);
  } finally {
    if (previousSource === undefined) delete process.env.LIBRARY_CATALOG_SOURCE;
    else process.env.LIBRARY_CATALOG_SOURCE = previousSource;
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  }
});

test('persists completed download counts in the books-folder catalog', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'inptic-library-'));
  const previous = process.env.LIBRARY_BOOKS_DIR;
  try {
    process.env.LIBRARY_BOOKS_DIR = directory;
    await writeFile(
      path.join(directory, 'catalog.csv'),
      'id,title,fichier_pdf,telechargements\n1,Test,book.pdf,4\n',
      'utf8',
    );
    assert.equal(await incrementLibraryFileDownloadCount('1'), 5);
    const concurrentCounts = await Promise.all(
      Array.from({ length: 4 }, () => incrementLibraryFileDownloadCount('1')),
    );
    assert.deepEqual(concurrentCounts.sort((left, right) => left - right), [6, 7, 8, 9]);
    const updated = parseLibraryCsv(await readFile(path.join(directory, 'catalog.csv'), 'utf8'));
    assert.equal(updated[0].telechargements, '9');
  } finally {
    if (previous === undefined) delete process.env.LIBRARY_BOOKS_DIR;
    else process.env.LIBRARY_BOOKS_DIR = previous;
    await rm(directory, { recursive: true, force: true });
  }
});

test('skips catalog entries whose PDF files are missing', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'inptic-library-'));
  const previous = process.env.LIBRARY_BOOKS_DIR;
  try {
    process.env.LIBRARY_BOOKS_DIR = directory;
    await writeFile(path.join(directory, 'catalog.csv'), [
      'id,title,fichier_pdf,telechargements',
      '1,Available,available.pdf,0',
      '2,Missing,missing.pdf,0',
      '',
    ].join('\n'), 'utf8');
    await writeFile(path.join(directory, 'available.pdf'), '%PDF-1.4 fixture', 'utf8');

    const books = await getLibraryFileCatalog();
    assert.deepEqual(books.map((book) => book.id), ['1']);
  } finally {
    if (previous === undefined) delete process.env.LIBRARY_BOOKS_DIR;
    else process.env.LIBRARY_BOOKS_DIR = previous;
    await rm(directory, { recursive: true, force: true });
  }
});

test('creates, imports, updates, and deletes books in the file catalog', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'inptic-library-'));
  const previous = process.env.LIBRARY_BOOKS_DIR;
  try {
    process.env.LIBRARY_BOOKS_DIR = directory;
    await writeFile(
      path.join(directory, 'catalog.csv'),
      'id,title,fichier_pdf,telechargements\n1,Original,original.pdf,7\n',
      'utf8',
    );
    const id = await addLibraryFileBook({
      title: 'Nouveau',
      author: 'Auteur',
      description: '',
      category: 'Informatique',
      language: 'fr',
      edition: '',
      pageCount: 12,
      fileName: 'new.pdf',
      coverName: null,
    });
    assert.equal(id, '2');
    const imported = await importLibraryFileBooks([{
      title: 'Modifié par import',
      author: 'Auteur',
      description: '',
      category: 'Informatique',
      language: 'fr',
      edition: '',
      pageCount: 15,
      fileName: 'new.pdf',
      coverName: null,
    }], true);
    assert.deepEqual(imported, { inserted: 0, updated: 1 });
    await updateLibraryFileBook(id, {
      title: 'Modifié',
      author: 'Auteur',
      description: '',
      category: 'Informatique',
      language: 'fr',
      edition: '',
      pageCount: 20,
      fileName: 'new.pdf',
      coverName: null,
    });
    const deleted = await deleteLibraryFileBooks([id]);
    assert.deepEqual(deleted, [{ id: '2', fileName: 'new.pdf', coverName: '' }]);
    const remaining = parseLibraryCsv(await readFile(path.join(directory, 'catalog.csv'), 'utf8'));
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, '1');
    assert.equal(remaining[0].fichier_pdf, 'original.pdf');
    assert.equal(remaining[0].telechargements, '7');
  } finally {
    if (previous === undefined) delete process.env.LIBRARY_BOOKS_DIR;
    else process.env.LIBRARY_BOOKS_DIR = previous;
    await rm(directory, { recursive: true, force: true });
  }
});
