import { Chess, type Move, type Square as CSquare } from 'chess.js';
import { toDisplaySan } from '../../chess/notation';
import { ALL_SQUARES, fileIndex, rankIndex, squareAt, type Square } from '../../core/squares';
import { cap, list, other, sideName, sq, the, theOn } from '../german';
import { VALUE, exchangeGain, hanging, play, withTurn } from '../position';
import type { MoveContext, PieceType, Reason, Side } from '../types';
import { lostInLine } from './pvFate';

const CENTRE: readonly Square[] = ['d4', 'e4', 'd5', 'e5'];
const HOME: Record<Side, readonly [Square, PieceType][]> = {
  w: [['g1', 'n'], ['b1', 'n'], ['f1', 'b'], ['c1', 'b']],
  b: [['g8', 'n'], ['b8', 'n'], ['f8', 'b'], ['c8', 'b']],
};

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
  /** Eigene Springer und Läufer, die nach dem Zug noch auf dem Startfeld stehen. */
  waiting: [Square, PieceType][];
  /** Die gezogene Figur kann mit Gewinn geschlagen werden. */
  loose: boolean;
  /** Nach dem Zug hängt etwas Eigenes: Dann ist eine Faustregel nicht der wahre Grund. */
  bleeds: boolean;
}

/** Springer und Läufer von `side`, die noch auf dem Startfeld stehen. */
export function undeveloped(c: Chess, side: Side): [Square, PieceType][] {
  return HOME[side].filter(([s, t]) => {
    const p = c.get(s as CSquare);
    return p?.color === side && p.type === t;
  });
}

/** Springer, Läufer, Türme und Damen auf dem Brett (Grundstellung: 14). */
export function pieceCount(c: Chess): number {
  return c.board().flat().filter((p) => p && p.type !== 'p' && p.type !== 'k').length;
}

const moveNumber = (c: Chess): number => Number(c.fen().split(' ')[5]);

/** Eröffnung: höchstens Zug 15, fast alle Figuren da, und noch nicht fertig entwickelt. */
export function isOpening(c: Chess): boolean {
  return moveNumber(c) <= 15 && pieceCount(c) >= 10
    && undeveloped(c, 'w').length + undeveloped(c, 'b').length >= 2;
}

const relRank = (s: Square, side: Side): number => (side === 'w' ? rankIndex(s) + 1 : 8 - rankIndex(s));
const attacks = (c: Chess, from: Square, target: Square, side: Side): boolean =>
  c.attackers(target as CSquare, side).includes(from as CSquare);

/** Ist `s` ein Startfeld der gezogenen Figurenart (Springer, Läufer, Dame)? */
const isHome = (f: Facts, s: Square): boolean => HOME[f.me].some(([h, t]) => h === s && t === f.type)
  || (f.type === 'q' && s === (f.me === 'w' ? 'd1' : 'd8'));

/** Neuer, echter Angriff der gezogenen Figur: Materialgewinn droht oder das Ziel ist mindestens gleich viel wert. */
function attackTarget(f: Facts): { square: Square; type: PieceType } | null {
  const mine = withTurn(f.ctx.fenAfter, f.me);
  if (!mine) return null;
  let best: { square: Square; type: PieceType; score: number } | null = null;
  for (const m of mine.moves({ square: f.to as CSquare, verbose: true })) {
    if (!m.captured || attacks(f.before, f.from, m.to, f.me)) continue;
    const gain = exchangeGain(f.ctx.fenAfter, m.to, f.me);
    const wins = gain > exchangeGain(f.ctx.fen, m.to, f.me);
    if (!wins && VALUE[m.captured] < VALUE[f.type]) continue;
    const score = (wins ? 100 : 0) + VALUE[m.captured];
    if (!best || score > best.score) best = { square: m.to, type: m.captured, score };
  }
  return best;
}

