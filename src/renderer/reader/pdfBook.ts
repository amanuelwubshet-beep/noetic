import * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

// The worker is bundled as an asset, so the packaged app loads it from its own files.
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const books = new Map<string, Promise<PDFDocumentProxy>>()

/**
 * Opens a book's PDF once; later calls reuse the same document.
 * isEvalSupported is off so the strict Content Security Policy does not block PDF.js.
 */
export function openBook(deckId: string): Promise<PDFDocumentProxy> {
  let doc = books.get(deckId)
  if (!doc) {
    doc = window.amex.readBook(deckId).then((bytes) =>
      pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true }).promise,
    )
    books.set(deckId, doc)
    doc.catch(() => books.delete(deckId))
  }
  return doc
}
