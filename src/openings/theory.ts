import type { OpeningBook } from './book';

/**
 * Ist der letzte Zug von `history` ein Theoriezug? Er muss von einer Buchstellung in eine Buchstellung führen.
 * Wer nach einem Fehler des Gegners nur ins Buch zurückkehrt, statt ihn zu bestrafen, spielt keine Theorie.
 */
export function isTheoryMove(book: OpeningBook, history: string[]): boolean {
  return history.length > 0 && book.isTheory(history)
    && (history.length === 1 || book.isTheory(history.slice(0, -1))); // die Grundstellung zählt immer
}