/** Eigene Figur, die vorher mit Gewinn zu schlagen war und jetzt dank der gezogenen Figur gedeckt ist. */
function protects(f: Facts): { square: Square; type: PieceType } | null {
  const hit = hanging(f.ctx.fen, f.me).find((h) => h.square !== f.from && attacks(f.after, f.to, h.square, f.me)
    && !attacks(f.before, f.from, h.square, f.me) && exchangeGain(f.ctx.fenAfter, h.square, f.opp) === 0
    && holds(f, h.square));
  return hit ? { square: hit.square, type: hit.type } : null;
}

function canCastle(fen: string, side: Side, flag: 'k' | 'q'): boolean {
  return !!withTurn(fen, side)?.moves({ verbose: true }).some((m) => m.flags.includes(flag));
}

/** Was der Zug außer der Entwicklung leistet; jede Angabe ist an der Stellung geprüft. */
function effects(f: Facts): { parts: string[]; squares: Square[]; strong: boolean } {
  const parts: string[] = [];
  const squares: Square[] = [];
  const king = f.after.findPiece({ type: 'k', color: f.opp })[0];
  if (f.before.isCheck()) parts.push('wehrt das Schach ab');
  if (f.after.isCheck() && attacks(f.after, f.to, king, f.me)) parts.push('gibt Schach');
  const guard = protects(f);
  if (guard) { parts.push(`deckt ${theOn(guard.type, guard.square, 'akk')}`); squares.push(guard.square); }
  const target = attackTarget(f);
  if (target && !guard) {
    parts.push(`greift ${theOn(target.type, target.square, 'akk')} an`);
    squares.push(target.square);
  }
  return { parts: parts.slice(0, 2), squares, strong: parts.length > 0 };
}

/** F7/F2: Bauer, den nur der König deckt. */
function weakPoint(f: Facts): Square | null {
  const s: Square = f.me === 'w' ? 'f7' : 'f2';
  const p = f.after.get(s as CSquare);
  if (p?.type !== 'p' || p.color !== f.opp || !attacks(f.after, f.to, s, f.me)) return null;
  const guards = f.after.attackers(s as CSquare, f.opp);
  return guards.length === 1 && f.after.get(guards[0])?.type === 'k' ? s : null;
}

/** Hält die Deckung auf `s`? Nicht, wenn die KI dort trotzdem gleich mit einer Figur zuschlägt. */
function holds(f: Facts, s: Square): boolean {
  const [from, to] = [f.ctx.pv[0]?.slice(0, 2), f.ctx.pv[0]?.slice(2, 4)];
  const [by, on] = [from && f.after.get(from as CSquare), f.after.get(s as CSquare)];
  return !(to === s && by && on && VALUE[by.type] > VALUE[on.type]) && !lostInLine(f.ctx, s, 1);
}

/** Wirkung aufs Zentrum: freie Felder zuerst, dann die eigene Figur dort, dann nur gegnerische. */
function centreEffect(f: Facts): { text: string | null; on: Square[] } {
  const centre = CENTRE.filter((s) => attacks(f.after, f.to, s, f.me));
  const pieceOn = (s: Square): string => theOn(f.after.get(s as CSquare)!.type, s, 'akk');
  const free = centre.filter((s) => !f.after.get(s as CSquare));
  if (free.length) return { text: `kontrolliert ${list(free.map(sq))} im Zentrum`, on: free };
  const mine = centre.filter((s) => f.after.get(s as CSquare)!.color === f.me);
  const own = mine.find((s) => holds(f, s));
  if (own) return { text: `stützt ${pieceOn(own)}`, on: [own] };
  return centre.length && !mine.length ? { text: `übt Druck auf ${list(centre.map(pieceOn))} aus`, on: centre } : { text: null, on: [] };
}

