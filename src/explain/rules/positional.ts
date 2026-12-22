import { Chess, type Move, type Square as CSquare } from 'chess.js';
import { toDisplaySan } from '../../chess/notation';
import { fileIndex, isLightSquare, rankIndex, squareAt, type Square } from '../../core/squares';
import { cap, other, sideName, sq, the, theOn } from '../german';
import { VALUE, exchangeGain, play, withTurn } from '../position';
import type { MoveContext, PieceType, Reason, Side } from '../types';
import { isOpening } from './opening';
import { lostInLine } from './pvFate';

interface Facts {
  ctx: MoveContext;
  move: Move;
  before: Chess;
  after: Chess;
  me: Side;
  opp: Side;
  from: Square;
  to: Square;
  type: PieceType;
  loose: boolean;
  /** Antwort aus der Hauptvariante, wenn sie auf dem Zielfeld zurückschlägt. */
  recapture: { move: Move; board: Chess } | null;
  /** Stellung nach den ersten Zügen der Hauptvariante: Was dort weg ist, war nur vorübergehend. */
  later: Chess;
  /** Ein gegnerischer Bauer kann auf dem Zielfeld schlagen: Bauernbild noch nicht fest. */
  pawnCanTake: boolean;
}

const adj = (s: Side): string => (s === 'w' ? 'weiße' : 'schwarze');
const fileName = (file: number): string => `${'ABCDEFGH'[file]}-Linie`;
const relRank = (s: Square, side: Side): number => (side === 'w' ? rankIndex(s) + 1 : 8 - rankIndex(s));

function squaresOf(c: Chess, type: PieceType, side: Side): Square[] {
  return c.findPiece({ type, color: side }) as Square[];
}
const pawns = (c: Chess, side: Side): Square[] => squaresOf(c, 'p', side);

export function isPassed(c: Chess, s: Square, side: Side): boolean {
  const ahead = (p: Square): boolean => relRank(p, side) > relRank(s, side);
  return !pawns(c, other(side)).some((p) => Math.abs(fileIndex(p) - fileIndex(s)) <= 1 && ahead(p))
    && !pawns(c, side).some((p) => fileIndex(p) === fileIndex(s) && ahead(p));
}
const isIsolated = (c: Chess, s: Square, side: Side): boolean =>
  !pawns(c, side).some((p) => Math.abs(fileIndex(p) - fileIndex(s)) === 1);

/** 2 = offen (kein Bauer), 1 = halboffen (kein eigener Bauer), 0 = zu. */
function openness(c: Chess, file: number, side: Side): number {
  const on = (s: Side): boolean => pawns(c, s).some((p) => fileIndex(p) === file);
  return on(side) ? 0 : on(other(side)) ? 1 : 2;
}

/** Freie Felder vor der Figur auf ihrer Linie und die erste Figur, die dort im Weg steht. */
function lookAhead(c: Chess, s: Square, side: Side): { free: number; hit: Square | null } {
  const step = side === 'w' ? 1 : -1;
  let free = 0;
  for (let r = rankIndex(s) + step; r >= 0 && r <= 7; r += step) {
    const t = squareAt(fileIndex(s), r);
    if (c.get(t as CSquare)) return { free, hit: t };
    free++;
  }
  return { free, hit: null };
}

function rookOnFile(f: Facts): Reason | null {
  if (f.type !== 'r' || f.loose || f.from[0] === f.to[0]) return null;
  const file = fileIndex(f.to);
  const now = openness(f.after, file, f.me);
  if (now <= openness(f.before, fileIndex(f.from), f.me)) return null;
  const { free, hit } = lookAhead(f.after, f.to, f.me);
  if (free < 2) return null;
  const target = hit ? f.after.get(hit as CSquare) : undefined;
  const pawn = hit && target?.type === 'p' && target.color === f.opp ? hit : null;
  return {
    kind: 'rook-file', polarity: 'good', weight: now === 2 ? 28 : 24, term: 'offene-linie', squares: pawn ? [f.to, pawn] : [f.to],
    text: now === 2
      ? `Der Turm kommt auf die offene ${fileName(file)}: Dort steht kein Bauer im Weg.`
      : `Der Turm kommt auf die halboffene ${fileName(file)}: Dort steht kein eigener Bauer im Weg`
        + (pawn ? `, und er greift den Bauern auf ${sq(pawn)} an.` : '.'),
  };
}

