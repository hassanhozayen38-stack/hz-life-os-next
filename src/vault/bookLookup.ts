export interface BookSuggestion {
  id: string;
  title: string;
  author: string;
  isbn: string;
  edition: string;
  pages: number;
  coverImage?: string;
}

export async function lookupBooks(query: string, signal: AbortSignal): Promise<BookSuggestion[]> {
  const isbn = query.replace(/[- ]/g, '');
  const isIsbn = /^(?:\d{9}[\dXx]|\d{13})$/.test(isbn);
  const url = new URL('https://openlibrary.org/search.json');
  url.searchParams.set(isIsbn ? 'isbn' : 'q', isIsbn ? isbn : query);
  url.searchParams.set('fields', 'key,title,author_name,isbn,cover_i,edition_count,first_publish_year,number_of_pages_median');
  url.searchParams.set('limit', '12');
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('تعذر الاتصال بـ Open Library');
  const { docs } = await response.json() as { docs: Array<{
    key: string; title: string; author_name?: string[]; isbn?: string[]; cover_i?: number;
    first_publish_year?: number; edition_count?: number; number_of_pages_median?: number;
  }> };
  return docs.map(doc => ({
    id: doc.key, title: doc.title, author: doc.author_name?.join('، ') ?? '',
    isbn: isIsbn ? isbn : doc.isbn?.[0] ?? '', edition: doc.first_publish_year ? String(doc.first_publish_year) : '',
    pages: doc.number_of_pages_median ?? 0,
    coverImage: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : undefined,
  }));
}
