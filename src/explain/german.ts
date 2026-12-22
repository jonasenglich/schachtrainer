import type { PieceType, Side } from './types';

export type Case = 'nom' | 'akk' | 'dat';

const NOUN: Record<PieceType, string> = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };
const NOUN_WEAK: Partial<Record<PieceType, string>> = { p: 'Bauern' }; // den/dem Bauern
const ARTICLE: Record<Case, [masc: string, fem: string]> = { nom: ['der', 'die'], akk: ['den', 'die'], dat: ['dem', 'der'] };

export const isFeminine = (t: PieceType): boolean => t === 'q';
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const sideName = (s: Side): string => (s === 'w' ? 'Weiß' : 'Schwarz');
export const other = (s: Side): Side => (s === 'w' ? 'b' : 'w');
export const sq = (s: string): string => s.slice(0, 2).toUpperCase();

/** 'Springer', 'Bauern' (Akkusativ/Dativ). */
export function noun(t: PieceType, c: Case = 'nom'): string {
  return c === 'nom' ? NOUN[t] : NOUN_WEAK[t] ?? NOUN[t];
}
/** 'der Springer', 'die Dame', 'dem Bauern'. */
export function the(t: PieceType, c: Case = 'nom'): string {
  return `${ARTICLE[c][isFeminine(t) ? 1 : 0]} ${noun(t, c)}`;
}
/** 'der Springer auf F3'. */
export function theOn(t: PieceType, square: string, c: Case = 'nom'): string {
  return `${the(t, c)} auf ${sq(square)}`;
}
/** 'einen Springer', 'eine Dame'. */
export function a(t: PieceType, c: Case = 'nom'): string {
  const art = isFeminine(t) ? { nom: 'eine', akk: 'eine', dat: 'einer' }[c] : { nom: 'ein', akk: 'einen', dat: 'einem' }[c];
  return `${art} ${noun(t, c)}`;
}
/** Aufzählung: 'A', 'A und B', 'A, B und C'. */
export function list(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} und ${items[items.length - 1]}`;
}