function opensFile(f: Facts): Reason | null {
  if (f.type !== 'p' || f.from[0] === f.to[0]) return null;
  const file = fileIndex(f.from);
  const now = openness(f.after, file, f.me);
  if (now === 0) return null;
  const rook = squaresOf(f.after, 'r', f.me).find((r) => {
    const free = lookAhead(f.after, r, f.me).free;
    return fileIndex(r) === file && free >= 4 && free - lookAhead(f.before, r, f.me).free >= 2;
  });
  if (!rook) return null;
  return {
    kind: 'opens-file', polarity: 'good', weight: 24, term: 'offene-linie', squares: [rook],
    text: `Die ${fileName(file)} wird frei für den Turm auf ${sq(rook)}: Dort steht ${now === 2 ? 'kein' : 'kein eigener'} Bauer mehr im Weg.`,
  };
}

function passedPawn(f: Facts): Reason | null {
  if (f.move.promotion || f.pawnCanTake) return null;
  const mine = pawns(f.after, f.me).filter((s) => isPassed(f.after, s, f.me) && exchangeGain(f.ctx.fenAfter, s, f.opp) === 0
    && !lostInLine(f.ctx, s, 8));
  if (f.type === 'p' && !f.move.captured && isPassed(f.before, f.from, f.me)) {
    if (!mine.includes(f.to)) return null;
    const left = 8 - relRank(f.to, f.me);
    return {
      kind: 'passed-pawn-advance', polarity: 'good', weight: left <= 2 ? 30 : 24, term: 'freibauer', squares: [f.to],
      text: `Der Freibauer rückt vor. Bis zur Umwandlung ${left === 1 ? 'fehlt ihm nur noch ein Feld' : `fehlen ihm noch ${left} Felder`}.`,
    };
  }
  // Solange noch entwickelt wird, ist ein Freibauer nie der eigentliche Grund
  if (isOpening(f.before)) return null;
  const fresh = mine.filter((s) => !isPassed(f.before, s === f.to && f.type === 'p' ? f.from : s, f.me))
    .sort((x, y) => relRank(y, f.me) - relRank(x, f.me))[0];
  if (!fresh || !pawns(f.later, f.me).some((s) => s[0] === fresh[0] && isPassed(f.later, s, f.me))) return null;
  return {
    kind: 'passed-pawn', polarity: 'good', weight: 28, term: 'freibauer', squares: [fresh],
    text: `Der Bauer auf ${sq(fresh)} ist jetzt ein Freibauer: Vor ihm steht auf seiner Linie und den Linien daneben kein gegnerischer Bauer mehr.`,
  };
}

/** Linien, auf denen `side` mindestens zwei Bauern hat. */
function doubledFiles(c: Chess, side: Side): Map<number, number> {
  const n = new Map<number, number>();
  for (const p of pawns(c, side)) n.set(fileIndex(p), (n.get(fileIndex(p)) ?? 0) + 1);
  return new Map([...n].filter(([, k]) => k >= 2));
}
function newDoubled(before: Chess, after: Chess, side: Side): number | null {
  const old = doubledFiles(before, side);
  return [...doubledFiles(after, side)].find(([file, k]) => k > (old.get(file) ?? 1))?.[0] ?? null;
}
/** Neuer Einzelbauer; Freibauern zählen nicht, dort überwiegt der Vorteil. */
function newIsolated(before: Chess, after: Chess, side: Side, moved: Move | null): Square | null {
  return pawns(after, side).find((s) => isIsolated(after, s, side) && !isPassed(after, s, side)
    && !isIsolated(before, moved?.piece === 'p' && moved.to === s ? moved.from : s, side)) ?? null;
}

