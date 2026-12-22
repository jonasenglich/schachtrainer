/** Wiederholung nach Lernkurve je Stellung (Stellung → erwarteter Zug). STUB */
export interface CardState { box: number; due: number; seen: number; misses: number }

export function loadProgress(): Record<string, CardState> { return {}; }
/** Schlüssel: FEN ohne Zugzähler. */
export const cardKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
export function recordAnswer(_fen: string, _correct: boolean, _now: number = Date.now()): void {}
/** Anteil 0…1 der gelernten Stellungen (Box ≥ 3) unter den angegebenen. */
export function learnedShare(_fens: string[]): number { return 0; }
