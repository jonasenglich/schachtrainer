import { Chess } from 'chess.js';
import { toDisplaySan } from '../../chess/notation';
import type { Square } from '../../core/squares';
import { cap, list, other, sideName, sq, theOn } from '../german';
import { exchangeGain, play, withTurn } from '../position';
import type { MoveContext, Reason } from '../types';
import { discovered, fork, lineMotifs, overload, removesDefender } from './tactics/attacks';
import { kingSquare, outcome, replay, type Ply } from './tactics/line';
import { backRank, newMateThreat } from './tactics/mates';
import type { Motif, Scene } from './tactics/motif';

/** Höchstens so viele eigene Züge bis zum Matt gelten als „kurz“. */
const SHORT_MATE = 3;
/** Unter 60: explain.ts nennt es dann nicht als „Nachteil“ eines guten Zugs. */
const OLD_WEIGHT = 58;
const PLIES = 2 + 2 * SHORT_MATE;

/** Taktische Motive für den gespielten Zug (gut) und in der besten Antwort darauf (schlecht). */
export function tacticReasons(ctx: MoveContext): Reason[] {
  const line = replay(ctx.fen, [ctx.uci, ...ctx.pv], PLIES);
  if (line.length === 0) return [];
  return [...ownReasons(line), ...(line[1] ? replyReasons(line) : [])].sort((x, y) => y.weight - x.weight);
}

function ownReasons(line: Ply[]): Reason[] {
  const ply = line[0];
  const to = ply.move.to as Square;
  if (ply.mate) {
    const back = backRank(ply.after) !== null;
    return [{
      kind: back ? 'back-rank-mate' : 'checkmate', polarity: 'good', weight: 100, squares: mateSquares(ply),
      text: `${sideName(ply.side)} setzt mit ${san(ply)} matt${back ? `: ${backRankText(ply)}` : ''}.`,
      ...(back ? { term: 'grundreihenmatt' as const } : {}),
    }];
  }
  const out: Reason[] = [];
  const mate = shortMate(line, 0);
  if (mate) {
    out.push({
      kind: 'forced-mate', polarity: 'good', weight: 98, squares: [to, ...mateSquares(mate.ply)],
      text: `${sideName(ply.side)} erzwingt damit das Matt in ${moves(mate.count)}: ${mateLine(line, 1)}.`,
    });
  }
  for (const m of motifs(line, 0, mate !== null)) out.push(toReason(m, 'good', `${m.own}: ${m.body}.`));
  if (!mate && !line.some((p) => p.mate && p.side !== ply.side)) {
    const threat = newMateThreat(ply.fen, ply.after, ply.side, to);
    if (threat) {
      out.push({
        kind: 'mate-threat', polarity: 'good', weight: 55, squares: [threat.from, threat.to] as Square[],
        text: `${sideName(ply.side)} droht jetzt, mit ${toDisplaySan(threat.san)} matt zu setzen.`,
      });
    }
  }
  return out;
}

function replyReasons(line: Ply[]): Reason[] {
  const ply = line[1];
  const who = sideName(ply.side);
  const answer = `${who} antwortet ${san(ply)}`;
  const mate = shortMate(line, 1);
  if (mate) {
    const back = backRank(mate.ply.after) !== null;
    const opened = back && opensBackRank(line);
    const text = opened
      ? `${cap(theOn(line[0].move.piece, line[0].move.from))} gibt die Grundreihe frei, und ${who} setzt mit ${san(ply)} matt.`
      : ply.mate
        ? `${who} setzt mit ${san(ply)} sofort matt${back ? `: ${backRankText(ply)}` : ''}.`
        : `${answer} und erzwingt das Matt in ${moves(mate.count)}: ${mateLine(line, 2)}.`;
    return [{
      kind: opened ? 'opens-back-rank' : ply.mate ? 'allows-mate' : 'allows-forced-mate',
      polarity: 'bad', weight: ply.mate ? 100 : 98, text,
      squares: opened ? [line[0].move.from as Square, ...mateSquares(ply)] : mateSquares(mate.ply),
      ...(back ? { term: 'grundreihenmatt' as const } : {}),
    }];
  }
  const out = motifs(line, 1, false).map((m) => {
    // Eine bloße Fesselung ohne Materialgewinn spricht nur schwach gegen den Zug.
    const own = m.kind === 'pin' && m.weight < 70 ? 35 : m.weight;
    const weight = Math.min(own, wasThere(line, m.kind) ? OLD_WEIGHT : 100);
    return toReason({ ...m, weight }, 'bad', `${answer} ${m.reply}: ${m.body}.`);
  });
  if (!line.slice(2).some((p) => p.mate)) {
    const threat = newMateThreat(ply.fen, ply.after, ply.side, ply.move.to as Square);
    if (threat) {
      out.push({
        kind: 'mate-threat', polarity: 'bad', weight: 45, squares: [threat.from, threat.to] as Square[],
        text: `${answer} und droht, mit ${toDisplaySan(threat.san)} matt zu setzen.`,
      });
    }
  }
  return out;
}