function structure(f: Facts): Reason[] {
  const out: Reason[] = [];
  const add = (kind: string, polarity: 'good' | 'bad', weight: number, term: 'doppelbauer' | 'isolani', squares: Square[], text: string): void => {
    out.push({ kind, polarity, weight, term, squares, text, minLevel: 'fortgeschritten' });
  };
  const onFile = (c: Chess, side: Side, file: number): Square[] => pawns(c, side).filter((p) => fileIndex(p) === file);
  const staysDoubled = (side: Side, file: number): boolean => onFile(f.later, side, file).length >= 2;
  const staysAlone = (side: Side, s: Square): boolean => pawns(f.later, side).includes(s) && isIsolated(f.later, s, side);
  const beside = (s: Square): string => ('ah'.includes(s[0]) ? 'der Linie' : 'den Linien');

  if (!f.recapture && !f.loose) {
    const own = newDoubled(f.before, f.after, f.me);
    if (own !== null && staysDoubled(f.me, own)) {
      add('own-doubled', 'bad', 16, 'doppelbauer', onFile(f.after, f.me, own),
        `${sideName(f.me)} hat jetzt einen Doppelbauern auf der ${fileName(own)}: Diese Bauern können sich nicht gegenseitig decken.`);
    }
    const lone = newIsolated(f.before, f.after, f.me, f.move);
    if (lone && staysAlone(f.me, lone)) {
      add('own-isolated', 'bad', 14, 'isolani', [lone],
        `Der Bauer auf ${sq(lone)} ist jetzt isoliert: Auf ${beside(lone)} daneben steht kein eigener Bauer, der ihn decken könnte.`);
    }
  }
  // Beim Gegner: entweder sofort oder nach dem Zurückschlagen aus der Hauptvariante
  const byPawn = f.recapture?.move.piece === 'p';
  if (f.recapture ? !byPawn : f.pawnCanTake) return out;
  // Nach dem Zurückschlagen zählt nur ein fairer Abtausch, kein Opfer
  if (f.recapture && (!f.move.captured || VALUE[f.move.captured] < VALUE[f.type])) return out;
  const board = f.recapture?.board ?? f.after;
  const lead = f.recapture ? `Nach ${toDisplaySan(f.recapture.move.san)} hat` : 'Jetzt hat';
  const doubled = newDoubled(f.before, board, f.opp);
  if (doubled !== null && staysDoubled(f.opp, doubled)) {
    add('opp-doubled', 'good', 20, 'doppelbauer', onFile(board, f.opp, doubled),
      `${lead} ${sideName(f.opp)} einen Doppelbauern auf der ${fileName(doubled)}: Diese Bauern können sich nicht gegenseitig decken.`);
  }
  const lone = newIsolated(f.before, board, f.opp, f.recapture?.move ?? null);
  if (lone && staysAlone(f.opp, lone)) {
    add('opp-isolated', 'good', 18, 'isolani', [lone],
      `${lead} ${sideName(f.opp)} einen isolierten Bauern auf ${sq(lone)}: Kein Bauer daneben kann ihn decken.`);
  }
  return out;
}

/** König steht rochiert (G/H oder A–C auf der Grundreihe): Linie des mittleren Schutzbauern, sonst null. */
function shieldFile(c: Chess, side: Side): number | null {
  const k = squaresOf(c, 'k', side)[0];
  if (!k || relRank(k, side) !== 1) return null;
  const file = fileIndex(k);
  return file >= 6 ? 6 : file <= 2 ? 1 : null;
}
const canAttack = (c: Chess, side: Side): boolean => squaresOf(c, 'q', side).length > 0
  && (['r', 'b', 'n'] as const).reduce((n, t) => n + squaresOf(c, t, side).length, 0) >= 2;

function kingShield(f: Facts): Reason | null {
  const own = shieldFile(f.after, f.me);
  if (f.type === 'p' && own !== null && !f.after.isCheck() && canAttack(f.after, f.opp)
    && fileIndex(f.from) === own && relRank(f.from, f.me) <= 3 && (f.move.captured || relRank(f.to, f.me) >= 4)) {
    return {
      kind: 'king-shield', polarity: 'bad', weight: 28, squares: [f.to, squaresOf(f.after, 'k', f.me)[0]],
      text: `Der Bauer verlässt den Platz vor dem eigenen König. Der König hat dadurch weniger Schutz.`,
    };
  }
  const theirs = shieldFile(f.after, f.opp);
  if (theirs === null || !canAttack(f.after, f.me)) return null;
  const king = squaresOf(f.after, 'k', f.opp)[0];
  const back = f.recapture?.move;
  if (back?.piece === 'p' && fileIndex(back.from) === theirs && relRank(back.from, f.opp) === 2) {
    return {
      kind: 'opp-king-shield', polarity: 'good', weight: 26, squares: [back.from, king],
      text: `Nach ${toDisplaySan(back.san)} fehlt der Bauer auf ${sq(back.from)} vor dem ${adj(f.opp)}n König, und der König hat weniger Schutz.`,
    };
  }
  if (f.move.captured === 'p' && !f.loose && !f.recapture && Math.abs(fileIndex(f.to) - theirs) <= 1 && relRank(f.to, f.opp) <= 3) {
    return {
      kind: 'opp-king-shield', polarity: 'good', weight: 26, squares: [f.to, king],
      text: `Der Bauer auf ${sq(f.to)} fehlt jetzt vor dem ${adj(f.opp)}n König, und der König hat weniger Schutz.`,
    };
  }
  return null;
}

/** Legale Züge der Figur auf `s`; null, wenn die Gegenseite gerade im Schach steht. */
const mobility = (fen: string, s: Square, side: Side): number | null =>
  withTurn(fen, side)?.moves({ square: s as CSquare, verbose: true }).length ?? null;

const HOME: Record<Side, readonly string[]> = { w: ['b1', 'g1', 'c1', 'f1', 'a1', 'h1'], b: ['b8', 'g8', 'c8', 'f8', 'a8', 'h8'] };
const BIG: Partial<Record<PieceType, number>> = { n: 4, b: 6, r: 6 };