function develops(f: Facts): Reason | null {
  if (!isHome(f, f.from) || f.type === 'q' || f.loose || lostInLine(f.ctx, f.to, 4)) return null;
  const { parts, squares, strong } = effects(f);
  if (isEdgeKnight(f) && !strong) return null;
  const castle = (['k', 'q'] as const).find((s) => !canCastle(f.ctx.fen, f.me, s) && canCastle(f.ctx.fenAfter, f.me, s));
  const weak = strong ? null : weakPoint(f);
  if (weak) squares.push(weak);
  if (!strong && !weak) {
    const { text, on } = centreEffect(f);
    if (text) parts.push(text);
    squares.push(...on);
  }
  if (castle && !f.before.isCheck() && parts.length < 2) {
    parts.push(`macht den Weg zur ${castle === 'k' ? 'kurzen' : 'langen'} Rochade frei`);
  }
  const extra = weak ? ` Er zielt auf ${sq(weak)}: Diesen Bauern deckt nur der König.` : '';
  return {
    kind: 'develops', polarity: 'good', weight: strong || weak ? 44 : 40, term: 'entwicklung', squares: [f.to, ...squares],
    text: `${cap(the(f.type))} ${list(['kommt ins Spiel', ...parts])}.${extra}`,
  };
}

/** Freie Felder, die ein Läufer oder eine Dame erreicht (ohne Rücksicht auf Fesselungen). */
function reach(c: Chess, from: Square, side: Side): number {
  return ALL_SQUARES.filter((s) => !c.get(s as CSquare) && attacks(c, from, s, side)).length;
}

function openedLines(f: Facts): { square: Square; type: PieceType }[] {
  const inDanger = hanging(f.ctx.fenAfter, f.me).map((h) => h.square);
  const queen: [Square, PieceType] = [f.me === 'w' ? 'd1' : 'd8', 'q'];
  return [queen, ...HOME[f.me].filter(([, t]) => t === 'b')].filter(([s, t]) => {
    const p = f.after.get(s as CSquare);
    return p?.type === t && p.color === f.me && !inDanger.includes(s) && reach(f.after, s, f.me) - reach(f.before, s, f.me) >= 3;
  }).map(([square, type]) => ({ square, type }));
}

function pawnMove(f: Facts): Reason | null {
  if (f.type !== 'p') return null;
  // Ein Bauer, der dort gleich verloren geht, besetzt kein Zentrum
  const inCentre = CENTRE.includes(f.to) && relRank(f.to, f.me) >= 4 && !f.loose && !lostInLine(f.ctx, f.to, 4);
  if (f.move.captured) {
    if (!inCentre || f.after.attackers(f.to as CSquare, f.opp).length) return null;
    return {
      kind: 'centre', polarity: 'good', weight: 36, term: 'zentrum', squares: [f.to],
      text: `Der Bauer steht jetzt im Zentrum auf ${sq(f.to)}.`,
    };
  }
  const { parts, squares, strong } = effects(f);
  const onlyGuards = parts.length === 1 && parts[0].startsWith('deckt');
  // Die Dame allein ist kein Grund: Sie soll am Anfang noch warten
  const opened = openedLines(f);
  const lines = opened.some((l) => l.type === 'b') ? opened : [];
  if (inCentre) parts.unshift(CENTRE.includes(f.from) ? 'rückt im Zentrum vor' : 'besetzt das Zentrum');
  else if (!strong) {
    // Ein Bauer außerhalb des Zentrums wirkt auf höchstens ein Zentrumsfeld derselben Reihe
    const centre = CENTRE.find((s) => attacks(f.after, f.to, s, f.me));
    if (centre && (f.after.get(centre as CSquare)?.color !== f.me || holds(f, centre))) {
      const own = f.after.get(centre as CSquare);
      parts.push(own?.color === f.me ? `stützt ${theOn(own.type, centre, 'akk')}` : `kontrolliert ${sq(centre)} im Zentrum`);
      squares.push(centre);
    }
  }
  if (lines.length && parts.length < 3) {
    const names = lines.map((l) => (l.type === 'q' ? 'die Dame' : theOn(l.type, l.square, 'akk')));
    parts.push(`öffnet ${lines.length > 1 ? 'Linien' : 'den Weg'} für ${list(names)}`);
    squares.push(...lines.map((l) => l.square));
  }
  const bishopHome = squareAt(fileIndex(f.from) === 6 ? 5 : 2, f.me === 'w' ? 0 : 7);
  if ((f.from[0] === 'g' || f.from[0] === 'b') && relRank(f.from, f.me) === 2 && relRank(f.to, f.me) === 3
    && undeveloped(f.after, f.me).some(([s]) => s === bishopHome)) {
    parts.push(`macht ${sq(f.from)} für den Läufer auf ${sq(bishopHome)} frei`);
    squares.push(bishopHome);
  }
  // „Der Bauer deckt …“ allein sagen schon die Materialregeln
  if (!parts.length || (onlyGuards && parts.length === 1)) return null;
  return {
    kind: inCentre ? 'centre' : lines.length ? 'opens-lines' : 'pawn-support', polarity: 'good',
    weight: inCentre ? 42 : 32, term: 'zentrum', squares: [f.to, ...squares], text: `Der Bauer ${list(parts)}.`,
  };
}

