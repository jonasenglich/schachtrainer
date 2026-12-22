import { Chess } from 'chess.js';
import { loadJson, saveJson } from '../storage/store';

/** Wiederholung nach Lernkurve je Karte (Stellung → erwarteter Zug). */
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
 * Stellung ohne Zugzähler. Das En-passant-Feld zählt nur, wenn dort geschlagen werden kann,
 * sonst wäre dieselbe Stellung je nach Zugfolge verschieden.
 */
export function positionKey(fen: string): string {
  const f = fen.trim().split(/\s+/).slice(0, 4);
  if (f.length === 4 && f[3] !== '-' && !enPassantPossible(`${f.join(' ')} 0 1`)) f[3] = '-';
  return f.join(' ');
}

/**
 * Karte = Stellung → erwarteter Zug (UCI). Gemeinsame Zugfolgen zählen so nur einmal, aber verschiedene
 * Eröffnungen aus derselben Stellung (1. E4 und 1. D4) kommen sich nicht in die Quere.
 */
export const cardKey = (fen: string, expected: string): string => `${positionKey(fen)} ${expected}`;

/**
 * Trägt eine Antwort ein. Richtig: eine Box höher, aber nur wenn die Karte fällig war – sonst wäre eine
 * Stellung nach drei Durchgängen am Stück „gelernt“. Falsch: zurück auf höchstens Box 1, sofort fällig.
 */
export function recordAnswer(fen: string, expected: string, correct: boolean, now: number = Date.now()): void {
  const all = loadProgress();
  const key = cardKey(fen, expected);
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

/** Anteil 0…1 der gelernten Karten (Box ≥ 3) unter den angegebenen; doppelte zählen einmal. */
export function learnedShare(
  cards: { fen: string; expected: string }[], progress: Record<string, CardState> = loadProgress(),
): number {
  const keys = new Set(cards.map((c) => cardKey(c.fen, c.expected)));
  if (keys.size === 0) return 0;
  let learned = 0;
  for (const k of keys) if ((progress[k]?.box ?? 0) >= LEARNED_BOX) learned++;
  return learned / keys.size;
}