function activity(f: Facts): Reason | null {
  const big = BIG[f.type];
  if (!big || f.move.captured || f.loose || f.before.isCheck()) return null;
  const was = mobility(f.ctx.fen, f.from, f.me);
  const now = mobility(f.ctx.fenAfter, f.to, f.me);
  if (was === null || now === null) return null;
  // Die erste Entwicklung erklären schon die Eröffnungsregeln
  if (now - was >= big && !HOME[f.me].includes(f.from)) {
    return {
      kind: 'active-piece', polarity: 'good', weight: 20, squares: [f.to], minLevel: 'fortgeschritten',
      text: `${cap(theOn(f.type, f.to))} steht jetzt aktiver: Er hat dort ${now} mögliche Züge, vorher ${was === 1 ? 'war es einer' : `waren es ${was}`}.`,
    };
  }
  if (was - now >= big && !f.before.attackers(f.from as CSquare, f.opp).length) {
    return {
      kind: 'passive-piece', polarity: 'bad', weight: 18, squares: [f.to], minLevel: 'fortgeschritten',
      text: `${cap(theOn(f.type, f.to))} steht jetzt passiver: Er hat dort nur ${now === 1 ? 'einen möglichen Zug' : `${now} mögliche Züge`}, vorher waren es ${was}.`,
    };
  }
  return null;
}

function outpost(f: Facts): Reason | null {
  const rank = relRank(f.to, f.me);
  if (f.type !== 'n' || f.loose || f.recapture || (rank !== 5 && rank !== 6)) return null;
  const guard = f.after.attackers(f.to as CSquare, f.me).find((s) => f.after.get(s)?.type === 'p');
  const chased = pawns(f.after, f.opp).some((p) => Math.abs(fileIndex(p) - fileIndex(f.to)) === 1 && relRank(p, f.me) > rank);
  if (!guard || chased) return null;
  return {
    kind: 'outpost', polarity: 'good', weight: 24, squares: [f.to, guard], minLevel: 'stark',
    text: `Der Springer steht auf ${sq(f.to)} sehr fest: Der Bauer auf ${sq(guard)} deckt ihn, und auf den Linien daneben kann ihn kein Bauer vertreiben.`,
  };
}

function badBishop(f: Facts): Reason | null {
  if (f.type !== 'p' || f.move.captured || f.before.isCheck()) return null;
  for (const b of squaresOf(f.after, 'b', f.me)) {
    if (HOME[f.me].includes(b)) continue;
    const blockers = pawns(f.after, f.me).filter((p) => isLightSquare(p) === isLightSquare(b));
    const was = mobility(f.ctx.fen, b, f.me);
    const now = mobility(f.ctx.fenAfter, b, f.me);
    if (was === null || now === null || !blockers.includes(f.to) || blockers.length < 4 || was - now < 2 || now > 2) continue;
    return {
      kind: 'bad-bishop', polarity: 'bad', weight: 18, squares: [b, f.to], minLevel: 'stark',
      text: `Der eigene Läufer auf ${sq(b)} wird eingeengt: ${blockers.length} eigene Bauern stehen auf seiner Feldfarbe, und er hat `
        + `${now === 0 ? 'keinen Zug mehr' : now === 1 ? 'nur noch einen Zug' : 'nur noch 2 Züge'}.`,
    };
  }
  return null;
}

/** Stellungsmerkmale – nur, wenn der Zug sie verändert. */
export function positionalReasons(ctx: MoveContext): Reason[] {
  const before = new Chess(ctx.fen);
  const after = new Chess(ctx.fen);
  const move = play(after, ctx.uci);
  if (!move || after.isGameOver()) return [];
  const opp = other(ctx.mover);
  const board = new Chess(ctx.fenAfter);
  const reply = ctx.pv[0] ? play(board, ctx.pv[0]) : null;
  const later = new Chess(ctx.fenAfter);
  for (const uci of ctx.pv.slice(0, 4)) if (!play(later, uci)) break;
  const f: Facts = {
    ctx, move, before, after, me: ctx.mover, opp, from: move.from, to: move.to, type: move.piece,
    loose: exchangeGain(ctx.fenAfter, move.to, opp) > 0,
    recapture: reply?.captured && reply.to === move.to ? { move: reply, board } : null,
    later,
    pawnCanTake: after.moves({ verbose: true }).some((m) => m.piece === 'p' && m.to === move.to && !!m.captured),
  };
  return [rookOnFile(f), opensFile(f), passedPawn(f), ...structure(f), kingShield(f), activity(f), outpost(f), badBishop(f)]
    .filter((r): r is Reason => r !== null).sort((x, y) => y.weight - x.weight);
}
