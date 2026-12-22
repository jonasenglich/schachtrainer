import { Chess, type Move, type Square as CSquare } from 'chess.js';
import type { Square } from '../../core/squares';
import { a, isFeminine, noun, other, sideName, sq, the, theOn } from '../german';
import { balance, balanceSentence, followLine, type Line } from '../narrate';
import { VALUE, exchangeGain, hanging, withTurn, type Hanging } from '../position';
import type { MoveContext, PieceType, Reason, Side } from '../types';

/** So viele Halbzüge der Hauptvariante zählen; weiter hinten ist sie unzuverlässig. */
const HORIZON = 10;

const weightOf = (v: number): number => (v >= 9 ? 95 : v >= 5 ? 90 : v >= 3 ? 85 : v >= 2 ? 80 : 60);
const er = (t: PieceType): string => (isFeminine(t) ? 'sie' : 'er');
const Er = (t: PieceType): string => (isFeminine(t) ? 'Sie' : 'Er');
const ihn = (t: PieceType): string => (isFeminine(t) ? 'sie' : 'ihn');
const ihm = (t: PieceType): string => (isFeminine(t) ? 'ihr' : 'ihm');

/** Legale Schlagzüge der Seite am Zug auf ein Feld, billigste Figur zuerst. */
function capturesOn(c: Chess, square: string): Move[] {
  return c.moves({ verbose: true })
    .filter((m) => m.to === square && m.captured && (!m.promotion || m.promotion === 'q'))
    .sort((x, y) => VALUE[x.piece] - VALUE[y.piece]);
}

/**
 * Was die Seite am Zug auf `square` wirklich gewinnt, wenn der Gegner danach seine beste Antwort
 * irgendwo auf dem Brett hat (Zurückschlagen, etwas Größeres schlagen, Matt).
 */
export function realGain(fen: string, square: Square): number {
  const c = new Chess(fen);
  let best = 0;
  for (const m of capturesOn(c, square)) {
    const then = new Chess(m.after);
    if (then.moves().some((s) => s.endsWith('#'))) continue;
    const back = hanging(m.after, m.color)[0]?.gain ?? 0;
    best = Math.max(best, VALUE[m.captured!] + (m.promotion ? VALUE.q - VALUE.p : 0) - back);
  }
  return best;
}

/** Zug des Gegners in der Hauptvariante, der die Figur auf `square` schlägt, bevor sie wegzieht. */
function captureInLine(line: Line, mover: Side, square: string): Move | null {
  for (const m of line.steps.slice(1)) {
    if (m.color === mover && m.from === square) return null;
    if (m.color !== mover && m.to === square && m.captured) return m;
  }
  return null;
}

interface Facts {
  ctx: MoveContext;
  line: Line;
  move: Move;
  /** Materialgewinn durch den Zug selbst. */
  gained: number;
  hasPv: boolean;
}

/** Die Figur, die der Zug wirklich kostet, mit dem Zug, der sie schlägt. */
function findLoss({ ctx, line, gained, hasPv }: Facts): { h: Hanging; by: Move; cost: number } | null {
  const opp = other(ctx.mover);
  if (line.mate === ctx.mover) return null;
  for (const h of hanging(ctx.fenAfter, ctx.mover)) {
    if (h.gain <= gained) continue;
    if (hasPv) {
      const by = captureInLine(line, ctx.mover, h.square);
      // Matt gegen den Ziehenden: Dann zählt nur, dass die Figur sofort geschlagen wird.
      const lost = line.mate === opp ? by === line.steps[1] : line.hi < 0;
      if (by && lost) {
        // Nur diese Figur zählt, nicht was die Folge sonst noch kostet.
        const total = line.settled ? -line.settled.value : Number.isFinite(line.hi) ? -line.hi : h.gain;
        return { h, by, cost: Math.min(total, h.gain - gained) };
      }
    } else {
      const cost = realGain(ctx.fenAfter, h.square) - gained;
      const by = capturesOn(new Chess(ctx.fenAfter), h.square)[0];
      if (cost > 0 && by) return { h, by, cost };
    }
  }
  return null;
}

