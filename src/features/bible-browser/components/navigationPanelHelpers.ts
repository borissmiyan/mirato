import { BOOK_ORDER, getBookName } from '@/core/data/bookData';
import { Book } from '@/core/types';
import { ParseResult } from '@/features/search/utils/searchParser';

export function sortBooksByCanonicalOrder(books: Book[]): Book[] {
  const booksMap = new Map<string, Book>();
  books.forEach(b => booksMap.set(b.bookId, b));

  const ordered: Book[] = [];
  const usedIds = new Set<string>();

  BOOK_ORDER.forEach((info) => {
    const book = booksMap.get(info.id);
    if (book) {
      ordered.push(book);
      usedIds.add(info.id);
    }
  });

  books.forEach(b => {
    if (!usedIds.has(b.bookId)) ordered.push(b);
  });

  return ordered;
}

export function filterBooksByQuery(
  sortedBooks: Book[],
  searchQuery: string,
  parseResult: ParseResult,
  lang: string
): Book[] {
  if (!searchQuery.trim() || parseResult.type === 'keyword') return sortedBooks;

  const primaryItem = parseResult.items[0];
  const bookSearchPart =
    primaryItem?.bookId?.toLowerCase() ||
    parseResult.originalQuery.split(/\d/)[0].trim().toLowerCase();

  return sortedBooks.filter(book => {
    const bName = getBookName(book.bookId, lang).toLowerCase();
    const bId = book.bookId.toLowerCase();
    return bName.includes(bookSearchPart) || bId.includes(bookSearchPart);
  });
}