/** Ging dieselbe Antwort mit demselben Motiv schon vor dem gespielten Zug? Dann hat er sie nur nicht verhindert. */
function wasThere([played, reply]: Ply[], kind: string): boolean {
  const { from, to, promotion } = reply.move;
  const c = withTurn(played.fen, reply.side);
  const old = c ? replay(c.fen(), [from + to + (promotion ?? '')], 1) : [];
  return old.length > 0 && motifs(old, 0, false).some((m) => m.kind === kind);
}

/** Alle Motive des Halbzugs `i`; bei erzwungenem Matt zählt nur noch das Doppelschach. */
function motifs(line: Ply[], i: number, mateFollows: boolean): Motif[] {
  const ply = line[i];
  const board = new Chess(ply.after);
  const enemy = other(ply.side);
  const s: Scene = {
    ply, next: line.slice(i + 1), out: outcome(line, i), before: new Chess(ply.fen), board, side: ply.side, enemy,
    from: ply.move.from as Square, to: ply.move.to as Square, enemyKing: kingSquare(board, enemy),
    safe: exchangeGain(ply.after, ply.move.to as Square, enemy) === 0,
  };
  const disc = discovered(s);
  if (mateFollows) return disc?.kind === 'double-check' ? [disc] : [];
  // Greift die abziehende Figur dabei selbst etwas an, sagt das schon das Abzugsschach.
  const double = disc?.kind === 'discovered-check' ? null : fork(s);
  return [disc, double, ...lineMotifs(s), removesDefender(s), overload(s)].filter((m) => m !== null);
}

function toReason(m: Motif, polarity: Reason['polarity'], text: string): Reason {
  return {
    kind: m.kind, polarity, weight: m.weight, text, squares: [...new Set(m.squares)],
    ...(m.term ? { term: m.term } : {}), ...(m.minLevel ? { minLevel: m.minLevel } : {}),
  };
}

const san = (p: Ply): string => toDisplaySan(p.move.san);
const moves = (n: number): string => (n === 1 ? 'einem weiteren Zug' : `${n} weiteren Zügen`);
const mateSquares = (p: Ply): Square[] => [p.move.to as Square, kingSquare(new Chess(p.after), other(p.side))];

function backRankText(p: Ply): string {
  const { king, blocked, covered } = backRank(p.after)!;
  const rest = covered.length ? ` und ${list(covered.map(sq))} angegriffen ${covered.length > 1 ? 'sind' : 'ist'}` : '';
  return `Der König auf ${sq(king)} kommt nicht von der Grundreihe weg, weil eigene Figuren auf ${list(blocked.map(sq))} im Weg stehen${rest}`;
}

/** Endet die Variante nach Halbzug `i` in einem kurzen Matt für dessen Seite? `count`: weitere eigene Züge. */
function shortMate(line: Ply[], i: number): { ply: Ply; count: number } | null {
  const at = line.findIndex((p, k) => k >= i && p.mate && p.side === line[i].side);
  return at < 0 || (at - i) / 2 > SHORT_MATE ? null : { ply: line[at], count: (at - i) / 2 };
}

/** Züge ab Halbzug `from` bis zum Matt, z. B. 'KH8, dann DG7#'. */
function mateLine(line: Ply[], from: number): string {
  const end = line.findIndex((p) => p.mate);
  const parts = line.slice(from, end + 1).map(san);
  return parts.length === 2 ? `Nach ${parts[0]} folgt ${parts[1]}` : `Zum Beispiel ${list(parts)}`;
}

/** Der weggezogene Turm (oder die Dame) hätte das Grundreihenmatt vorher verhindert. */
function opensBackRank(line: Ply[]): boolean {
  const { move, side, fen } = line[0];
  const home = side === 'w' ? '1' : '8';
  if (!line[1].mate || !['r', 'q'].includes(move.piece) || move.from[1] !== home || move.to[1] === home) return false;
  const c = withTurn(fen, other(side));
  if (!c) return false;
  const m = play(c, line[1].move.from + line[1].move.to + (line[1].move.promotion ?? ''));
  return !m || !m.san.endsWith('#');
}
