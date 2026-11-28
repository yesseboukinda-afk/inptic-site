import type { LibraryBook } from './library';

export type LibraryFileCatalogOptions = {
  search?: string;
  category?: string;
  language?: string;
  author?: string;
  initial?: string;
  sort?: string;
  page?: number;
  limit?: number;
};

export type LibraryFileBookDraft = {
  title: string;
  author: string;
  description: string;
  category: string;
  language: string;
  edition: string;
  pageCount: number;
  fileName: string;
  coverName: string | null;
};

export function getLibraryFileCatalog(): Promise<LibraryBook[]>;
export function getLibraryFileBook(books: LibraryBook[], id: string): LibraryBook | null;
export function addLibraryFileBook(book: LibraryFileBookDraft): Promise<string>;
export function updateLibraryFileBook(
  id: string,
  book: LibraryFileBookDraft & { onlyIfCoverMissing?: boolean },
): Promise<{ skipped: boolean; previousFileName: string; previousCoverName: string } | null>;
export function deleteLibraryFileBooks(ids: string[]): Promise<Array<{
  id: string;
  fileName: string;
  coverName: string;
}>>;
export function importLibraryFileBooks(
  books: LibraryFileBookDraft[],
  updateExisting: boolean,
): Promise<{ inserted: number; updated: number }>;
export function incrementLibraryFileDownloadCount(id: string): Promise<number>;
export function filterLibraryFileCatalog(
  books: LibraryBook[],
  options?: LibraryFileCatalogOptions,
): {
  books: LibraryBook[];
  featuredBooks: LibraryBook[];
  total: number;
  totalPublicBooks: number;
  totalDownloads: number;
  page: number;
  pageCount: number;
  categories: string[];
  languages: string[];
};
export function isLibraryDatabaseUnavailable(error: unknown): boolean;
export function shouldUseLibraryFileCatalog(): boolean;
export function shouldFallbackToLibraryFiles(): boolean;
export function shouldUseLibraryFileCatalogForWrite(): boolean;
