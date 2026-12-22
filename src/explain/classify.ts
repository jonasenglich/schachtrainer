import { Chess } from 'chess.js';
import { whiteShare } from '../engine/evalText';
import type { Score } from '../engine/uci';
import { play } from './position';
import type { Category, PositionAnalysis, Special, Verdict } from './types';

export const BEST_BELOW = 0.5;
export const INACCURACY_FROM = 5;
export const MISTAKE_FROM = 10;
export const BLUNDER_FROM = 15;
const ONLY_MOVE_GAP = 15;
/** Darunter gilt die Stellung als schon verloren (etwa −3,8). */
const LOST_BELOW = 20;
/** Ab hier steht die ziehende Seite auch ohne das verpasste Matt klar auf Gewinn (etwa +4,7 bzw. +3). */
const STILL_WON_FROM = 85;
const STILL_BETTER_FROM = 75;

/** Gewinnchance 0…100 für die Seite, aus deren Sicht `s` angegeben ist. `mate 0` heißt: selbst matt. */
export function winChance(s: Score): number {
  return s.kind === 'mate' ? (s.value > 0 ? 100 : 0) : whiteShare(s);
}

const flip = (s: Score): Score => ({ kind: s.kind, value: s.value === 0 ? 0 : -s.value });

/** Bewertung nach dem Zug, Sicht der ziehenden Seite; notfalls aus der Linie vor dem Zug. null = unbekannt. */
export function scoreAfter(before: PositionAnalysis, uci: string, after: PositionAnalysis | null): Score | null {
  if (after?.lines[0]) return flip(after.lines[0].score);
  return before.lines.find((l) => l.pv[0] === uci)?.score ?? null;
}

function byLoss(loss: number): Category {
  if (loss >= BLUNDER_FROM) return 'blunder';
  if (loss >= MISTAKE_FROM) return 'mistake';
  if (loss >= INACCURACY_FROM) return 'inaccuracy';
  return loss < BEST_BELOW ? 'best' : 'good';
}

/** Stuft einen Zug ein. `after` null = die Partie ist nach dem Zug zu Ende (Matt oder Remis). */
export function classify(before: PositionAnalysis, uci: string, after: PositionAnalysis | null): Verdict {
  const c = new Chess(before.fen);
  const forced = c.moves().length === 1;
  const mates = play(c, uci) !== null && c.isCheckmate();
  const first = before.lines[0]?.score ?? null;
  if (mates) {
    return { category: 'best', special: 'checkmate', loss: 0, winBefore: first ? winChance(first) : 100, winAfter: 100 };
  }

  const then: Score | null = after ? scoreAfter(before, uci, after) : { kind: 'cp', value: 0 };
  const winBefore = first ? winChance(first) : then ? winChance(then) : 50;
  const winAfter = then ? winChance(then) : winBefore;
  const top = before.lines[0]?.pv[0] === uci;
  // Beim Zug der KI selbst wäre jeder Unterschied nur Rechenrauschen.
  if (forced || top) {
    const second = before.lines[1];
    const only = !forced && second !== undefined && winBefore >= LOST_BELOW
      && winBefore - winChance(second.score) >= ONLY_MOVE_GAP;
    return { category: 'best', special: forced ? 'forced' : only ? 'only-move' : null, loss: 0, winBefore, winAfter };
  }

  const loss = Math.max(0, winBefore - winAfter);
  let category = byLoss(loss);
  let special: Special | null = null;
  const mateBefore = first?.kind === 'mate' ? first.value : null;
  const mateAfter = then?.kind === 'mate' ? then.value : null;
  const hadMate = mateBefore !== null && mateBefore > 0;
  const wasMated = mateBefore !== null && mateBefore <= 0;
  if (mateAfter !== null && mateAfter <= 0) {
    if (!wasMated) special = 'allowed-mate';
    // Schneller matt als nötig: nicht „bester Zug“.
    if (category === 'best' && (!wasMated || mateAfter > mateBefore)) category = 'good';
  } else if (hadMate && mateAfter === null && then) {
    special = 'missed-mate';
    if (winAfter >= STILL_WON_FROM && loss >= INACCURACY_FROM) category = 'inaccuracy';
    else if (winAfter >= STILL_BETTER_FROM && category === 'blunder') category = 'mistake';
    else if (category === 'best') category = 'good';
  } else if (hadMate && mateAfter !== null && mateAfter > mateBefore - 1 && category === 'best') {
    category = 'good'; // gewinnt auch, aber langsamer
  }
  return { category, special, loss, winBefore, winAfter };
}
