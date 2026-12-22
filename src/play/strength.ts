import { Chess } from 'chess.js';
import type { EngineClient, EngineLine, SearchLimits } from '../engine/engineClient';

export interface Strength { id: number; name: string; hint: string }

/** Menschliche Fehler für die unteren Stufen, in Hundertstel Bauern gemessen am besten Zug. */
export interface Weakness {
  /** Streuung: je größer, desto öfter kommt ein schlechterer Zug. */
  spread: number;
  /** Schlechter als das wird nie gewählt (solange nicht gepatzt wird). */
  maxLoss: number;
  /** Wahrscheinlichkeit eines Patzers und wie viel er höchstens kostet. */
  slip: number;
  slipLoss: number;
  /** Wahrscheinlichkeit, ein Matt in einem Zug zu sehen. */
  seesMate: number;
}

interface Level extends Strength {
  limits: SearchLimits;
  weakness?: Weakness;
}

/** Bewertet alle legalen Züge; bei kleiner Tiefe kostet das nur Millisekunden. */
const ALL_MOVES = 256;

/**
 * Stufe 5 bis 7: Stockfish wählt seinen Zug bei UCI_Elo schon in einer festen, kleinen Tiefe (≤ 13);
 * tiefer zu rechnen kostet nur Zeit.
 */
const LEVELS: Level[] = [
  {
    id: 1, name: 'Anfänger', hint: 'Lässt oft Figuren stehen und übersieht vieles.',
    limits: { depth: 2, movetime: 300, multiPv: ALL_MOVES },
    weakness: { spread: 150, maxLoss: 500, slip: 0.35, slipLoss: 950, seesMate: 0.5 },
  },
  {
    id: 2, name: 'Einsteiger', hint: 'Kennt die Grundregeln, verliert aber noch oft Material.',
    limits: { depth: 3, movetime: 300, multiPv: ALL_MOVES },
    weakness: { spread: 100, maxLoss: 400, slip: 0.22, slipLoss: 700, seesMate: 0.8 },
  },
  {
    id: 3, name: 'Gelegenheitsspieler', hint: 'Spielt vernünftig, patzt aber ab und zu.',
    limits: { depth: 4, movetime: 300, multiPv: ALL_MOVES },
    weakness: { spread: 70, maxLoss: 280, slip: 0.13, slipLoss: 500, seesMate: 1 },
  },
  {
    id: 4, name: 'Hobbyspieler', hint: 'Macht kleine Fehler und nutzt deine großen aus.',
    limits: { depth: 5, movetime: 400, multiPv: ALL_MOVES },
    weakness: { spread: 55, maxLoss: 220, slip: 0.09, slipLoss: 350, seesMate: 1 },
  },
  {
    id: 5, name: 'Fortgeschritten', hint: 'Übersieht wenig und bestraft einfache Fehler.',
    limits: { depth: 6, movetime: 500, elo: 2050 },
  },
  {
    id: 6, name: 'Vereinsspieler', hint: 'Rechnet mehrere Züge voraus, Geschenke sind selten.',
    limits: { depth: 8, movetime: 600, elo: 2500 },
  },
  {
    id: 7, name: 'Meister', hint: 'Sehr stark, schon kleine Ungenauigkeiten tun weh.',
    limits: { depth: 13, movetime: 800, elo: 2950 },
  },
  {
    id: 8, name: 'Maximal', hint: 'Volle Stärke der KI, für Menschen kaum zu schlagen.',
    limits: { movetime: 1000, multiPv: 1 },
  },
];

/** 8 Stufen von „Anfänger“ bis „Maximal“. */
export const STRENGTHS: Strength[] = LEVELS.map(({ id, name, hint }) => ({ id, name, hint }));

/** Eine Zahl für alle Bewertungen; Matt zählt mehr als jedes Material, ein schnelleres mehr als ein spätes. */
function points({ score }: EngineLine): number {
  if (score.kind === 'cp') return score.value;
  return score.value > 0 ? 10_000 - 10 * score.value : -10_000 - 10 * score.value;
}

/** Wählt wie ein Mensch der Stufe `w` aus den bewerteten Zügen; null ohne Züge. */
export function pickMove(lines: EngineLine[], w: Weakness, rng: () => number): string | null {
  // Bei abgelaufener Zeit können Linien aus zwei Tiefen gemischt sein: jeden Zug nur einmal zählen.
  const moves = new Map<string, number>();
  for (const l of lines) if (l.pv.length && !moves.has(l.pv[0])) moves.set(l.pv[0], points(l));
  if (moves.size === 0) return null;

  const mate = lines.find(l => l.pv.length && l.score.kind === 'mate' && l.score.value === 1);
  if (mate) {
    if (rng() < w.seesMate) return mate.pv[0];
    if (moves.size > 1) moves.delete(mate.pv[0]);
  }

  const best = Math.max(...moves.values());
  const slips = rng() < w.slip;
  const limit = slips ? w.slipLoss : w.maxLoss;
  const pool = [...moves]
    .map(([uci, p]) => ({ uci, loss: best - p }))
    .filter(m => m.loss <= limit)
    .map(m => ({ uci: m.uci, weight: slips ? 1 : Math.exp(-m.loss / w.spread) }));
  let r = rng() * pool.reduce((sum, m) => sum + m.weight, 0);
  for (const m of pool) if ((r -= m.weight) < 0) return m.uci;
  return pool[pool.length - 1].uci;
}

/**
 * Zug der KI in der gewählten Stärke (UCI). null, wenn abgelöst, gestoppt oder beendet oder wenn kein
 * Zug möglich ist. Lehnt ab, wenn die Engine ausfällt.
 */
export async function chooseEngineMove(
  engine: EngineClient, fen: string, strengthId: number, rng: () => number = Math.random,
): Promise<string | null> {
  const legal = new Chess(fen).moves({ verbose: true }).map(m => m.lan);
  if (legal.length === 0) return null;
  const level = LEVELS.find(l => l.id === strengthId) ?? LEVELS[0];

  let result;
  try {
    await engine.init();
    result = await engine.search(fen, level.limits);
  } catch (err) {
    if (engine.isDisposed) return null;
    throw err;
  }
  if (!result || result.stopped) return null;

  const wanted = level.weakness ? pickMove(result.lines, level.weakness, rng) : result.best;
  for (const uci of [wanted, result.best, result.lines[0]?.pv[0]]) {
    if (uci && legal.includes(uci)) return uci;
  }
  return legal[Math.min(legal.length - 1, Math.floor(rng() * legal.length))];
}
