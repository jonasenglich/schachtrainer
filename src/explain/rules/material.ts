import { Chess, type Move, type Square as CSquare } from 'chess.js';
import type { Square } from '../../core/squares';
import type { Score } from '../../engine/uci';
import { a, isFeminine, noun, other, sideName, sq, the, theOn } from '../german';
import { balance, balanceSentence, followLine, withLostBefore, type Balance, type Line } from '../narrate';
import { VALUE, exchangeGain, hanging, material, withTurn, type Hanging } from '../position';
import type { MoveContext, PieceType, Reason, Side } from '../types';

/** So viele Halbzüge der Hauptvariante zählen; weiter hinten ist sie unzuverlässig. */
const HORIZON = 10;
const NET_MAX = 70;
const HANGS = new Set(['hangs-piece', 'ignores-hanging', 'removes-defender']);

const weightOf = (v: number): number => (v >= 9 ? 95 : v >= 5 ? 90 : v >= 3 ? 85 : v >= 2 ? 80 : 60);
const The = (t: PieceType): string => the(t).replace(/^d/, 'D');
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
      // Schlägt die KI erst später zu, darf das sofortige Schlagen nicht an einem Matt oder Gegenschlag scheitern.
      if (by && by !== line.steps[1] && realGain(ctx.fenAfter, h.square) <= gained) continue;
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
  const direct = capturesOn(now, h.square)
    .filter((m) => m.after === by.after || !new Chess(m.after).moves().some((s) => s.endsWith('#')));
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
  const threat = withTurn(ctx.fen, other(ctx.mover));
  if (threat && realGain(threat.fen(), h.square) > 0) {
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

/**
 * Eine schon vorher angegriffene Figur bleibt stehen, und der Gegner schlägt sie sofort. Ob das am Ende Material
 * kostet, ist hier offen (sonst greift hangReason): Es wird nur gesagt, was auf dem Brett möglich ist.
 */
function staysReason({ ctx, line, gained }: Facts): Reason | null {
  const by = line.steps[1];
  if (!by?.captured || by.to === line.steps[0].to || line.mate) return null;
  const h = hanging(ctx.fenAfter, ctx.mover).find((x) => x.square === by.to);
  const threat = withTurn(ctx.fen, other(ctx.mover));
  if (!h || !threat || h.gain <= gained) return null;
  if (realGain(threat.fen(), h.square) <= 0 || realGain(ctx.fenAfter, h.square) <= gained) return null;
  return {
    kind: 'stays-hanging', polarity: 'bad', weight: 58, squares: [h.square, by.from as Square],
    ...(h.defended ? {} : { term: 'ungedeckt' as const }),
    text: `${theOn(h.type, h.square).replace(/^d/, 'D')} bleibt ${h.defended ? 'in Gefahr' : 'ungedeckt'}: ${sideName(other(ctx.mover))} kann ${ihn(h.type)} mit ${the(by.piece, 'dat')} schlagen.`,
  };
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
    // Ein taktischer Trick kann das Feld auch dort schützen, wo reines Nachzählen einen Verlust ergibt.
    if (see <= 0 && !(hasPv && !mated && line.lo >= owed)) return null;
    const kind = 'recapture';
    if (!mated && (see === owed || line.settled?.value === owed) && line.lo <= owed && line.hi >= owed && move.captured === ctx.prev!.captured) {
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
  // Wie es ausgeht, ist offen: Dann nur sagen, was auf dem Brett passiert.
  if (see > 0 && line.hi >= 0) return { ...good, kind: 'captures', weight: 46, text: `${me} schlägt ${victim}.` };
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

/** Kann die Figur auf `square` (Gegner am Zug) nirgends hin, ohne dass sie dort Material kostet? */
function trapped(fenAfter: string, square: string): boolean {
  const c = new Chess(fenAfter);
  if (c.isCheck()) return false;
  return c.moves({ square: square as CSquare, verbose: true }).every((m) => !m.captured && realGain(m.after, m.to as Square) > 0);
}

/** Der eine Schlagzug, der in der Hauptvariante den Unterschied macht, als Satz mit Feld und Figur; null, wenn unklar. */
function namedGain({ ctx, line, move }: Facts, b: Balance | null): Pick<Reason, 'kind' | 'text' | 'squares'> | null {
  if (b && b.newOwn.length + b.newOpp.length > 0) return null;
  const hits = line.steps.filter((m) => m.captured);
  const same = (x: PieceType, y: PieceType): boolean => VALUE[x] === VALUE[y];
  /** Einzige Figur der Bilanz und einziger Schlagzug dieser Größe. */
  const only = (ts: PieceType[], rest: PieceType[]): Move | null => {
    const fit = ts.length === 1 && !rest.length ? hits.filter((m) => same(m.captured!, ts[0])) : [];
    return fit.length === 1 && fit[0] !== move && !fit[0].isEnPassant() ? fit[0] : null;
  };
  const me = sideName(ctx.mover);
  const lost = b && only(b.lost, b.won);
  if (lost && lost.color !== ctx.mover) {
    return {
      kind: 'net-material', squares: [lost.to as Square],
      text: `In der erwarteten Zugfolge verliert ${me} ${theOn(lost.captured!, lost.to, 'akk')}: ${sideName(lost.color)} schlägt ${ihn(lost.captured!)} mit ${the(lost.piece, 'dat')}.`,
    };
  }
  const exact = b && only(b.won, b.lost);
  const top = [...hits].sort((x, y) => VALUE[y.captured!] - VALUE[x.captured!]);
  const clear = top[0] && VALUE[top[0].captured!] >= 3 && !(top[1] && same(top[0].captured!, top[1].captured!)) ? top[0] : null;
  const by = exact ?? clear;
  if (!by || by === move || by.color !== ctx.mover || by.isEnPassant()) return null;

  const [old, now] = [new Chess(ctx.fen), new Chess(ctx.fenAfter)];
  const target = theOn(by.captured!, by.to, 'akk');
  const squares = [by.to as Square];
  // Beide Figuren stehen schon da und rühren sich bis dahin nicht.
  const early = line.steps.slice(1, line.steps.indexOf(by));
  const stood = now.get(by.to)?.type === by.captured && now.attackers(by.to, ctx.mover).includes(by.from)
    && now.get(by.from)?.type === by.piece && !early.some((m) => [m.from, m.to].some((s) => s === by.to || s === by.from));
  if (stood && by.from === move.to && !old.attackers(by.to, ctx.mover).includes(move.from)) {
    const attacks = `${The(by.piece)} greift ${target} an`;
    if (trapped(ctx.fenAfter, by.to)) {
      return { kind: 'net-material', squares, text: `${attacks}, ${isFeminine(by.captured!) ? 'die' : 'der'} kein sicheres Feld hat.` };
    }
    if (exact) return { kind: 'net-material', squares, text: `${attacks} und gewinnt ${ihn(by.captured!)} laut KI.` };
    return b ? null : { kind: 'net-material', squares, text: `${attacks}.` };
  }
  if (!exact) return null;
  const before = stood && by.from !== move.to && old.get(by.to)?.color === other(ctx.mover)
    && old.attackers(by.to, ctx.mover).includes(by.from) && realGain(ctx.fen, by.to as Square) > 0;
  return before
    ? { kind: 'keeps-winning', squares, text: `${me} gewinnt laut KI ${target}: ${The(by.piece)} auf ${sq(by.from)} greift ${ihn(by.captured!)} weiter an.` }
    : { kind: 'net-material', squares, text: `In der erwarteten Zugfolge gewinnt ${me} ${target} mit ${the(by.piece, 'dat')}.` };
}

/** Bilanz am ruhigen Ende der Hauptvariante; beim Zurückschlagen zählt der Zug davor mit. */
function netReason(f: Facts, main: Reason | null, hung?: PieceType): Reason | null {
  const { ctx, line, move, hasPv } = f;
  const b = line.settled;
  if (!hasPv) return null;
  // Nach einem ruhigen Zug nur Geschenke des Gegners eingesammelt: Das hat der Zug nicht gewonnen.
  const quiet = !move.captured && !move.promotion;
  const gift = quiet && line.steps.every((m, i) => i === 0 || m.color !== ctx.mover || !m.captured
    || (!!line.steps[i - 1].captured && line.steps[i - 1].to === m.to));
  if (gift && line.lo > 0) return null;
  if (!b) {
    // Es hängt noch etwas: Die genaue Bilanz ist offen, die Richtung aber sicher.
    if (main || !Number.isFinite(line.lo) || (line.hi > -2 && line.lo < 2)) return null;
    const plus = line.lo >= 2;
    if (plus && ctx.prev?.captured && line.lo <= VALUE[ctx.prev.captured]) return null;
    return {
      kind: 'net-material', polarity: plus ? 'good' : 'bad', squares: [], weight: Math.min(weightOf(plus ? line.lo : -line.hi) - 4, NET_MAX),
      text: `${sideName(ctx.mover)} ${plus ? 'gewinnt' : 'verliert'} in der erwarteten Zugfolge Material.`,
      ...(plus ? namedGain(f, null) : null),
    };
  }
  // Einen Bauern, den der Gegner nach einem ruhigen Zug freiwillig gibt (Gambit), hat der Zug nicht gewonnen.
  if (quiet && b.value === 1) return null;
  const lostBefore = ctx.prev?.captured && ctx.prev.uci.slice(2, 4) === move.to && move.captured ? ctx.prev.captured : null;
  let net = b;
  if (lostBefore) net = withLostBefore(b, lostBefore);
  // Der Gegner hat gerade geschlagen und kommt damit davon: Ein kleiner Gewinn danach ist kein Plus.
  if (!lostBefore && ctx.prev?.captured && b.value > 0 && b.value <= VALUE[ctx.prev.captured]) return null;
  const text = balanceSentence(net, ctx.mover, lostBefore ? 'Nach der erwarteten Zugfolge, den Zug davor mitgerechnet,' : 'Nach der erwarteten Zugfolge');
  if (!text) return null;
  // Nichts doppelt sagen: „gewinnt den Springer“ und „hat einen Springer gewonnen“.
  const plain = net.newOwn.length + net.newOpp.length === 0;
  if (plain && main?.kind === 'wins-material' && !net.lost.length && net.won.join() === move.captured) return null;
  // Zur hängenden Figur nur ergänzen, was es dafür gibt; sonst wäre es doppelt oder verwirrend.
  if (main?.polarity === 'bad' && HANGS.has(main.kind) && !(net.won.length && net.lost.join() === hung)) return null;
  // „Gibt den Springer für einen Bauern“ sagt das schon.
  if (main?.kind === 'bad-trade' && net.lost.length === 1 && VALUE[net.lost[0]] === VALUE[move.piece]
    && net.won.join() === move.captured) return null;
  // Springer und Läufer zählen gleich: dieselbe Figur nennen wie im Satz davor.
  const minor = (ts: PieceType[], t: PieceType | undefined): PieceType[] =>
    ts.map((x) => (t && VALUE[x] === 3 && VALUE[t] === 3 && ts.filter((y) => VALUE[y] === 3).length === 1 ? t : x));
  net = { ...net, won: minor(net.won, move.captured), lost: minor(net.lost, hung) };
  const good = net.value > 0 || (net.value === 0 && main?.polarity !== 'bad' && !lostBefore);
  const size = Math.abs(net.value);
  return {
    kind: 'net-material', polarity: good ? 'good' : 'bad', squares: [],
    // Die Bilanz fasst nur zusammen: Der taktische Grund dafür soll davor stehen.
    weight: size ? Math.min(weightOf(size), main && (main.polarity === 'good') === good ? main.weight : 100, NET_MAX + 4) - 4 : 45, text,
    ...(lostBefore ? null : namedGain(f, b)),
  };
}

function promotionReason({ ctx, line, move }: Facts): Reason | null {
  if (!move.promotion || line.lo <= 0 || line.mate === other(ctx.mover)) return null;
  return {
    kind: 'promotes', polarity: 'good', weight: 92, squares: [move.to as Square],
    text: `${sideName(ctx.mover)} verwandelt den Bauern auf ${sq(move.to)} in ${a(move.promotion, 'akk')}.`,
  };
}

/** Hält ein Gewinn auch über die ganze Folge, und passt die Bewertung (Sicht des Ziehenden) zum Material danach? */
function gainHolds(ctx: MoveContext, line: Line, score?: Score): boolean {
  if (ctx.pv.length > HORIZON) {
    const full = followLine(ctx.fen, [ctx.uci, ...ctx.pv], ctx.mover);
    if (full && full.mate !== ctx.mover && full.lo < line.lo) return false;
  }
  if (!score) return true;
  if (score.kind === 'mate') return score.value > 0;
  const end = material(new Chess(ctx.fen), ctx.mover) + line.lo;
  // Ohne klares Materialplus am Ende widerspricht die Bewertung dem Gewinn nicht.
  if (end < 2) return true;
  // Viel Material zählt in der Bewertung weniger als seine Summe, daher die Obergrenze.
  return score.value >= Math.min(100 * end, 500) - 200;
}

/** `score`: Bewertung nach dem Zug aus Sicht des Ziehenden. */
function factsOf(ctx: MoveContext, score?: Score): Facts | null {
  let line = followLine(ctx.fen, [ctx.uci, ...ctx.pv.slice(0, HORIZON)], ctx.mover);
  if (line && line.lo > 0 && line.steps.length > 1 && !line.steps[0].promotion && !gainHolds(ctx, line, score)) {
    line = { ...line, lo: 0, settled: null };
  }
  const move = line?.steps[0];
  if (!line || !move) return null;
  return { ctx, line, move, gained: balance(ctx.fen, ctx.fenAfter, ctx.mover).value, hasPv: line.steps.length > 1 };
}

/**
 * Was der Ziehende liegen gelassen hat: Der beste Zug (`best`, mit seiner Hauptvariante) gewinnt Material durch
 * Schlagen oder Umwandeln, und nach dem gespielten Zug bleibt davon in der Hauptvariante sicher etwas weg.
 */
export function missedReason(played: MoveContext, best: MoveContext, bestScore?: Score): Reason | null {
  const [p, b] = [factsOf(played), factsOf(best, bestScore)];
  if (!p?.hasPv || !b?.hasPv || p.line.mate || b.line.mate || p.ctx.uci === b.ctx.uci) return null;
  // Auch im ungünstigsten Fall bringt der beste Zug mehr als der gespielte im günstigsten.
  const lost = b.line.lo - p.line.hi;
  if (!Number.isFinite(lost) || lost < 1 || b.line.lo <= 0) return null;
  const me = sideName(played.mover);
  const { move } = b;
  const base = { polarity: 'bad' as const, squares: [move.to as Square] };
  if (move.promotion) {
    if (VALUE[p.move.promotion ?? 'p'] >= VALUE[move.promotion] || !promotionReason(b)) return null;
    return {
      ...base, kind: 'missed-promotion', weight: weightOf(Math.min(lost, VALUE[move.promotion])) - 1,
      text: `${me} konnte den Bauern auf ${sq(move.to)} in ${a(move.promotion, 'akk')} verwandeln.`,
    };
  }
  if (!move.captured || (p.move.captured && p.move.to === move.to)) return null;
  const capture = captureReason(b);
  const worth = VALUE[move.captured];
  const weight = weightOf(Math.min(lost, worth)) - 1;
  const mit = `mit ${the(move.piece, 'dat')}`;
  const victim = theOn(move.captured, move.isEnPassant() ? move.to[0] + move.from[1] : move.to, 'akk');
  if (capture?.kind === 'recapture') {
    return {
      ...base, kind: 'missed-recapture', weight,
      text: `${me} hat nicht zurückgeschlagen, obwohl ${the(move.piece)} ${victim} nehmen konnte.`,
    };
  }
  if (capture?.kind !== 'wins-material') return null;
  return {
    ...base, kind: 'missed-capture', weight,
    text: b.line.lo >= worth ? `${me} konnte ${mit} ${victim} gewinnen.`
      : `${me} konnte ${mit} ${victim} schlagen und dabei Material gewinnen.`,
  };
}

/** Die gezogene Figur greift neu etwas an, das sie wirklich gewinnen könnte. */
function attackReason(ctx: MoveContext, move: Move, mine: Chess, fresh: (s: string) => boolean): Reason | null {
  const opp = other(ctx.mover);
  const target = hanging(ctx.fenAfter, opp).find((h) => fresh(h.square)
    && (!h.defended || VALUE[h.type] > VALUE[move.piece]) && realGain(mine.fen(), h.square) > 0);
  if (!target) return null;
  // Der Bauer vor dem König, den nur der König deckt.
  const weak = (opp === 'b' ? 'f7' : 'f2') as Square;
  const pawn = mine.get(weak as CSquare);
  const guards = mine.attackers(weak as CSquare, opp);
  const aims = weak !== target.square && move.piece !== 'p' && pawn?.type === 'p' && pawn.color === opp
    && fresh(weak) && guards.length === 1 && mine.get(guards[0])?.type === 'k';
  const what = theOn(target.type, target.square, 'akk');
  const named = target.defended ? what : what.replace(' ', isFeminine(target.type) ? ' ungedeckte ' : ' ungedeckten ');
  return {
    kind: 'attacks-piece', polarity: 'good', weight: 33, squares: [target.square],
    ...(target.defended ? {} : { term: 'ungedeckt' as const }),
    text: `${The(move.piece)} greift ${named} an${aims ? ` und zielt auf ${sq(weak)}` : ''}.`,
  };
}

/**
 * Bloßer Angriff oder zusätzliche Deckung. Nur als Vorzug gedacht, wenn sonst nichts für den Zug spricht:
 * Der Gegner ist am Zug und kann noch reagieren.
 */
export function fallbackReason(ctx: MoveContext): Reason | null {
  const f = factsOf(ctx);
  const opp = other(ctx.mover);
  const mine = withTurn(ctx.fenAfter, ctx.mover);
  if (!f || !mine || f.move.captured || f.move.promotion || f.line.mate === opp) return null;
  const { move } = f;
  if (f.line.steps[1]?.to === move.to || hanging(ctx.fenAfter, ctx.mover).some((h) => h.square === move.to)) return null;
  const old = new Chess(ctx.fen);
  const fresh = (s: string): boolean => mine.attackers(s as CSquare, ctx.mover).includes(move.to)
    && !old.attackers(s as CSquare, ctx.mover).includes(move.from);
  const attack = attackReason(ctx, move, mine, fresh);
  if (attack) return attack;
  if (move.piece === 'k') return null;
  for (const p of mine.board().flat()) {
    if (!p || p.color !== ctx.mover || p.type === 'k' || p.square === move.to) continue;
    const others = mine.attackers(p.square, ctx.mover).length - 1;
    // Mehr Verteidiger als Angreifer waren schon da: Dann ist die Deckung nicht der Grund.
    if (!fresh(p.square) || mine.attackers(p.square, opp).length <= Math.max(0, others - 1)) continue;
    const more = others > 0 ? ' zusätzlich' : '';
    return {
      kind: 'supports-piece', polarity: 'good', weight: 33, squares: [p.square as Square],
      text: `${The(move.piece)} deckt ${theOn(p.type, p.square, 'akk')}${more}.`,
    };
  }
  return null;
}

/** Alle Aussagen über Material, jede belegt durch Stellung und Hauptvariante. */
export function materialReasons(ctx: MoveContext, score?: Score): Reason[] {
  const f = factsOf(ctx, score);
  if (!f) return [];

  const hang = hangReason(f);
  const capture = captureReason(f);
  const main = hang ?? promotionReason(f) ?? capture;
  const sacrifice = hang ? null : sacrificeReason(f);
  const out = [
    main,
    main === capture || capture?.kind !== 'recapture' ? null : capture,
    sacrifice,
    hang || sacrifice ? null : staysReason(f),
    hang ? null : rescueReason(f),
    netReason(f, main, hang ? new Chess(ctx.fenAfter).get(hang.squares[0] as CSquare)?.type : undefined),
  ];
  return out.filter((r): r is Reason => r !== null);
}