function castles(f: Facts): Reason | null {
  if (!f.move.san.startsWith('O-O')) return null;
  if (moveNumber(f.before) > 20 || pieceCount(f.before) < 8) return null;
  const files = [-1, 0, 1].map((d) => fileIndex(f.to) + d);
  const home = f.me === 'w' ? 1 : 6;
  const shield = files.filter((x) => [home, home + (f.me === 'w' ? 1 : -1)].some((r) => {
    const p = f.after.get(squareAt(x, r) as CSquare);
    return p?.type === 'p' && p.color === f.me;
  })).length;
  return {
    kind: 'castles', polarity: 'good', weight: 45, term: 'rochade', squares: [f.to],
    text: shield >= 2
      ? 'Die Rochade bringt den König aus der Mitte hinter seine Bauern, und der Turm kommt ins Spiel.'
      : 'Die Rochade bringt den König aus der Mitte und den Turm näher ans Zentrum.',
  };
}

/** Antwort, die die Dame mit Tempo angreift, ohne selbst etwas einzustellen. */
function chase(f: Facts): string | null {
  const order: PieceType[] = ['n', 'b', 'p', 'r'];
  const best = (m: Move): number => (m.from + m.to === f.ctx.pv[0] ? 0 : 1);
  const moves = f.after.moves({ verbose: true }).filter((m) => order.includes(m.piece) && !m.captured && !m.promotion)
    // Einen Springer am Rand empfehlen wir nur, wenn die KI ihn will
    .filter((m) => m.piece !== 'n' || !'ah'.includes(m.to[0]) || best(m) === 0)
    .sort((x, y) => best(x) - best(y) || order.indexOf(x.piece) - order.indexOf(y.piece));
  for (const m of moves) {
    const c = new Chess(m.after);
    if (!attacks(c, m.to, f.to, f.opp)) continue;
    if (f.bleeds && best(m) > 0) return null;
    if (hanging(m.after, f.opp).length === 0 && hanging(m.after, f.me).some((h) => h.square === f.to)) return toDisplaySan(m.san);
  }
  return null;
}

function queenEarly(f: Facts): Reason | null {
  const home: Square = f.me === 'w' ? 'd1' : 'd8';
  if (f.type !== 'q' || f.from !== home || f.move.captured || relRank(f.to, f.me) < 3 || f.loose || f.after.isCheck()) return null;
  if (moveNumber(f.before) > 8 || f.waiting.length < 2 || f.before.attackers(f.from as CSquare, f.opp).length) return null;
  const answer = chase(f);
  if (!answer && (f.bleeds || f.waiting.length < 3)) return null;
  return {
    kind: 'queen-early', polarity: 'bad', weight: 42, term: 'entwicklung', squares: [f.to],
    text: answer
      ? `Die Dame kommt früh heraus und kann mit ${answer} angegriffen werden. Meist entwickelt man zuerst Springer und Läufer.`
      : 'Die Dame kommt früh heraus. Meist entwickelt man zuerst Springer und Läufer, weil die Dame leicht angegriffen wird.',
  };
}