function hangReason(f: Facts): Reason | null {
  const loss = findLoss(f);
  if (!loss) return null;
  const { ctx, line, move } = f;
  const { h, by, cost } = loss;
  const [me, foe] = [sideName(ctx.mover), sideName(other(ctx.mover))];
  const now = new Chess(ctx.fenAfter);
  const direct = capturesOn(now, h.square);
  const hit = direct.find((m) => m.from === by.from) ?? direct[0];
  if (!hit) return null;
  const mit = `mit ${the(hit.piece, 'dat')}`;
  const base = { polarity: 'bad' as const, weight: weightOf(cost), squares: [h.square, hit.from as Square] };

  const moved = h.square === move.to;
  if (moved && move.captured && line.steps[1]?.to !== h.square && f.hasPv) return null;
  if (moved && move.captured) {
    const chase = line.steps[2]?.san.includes('+') ?? false;
    return {
      ...base, kind: chase ? 'sacrifice' : 'bad-trade',
      text: `${me} gibt ${the(h.type, 'akk')} für ${a(move.captured, 'akk')}: ${foe} kann auf ${sq(h.square)} ${mit} zurückschlagen.`,
    };
  }

  const canRetake = capturesOn(new Chess(hit.after), h.square).length > 0;
  const defenders = now.attackers(h.square as CSquare, ctx.mover);
  let tail: string;
  let term: Reason['term'];
  let undefended = false;
  if (!defenders.length) {
    undefended = true;
    term = 'ungedeckt';
    tail = `${Er(h.type)} ist ungedeckt, und ${foe} kann ${ihn(h.type)} ${mit} schlagen.`;
  } else if (!canRetake) {
    undefended = true;
    tail = `${foe} kann ${ihn(h.type)} ${mit} schlagen, und ${me} kann nicht zurückschlagen.`;
  } else if (VALUE[hit.piece] < VALUE[h.type]) {
    tail = `${foe} kann ${ihn(h.type)} ${mit} schlagen, und der ist weniger wert.`;
  } else if (direct.length > defenders.length) {
    undefended = true;
    tail = `${Er(h.type)} wird öfter angegriffen als gedeckt, und ${foe} kann hier Material gewinnen.`;
  } else {
    tail = `${foe} kann ${ihn(h.type)} ${mit} schlagen und gewinnt dabei Material.`;
  }

  if (moved) {
    return { ...base, kind: 'hangs-piece', term, text: `Auf ${sq(h.square)} ist ${the(h.type)} nicht sicher: ${tail}` };
  }
  if (hanging(ctx.fen, ctx.mover).some((x) => x.square === h.square)) {
    return {
      ...base, kind: 'ignores-hanging', term,
      text: `${theOn(h.type, h.square).replace(/^d/, 'D')} war schon vorher in Gefahr, und der Zug hilft ${ihm(h.type)} nicht: ${tail}`,
    };
  }
  const guarded = new Chess(ctx.fen).attackers(h.square as CSquare, ctx.mover).includes(move.from);
  if (guarded && undefended && !defenders.includes(move.to)) {
    return {
      ...base, kind: 'removes-defender', term, squares: [...base.squares, move.to as Square],
      text: `${the(move.piece).replace(/^d/, 'D')} deckt ${theOn(h.type, h.square, 'akk')} jetzt nicht mehr: ${tail}`,
    };
  }
  return { ...base, kind: 'hangs-piece', term, text: `Nach diesem Zug hängt ${theOn(h.type, h.square)}: ${tail}` };
}

/** Material, das der Ziehende anbietet und in der Hauptvariante zurückbekommt (oder mit Matt belohnt wird). */
function sacrificeReason({ ctx, line, gained }: Facts): Reason | null {
  const taken = line.steps[1];
  if (!taken?.captured) return null;
  const h = hanging(ctx.fenAfter, ctx.mover).find((x) => x.square === taken.to);
  if (!h || h.gain - gained < 2) return null;
  const me = sideName(ctx.mover);
  const base = { kind: 'sacrifice', polarity: 'good' as const, squares: [h.square] };
  const what = `${me} gibt ${theOn(h.type, h.square, 'akk')}`;
  if (line.mate === ctx.mover) {
    return { ...base, weight: 90, text: `${what} her: Schlägt ${sideName(other(ctx.mover))} zu, führt die Folge zum Matt.` };
  }
  if (line.lo < 0) return null;
  return line.lo > 0
    ? { ...base, weight: weightOf(line.lo), text: `${what} her, gewinnt in der Folge aber mehr zurück.` }
    : { ...base, weight: 65, text: `${what} her, holt sich den Gegenwert in der Folge aber zurück.` };
}

