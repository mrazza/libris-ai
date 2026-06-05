import { PageMetadata } from './gemini';
import { BookRecord } from './marc';

export interface BookSession {
  sessionId: string;
  pages: PageMetadata[];
  isFinalized: boolean;
  metadata: Partial<BookRecord>;
}

const activeSessions = new Map<string, BookSession>();

export async function processPageMetadata(
  sessionId: string, 
  pageMeta: PageMetadata
): Promise<{ session: BookSession; finalizedBook: BookRecord | null }> {
  let session = activeSessions.get(sessionId);
  if (!session) {
    session = {
      sessionId,
      pages: [],
      isFinalized: false,
      metadata: {}
    };
    activeSessions.set(sessionId, session);
  }

  let finalizedBook: BookRecord | null = null;

  const currentIsbn = session.metadata.isbn;
  const newIsbn = pageMeta.isbn;
  
  // Check if Cover is already scanned inside this session to prevent out-of-order split issues
  const hasExistingCover = session.pages.some(p => p.pageType === 'Cover');
  const isNewCover = pageMeta.pageType === 'Cover' && hasExistingCover;
  
  const isDifferentIsbn = newIsbn && currentIsbn && newIsbn !== currentIsbn;

  if ((isNewCover || isDifferentIsbn) && session.pages.length > 0) {
    session.isFinalized = true;
    finalizedBook = {
      title: session.metadata.title || 'Untitled',
      author: session.metadata.author || 'Unknown Author',
      isbn: session.metadata.isbn || '9783161484100',
      publisher: session.metadata.publisher || 'Unknown Publisher',
      year: session.metadata.year || 'N/A'
    };

    session = {
      sessionId,
      pages: [pageMeta],
      isFinalized: false,
      metadata: {
        title: pageMeta.title,
        author: pageMeta.author,
        isbn: pageMeta.isbn,
        publisher: pageMeta.publisher,
        year: pageMeta.year
      }
    };
    activeSessions.set(sessionId, session);
  } else {
    session.pages.push(pageMeta);
    session.metadata = {
      title: pageMeta.title || session.metadata.title,
      author: pageMeta.author || session.metadata.author,
      isbn: pageMeta.isbn || session.metadata.isbn,
      publisher: pageMeta.publisher || session.metadata.publisher,
      year: pageMeta.year || session.metadata.year
    };
  }

  return { session, finalizedBook };
}

export async function finalizeSession(sessionId: string): Promise<BookRecord | null> {
  const session = activeSessions.get(sessionId);
  if (!session || session.pages.length === 0 || session.isFinalized) {
    return null;
  }
  session.isFinalized = true;
  const finalizedBook: BookRecord = {
    title: session.metadata.title || 'Untitled',
    author: session.metadata.author || 'Unknown Author',
    isbn: session.metadata.isbn || '9783161484100',
    publisher: session.metadata.publisher || 'Unknown Publisher',
    year: session.metadata.year || 'N/A'
  };
  activeSessions.delete(sessionId);
  return finalizedBook;
}