/** Hat die Figur auf `from` in dieser Partie schon gezogen? */
function movedBefore(f: Facts): boolean {
  const c = new Chess();
  const moved = new Set<string>();
  for (const uci of f.ctx.history ?? []) {
    const m = play(c, uci);
    if (!m) return false;
    moved.delete(m.from);
    moved.add(m.to);
  }
  // Nur wenn der Verlauf wirklich zu dieser Stellung führt
  return c.fen().split(' ')[0] === f.ctx.fen.split(' ')[0] && moved.has(f.from);
}

/** Eine angegriffene eigene Figur, die der Zug zusätzlich deckt (auch wenn das noch nicht reicht). */
const helps = (f: Facts): boolean => ALL_SQUARES.some((s) => f.after.get(s as CSquare)?.color === f.me
  && attacks(f.after, f.to, s, f.me) && !attacks(f.before, f.from, s, f.me)
  && f.before.attackers(s as CSquare, f.opp).length > f.before.attackers(s as CSquare, f.me).length);

function hasPurpose(f: Facts): boolean {
  return !!f.move.captured || f.before.isCheck() || f.after.isCheck()
    || f.before.attackers(f.from as CSquare, f.opp).length > 0 || !!attackTarget(f) || !!protects(f) || helps(f);
}

function movedTwice(f: Facts): Reason | null {
  if (!['n', 'b', 'q'].includes(f.type) || f.waiting.length < 2 || f.bleeds || isHome(f, f.from)) return null;
  if (hasPurpose(f) || !movedBefore(f)) return null;
  const base = { kind: 'moved-twice', polarity: 'bad' as const, weight: 38, term: 'entwicklung' as const };
  if (isHome(f, f.to)) {
    return {
      ...base, squares: [f.to],
      text: `${cap(the(f.type))} zieht zurück auf ${f.type === 'q' ? 'ihr' : 'sein'} Startfeld ${sq(f.to)}. Das kostet Zeit, die für die anderen Figuren fehlt.`,
    };
  }
  // Als Beispiel nur eine Figur nennen, die auch ziehen kann
  const mine = withTurn(f.ctx.fenAfter, f.me);
  const next = f.waiting.find(([w]) => mine?.moves({ square: w as CSquare }).length);
  return {
    ...base, squares: next ? [f.to, next[0]] : [f.to],
    text: `${cap(the(f.type))} hat schon gezogen. Meist bringt man zuerst die anderen Figuren ins Spiel`
      + (next ? `, zum Beispiel ${theOn(next[1], next[0], 'akk')}.` : '.'),
  };
}

function centralKnight(f: Facts): Reason | null {
  if (f.type !== 'n' || !CENTRE.includes(f.to) || CENTRE.includes(f.from) || f.loose || !hasPurpose(f) || lostInLine(f.ctx, f.to, 4)) return null;
  if (f.ctx.pv[0]?.slice(2, 4) === f.to || HOME[f.me].some(([s]) => s === f.from)) return null;
  return {
    kind: 'centre', polarity: 'good', weight: 34, term: 'zentrum', squares: [f.to],
    text: `Der Springer steht jetzt im Zentrum auf ${sq(f.to)}. Von dort wirkt er auf 8 Felder.`,
  };
}

const isEdgeKnight = (f: Facts): boolean => f.type === 'n' && 'ah'.includes(f.to[0]);

function knightEdge(f: Facts): Reason | null {
  if (!isEdgeKnight(f) || f.bleeds || hasPurpose(f)) return null;
  const count = (s: Square): number => ALL_SQUARES.filter((x) => {
    const dx = Math.abs(fileIndex(x) - fileIndex(s));
    return dx * Math.abs(rankIndex(x) - rankIndex(s)) === 2;
  }).length;
  const better = squareAt(f.to[0] === 'a' ? 2 : 5, rankIndex(f.to));
  const possible = f.before.moves({ square: f.from as CSquare, verbose: true }).some((m) => m.to === better);
  return {
    kind: 'knight-edge', polarity: 'bad', weight: 36, term: 'entwicklung', squares: [f.to],
    text: `Am Rand hat der Springer weniger Wirkung: Von ${sq(f.to)} aus springt er auf höchstens ${count(f.to)} Felder, `
      + (possible ? `von ${sq(better)} aus auf ${count(better)}.` : 'aus der Mitte auf bis zu 8.'),
  };
}