function captureReason({ ctx, line, move, gained, hasPv }: Facts): Reason | null {
  if (!move.captured) return null;
  const opp = other(ctx.mover);
  const [me, foe] = [sideName(ctx.mover), sideName(opp)];
  const spot = (move.isEnPassant() ? move.to[0] + move.from[1] : move.to) as Square;
  const victim = theOn(move.captured, spot, 'akk');
  const squares = [spot];
  const good = { polarity: 'good' as const, squares };
  const see = gained - exchangeGain(ctx.fenAfter, move.to as Square, opp);
  const owed = ctx.prev?.captured && ctx.prev.uci.slice(2, 4) === move.to ? VALUE[ctx.prev.captured] : 0;
  const mated = line.mate === opp;

  if (owed) {
    if (see <= 0) return null;
    const kind = 'recapture';
    if (!mated && see === owed && line.lo <= owed && line.hi >= owed && move.captured === ctx.prev!.captured) {
      return { ...good, kind, weight: 45, text: `${me} schlägt zurück, der Tausch auf ${sq(spot)} ist damit ausgeglichen.` };
    }
    const plus = line.lo - owed;
    return {
      ...good, kind, weight: !mated && plus > 0 ? weightOf(Math.min(plus, VALUE[move.captured])) : 50,
      text: `${me} schlägt zurück und holt sich ${victim}.`,
    };
  }
  if (mated) return null;
  if (see > 0 && line.lo > 0) {
    const kind = 'wins-material';
    const weight = weightOf(Math.min(line.lo, VALUE[move.captured]));
    // „Gewinnt“ nur, wenn der volle Wert auch am Ende bleibt.
    if (line.lo < VALUE[move.captured]) return { ...good, kind, weight, text: `${me} schlägt ${victim} und gewinnt dabei Material.` };
    const free = !move.isEnPassant() && !new Chess(ctx.fenAfter).attackers(move.to as CSquare, opp).length;
    if (free) return { ...good, kind, weight, term: 'ungedeckt', text: `${me} gewinnt ${victim}: ${Er(move.captured)} war ungedeckt.` };
    return capturesOn(new Chess(ctx.fenAfter), move.to).length
      ? { ...good, kind, weight, text: `${me} gewinnt ${victim}.` }
      : { ...good, kind, weight, text: `${me} gewinnt ${victim}, denn ${foe} kann nicht zurückschlagen.` };
  }
  if (see > 0 && hasPv && line.settled && line.settled.value <= 0) {
    const how = line.settled.value < 0 ? 'mehr Material' : 'genauso viel Material';
    return {
      kind: 'temporary-gain', polarity: 'bad', squares, weight: weightOf(1 - line.settled.value) - 5,
      text: `${me} schlägt zwar ${victim}, verliert in der Folge aber ${how}.`,
    };
  }
  // Schlägt der Gegner zurück, muss der Tausch genau aufgehen und darf auch später nichts kosten.
  const swapped = hasPv ? line.steps[1] : capturesOn(new Chess(ctx.fenAfter), move.to)[0];
  const even = swapped?.to === move.to && balance(ctx.fen, swapped.after, ctx.mover);
  if (see === 0 && even && !even.value && !even.won.length && (hasPv ? line.hi >= 0 : line.lo === 0)) {
    const swap = move.piece === move.captured ? `${move.piece === 'q' ? 'Damen' : noun(move.piece, 'akk')}tausch` : '';
    return {
      ...good, kind: 'equal-trade', weight: 40,
      text: swap ? `${me} bietet auf ${sq(spot)} einen ${swap} an: ${foe} kann zurückschlagen.`
        : `${me} tauscht ${the(move.piece, 'akk')} gegen ${victim}, das ist ein gleichwertiger Tausch.`,
    };
  }
  return null;
}

/** Eine vorher wirklich hängende Figur hängt nach dem Zug nicht mehr. */
function rescueReason({ ctx, line, move }: Facts): Reason | null {
  if (move.captured || line.mate === other(ctx.mover) || (line.settled?.value ?? line.lo) < 0) return null;
  const opp = other(ctx.mover);
  const threat = withTurn(ctx.fen, opp);
  if (!threat) return null;
  const now = new Chess(ctx.fenAfter);
  const after = hanging(ctx.fenAfter, ctx.mover);
  for (const h of hanging(ctx.fen, ctx.mover)) {
    const moved = h.square === move.from;
    const square = (moved ? move.to : h.square) as Square;
    if (after.some((x) => x.square === square) || realGain(threat.fen(), h.square) <= 0) continue;
    // Im Schach kann der Gegner gerade nur nicht schlagen; das ist noch keine Rettung.
    if (now.isCheck() && now.attackers(square as CSquare, opp).length) continue;
    if (captureInLine(line, ctx.mover, square)) continue;
    const base = { polarity: 'good' as const, weight: h.type === 'p' ? 35 : 62, squares: [square] };
    if (moved) {
      return {
        ...base, kind: 'rescues-piece',
        text: `${sideName(ctx.mover)} bringt ${the(h.type, 'akk')} in Sicherheit: Auf ${sq(h.square)} war ${er(h.type)} in Gefahr.`,
      };
    }
    const guards = now.attackers(square as CSquare, ctx.mover).includes(move.to as CSquare)
      && !new Chess(ctx.fen).attackers(square as CSquare, ctx.mover).includes(move.from as CSquare);
    return guards
      ? { ...base, kind: 'defends-piece', text: `${the(move.piece).replace(/^d/, 'D')} deckt jetzt ${theOn(h.type, square, 'akk')}, ${isFeminine(h.type) ? 'die' : 'der'} vorher in Gefahr war.` }
      : { ...base, kind: 'defends-piece', text: `${theOn(h.type, square).replace(/^d/, 'D')} war in Gefahr und ist jetzt geschützt.` };
  }
  return null;
}

