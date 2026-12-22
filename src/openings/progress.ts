import { Chess } from 'chess.js';
import { loadJson, saveJson } from '../storage/store';

/** Wiederholung nach Lernkurve je Stellung (Stellung → erwarteter Zug). */
export interface CardState { box: number; due: number; seen: number; misses: number }

const KEY = 'schach.openings.progress';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Abstand bis zur nächsten Wiederholung je Box. Box 0 (falsch beantwortet) ist sofort wieder fällig. */
export const INTERVALS: readonly number[] = [0, 10 * MINUTE, DAY, 3 * DAY, 7 * DAY, 21 * DAY, 60 * DAY];
export const MAX_BOX = INTERVALS.length - 1;
export const LEARNED_BOX = 3;

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Lädt alle Karten; beschädigte Einträge fallen einzeln weg. */
export function loadProgress(): Record<string, CardState> {
  const raw = loadJson<unknown>(KEY, {});
  const out: Record<string, CardState> = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  for (const [key, v] of Object.entries(raw)) {
    const c = v as Partial<CardState> | null;
    if (typeof c !== 'object' || c === null) continue;
    if (!isCount(c.box) || !isCount(c.due) || !isCount(c.seen) || !isCount(c.misses)) continue;
    out[key] = { box: Math.min(MAX_BOX, Math.floor(c.box)), due: c.due, seen: c.seen, misses: c.misses };
  }
  return out;
}

/** Kann in dieser Stellung wirklich en passant geschlagen werden? */
function enPassantPossible(fen: string): boolean {
  try {
    return new Chess(fen).moves({ verbose: true }).some((m) => m.isEnPassant());
  } catch {
    return false;
  }
}

/**
 * Schlüssel: FEN ohne Zugzähler. Das En-passant-Feld zählt nur, wenn dort geschlagen werden kann,
 * sonst bekäme dieselbe Stellung je nach Zugfolge zwei Karten.
 */
export function cardKey(fen: string): string {
  const f = fen.trim().split(/\s+/).slice(0, 4);
  if (f.length === 4 && f[3] !== '-' && !enPassantPossible(`${f.join(' ')} 0 1`)) f[3] = '-';
  return f.join(' ');
}

/**
 * Trägt eine Antwort ein. Richtig: eine Box höher, aber nur wenn die Karte fällig war – sonst wäre eine
 * Stellung nach drei Durchgängen am Stück „gelernt“. Falsch: zurück auf höchstens Box 1, sofort fällig.
 */
export function recordAnswer(fen: string, correct: boolean, now: number = Date.now()): void {
  const all = loadProgress();
  const key = cardKey(fen);
  const old = all[key] ?? { box: 0, due: 0, seen: 0, misses: 0 };
  const card: CardState = { ...old, seen: old.seen + 1 };
  if (!correct) {
    card.box = Math.max(0, Math.min(old.box - 1, 1));
    card.due = now;
    card.misses = old.misses + 1;
  } else if (old.due <= now) {
    card.box = Math.min(MAX_BOX, old.box + 1);
    card.due = now + INTERVALS[card.box];
  }
  all[key] = card;
  saveJson(KEY, all);
}

/** Anteil 0…1 der gelernten Stellungen (Box ≥ 3) unter den angegebenen. */
export function learnedShare(fens: string[]): number {
  const keys = new Set(fens.map(cardKey));
  if (keys.size === 0) return 0;
  const all = loadProgress();
  let learned = 0;
  for (const k of keys) if ((all[k]?.box ?? 0) >= LEARNED_BOX) learned++;
  return learned / keys.size;
}