function edgePawn(f: Facts): Reason | null {
  if (f.type !== 'p' || !'ah'.includes(f.from[0]) || f.waiting.length < 2 || f.bleeds || hasPurpose(f)) return null;
  return {
    kind: 'edge-pawn', polarity: 'bad', weight: 34, term: 'entwicklung', squares: [f.to],
    text: 'Der Randbauer bringt keine Figur ins Spiel und hilft nicht im Zentrum. Meist entwickelt man zuerst Springer und Läufer.',
  };
}

function kingMove(f: Facts): Reason | null {
  if (f.type !== 'k' || f.move.san.startsWith('O-O') || f.move.captured) return null;
  const rights = f.before.getCastlingRights(f.me);
  if (!rights.k && !rights.q) return null;
  // Im Schach nur, wenn es auch ohne Königszug gegangen wäre
  if (f.before.isCheck() && f.before.moves({ verbose: true }).every((m) => m.piece === 'k')) return null;
  return {
    kind: 'loses-castling', polarity: 'bad', weight: 44, term: 'rochade', squares: [f.to],
    text: `Nach diesem Königszug darf ${sideName(f.me)} nicht mehr rochieren. Meist bringt man den König mit der Rochade in Sicherheit.`,
  };
}

function fPawn(f: Facts): Reason | null {
  if (f.type !== 'p' || f.from[0] !== 'f' || f.move.captured || relRank(f.to, f.me) !== 3 || moveNumber(f.before) > 10) return null;
  const row = f.me === 'w' ? 0 : 7;
  const king = f.after.get(squareAt(4, row) as CSquare);
  const g3 = f.after.get(squareAt(6, f.me === 'w' ? 2 : 5) as CSquare);
  if (king?.type !== 'k' || king.color !== f.me || g3?.color === f.me) return null;
  if (!f.after.findPiece({ type: 'q', color: f.opp }).length) return null;
  const target = attackTarget(f);
  if (target && target.type !== 'p') return null;
  const knight = f.waiting.some(([s]) => s === squareAt(6, row));
  return {
    kind: 'weakens-king', polarity: 'bad', weight: 42, squares: [f.to, squareAt(4, row)],
    text: `Der Bauernzug nach ${sq(f.to)} öffnet die Diagonale zum eigenen König`
      + (knight ? ` und nimmt dem Springer auf ${sq(squareAt(6, row))} das Feld ${sq(f.to)}.` : '.'),
  };
}

/** Eröffnungsprinzipien. Verstöße sind als Faustregel formuliert; ob der Zug schlecht ist, entscheidet die KI. */
export function openingReasons(ctx: MoveContext): Reason[] {
  const before = new Chess(ctx.fen);
  const after = new Chess(ctx.fen);
  const move = play(after, ctx.uci);
  if (!move || after.isCheckmate()) return [];
  const opp = other(ctx.mover);
  const f: Facts = {
    ctx, move, before, after, me: ctx.mover, opp, from: move.from, to: move.to, type: move.piece,
    waiting: undeveloped(after, ctx.mover), loose: exchangeGain(ctx.fenAfter, move.to, opp) > 0,
    bleeds: hanging(ctx.fenAfter, ctx.mover).length > 0,
  };
  const rules = isOpening(before)
    ? [castles, develops, pawnMove, centralKnight, queenEarly, movedTwice, knightEdge, edgePawn, kingMove, fPawn]
    // Auch die letzte Leichtfigur wird noch entwickelt, wenn die übrigen Eröffnungsregeln schon schweigen
    : moveNumber(before) <= 15 && pieceCount(before) >= 10 ? [castles, develops] : [castles];
  return rules.map((r) => r(f)).filter((r): r is Reason => r !== null).sort((x, y) => y.weight - x.weight);
}