/** Bilanz am ruhigen Ende der Hauptvariante; beim Zurückschlagen zählt der Zug davor mit. */
function netReason({ ctx, line, move, hasPv }: Facts, main: Reason | null): Reason | null {
  const b = line.settled;
  if (!hasPv) return null;
  if (!b) {
    // Es hängt noch etwas: Die genaue Bilanz ist offen, die Richtung aber sicher.
    if (main || !Number.isFinite(line.lo) || (line.hi > -2 && line.lo < 2)) return null;
    const plus = line.lo >= 2;
    if (plus && ctx.prev?.captured && line.lo <= VALUE[ctx.prev.captured]) return null;
    return {
      kind: 'net-material', polarity: plus ? 'good' : 'bad', squares: [], weight: weightOf(plus ? line.lo : -line.hi) - 4,
      text: `${sideName(ctx.mover)} ${plus ? 'gewinnt' : 'verliert'} in der folgenden Zugfolge Material.`,
    };
  }
  // Einen Bauern, den der Gegner nach einem ruhigen Zug freiwillig gibt (Gambit), hat der Zug nicht gewonnen.
  if (!move.captured && !move.promotion && b.value === 1) return null;
  const lostBefore = ctx.prev?.captured && ctx.prev.uci.slice(2, 4) === move.to && move.captured ? ctx.prev.captured : null;
  let net = b;
  if (lostBefore) {
    const won = [...b.won];
    const lost = [...b.lost];
    const same = won.findIndex((t) => t === lostBefore || (VALUE[t] === 3 && VALUE[lostBefore] === 3));
    if (same >= 0) won.splice(same, 1); else lost.push(lostBefore);
    net = { ...b, won, lost, value: b.value - VALUE[lostBefore] };
  }
  // Der Gegner hat gerade geschlagen und kommt damit davon: Ein kleiner Gewinn danach ist kein Plus.
  if (!lostBefore && ctx.prev?.captured && b.value > 0 && b.value <= VALUE[ctx.prev.captured]) return null;
  const text = balanceSentence(net, ctx.mover, lostBefore ? 'Mit dem Zug davor zusammengerechnet' : 'Am Ende dieser Folge');
  if (!text) return null;
  // Nichts doppelt sagen: „gewinnt den Springer“ und „hat einen Springer gewonnen“.
  const plain = net.newOwn.length + net.newOpp.length === 0;
  if (plain && main?.kind === 'wins-material' && !net.lost.length && net.won.join() === move.captured) return null;
  const good = net.value > 0 || (net.value === 0 && main?.polarity !== 'bad' && !lostBefore);
  const size = Math.abs(net.value);
  return {
    kind: 'net-material', polarity: good ? 'good' : 'bad', squares: [],
    weight: size ? Math.min(weightOf(size), main?.weight ?? 100) - 4 : 45, text,
  };
}

function promotionReason({ ctx, line, move }: Facts): Reason | null {
  if (!move.promotion || line.lo <= 0 || line.mate === other(ctx.mover)) return null;
  return {
    kind: 'promotes', polarity: 'good', weight: 92, squares: [move.to as Square],
    text: `${sideName(ctx.mover)} verwandelt den Bauern auf ${sq(move.to)} in ${a(move.promotion, 'akk')}.`,
  };
}

/** Alle Aussagen über Material, jede belegt durch Stellung und Hauptvariante. */
export function materialReasons(ctx: MoveContext): Reason[] {
  const line = followLine(ctx.fen, [ctx.uci, ...ctx.pv.slice(0, HORIZON)], ctx.mover);
  const move = line?.steps[0];
  if (!line || !move) return [];
  const gained = balance(ctx.fen, ctx.fenAfter, ctx.mover).value;
  const f: Facts = { ctx, line, move, gained, hasPv: line.steps.length > 1 };

  const hang = hangReason(f);
  const capture = captureReason(f);
  const main = hang ?? promotionReason(f) ?? capture;
  const out = [
    main,
    main === capture || capture?.kind !== 'recapture' ? null : capture,
    hang ? null : sacrificeReason(f),
    hang ? null : rescueReason(f),
    netReason(f, main),
  ];
  return out.filter((r): r is Reason => r !== null);
}
