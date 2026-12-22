import { Chess, type Move, type Square as CSquare } from 'chess.js';
import { toDisplaySan } from '../chess/notation';
import type { Square } from '../core/squares';
import { a, list, noun, other, sideName, sq, the } from './german';
import { VALUE, exchangeGain, hanging, play } from './position';
import type { MoveContext, PieceType, Side } from './types';

// ---- Materialbilanz -------------------------------------------------------

const TYPES: PieceType[] = ['q', 'r', 'b', 'n', 'p'];

/** Veränderung aus Sicht einer Seite; `newOwn`/`newOpp`: umgewandelte Bauern, die noch stehen. */
export interface Balance { value: number; won: PieceType[]; lost: PieceType[]; newOwn: PieceType[]; newOpp: PieceType[] }

function counts(fen: string, side: Side): Record<string, number> {
  const out: Record<string, number> = {};
  for (const ch of fen.split(' ')[0]) {
    const t = ch.toLowerCase();
    if ('pnbrq'.includes(t) && (ch !== t) === (side === 'w')) out[t] = (out[t] ?? 0) + 1;
  }
  return out;
}

/** Was sich zwischen zwei Stellungen einer Zugfolge am Material geändert hat (Springer = Läufer). */
export function balance(fromFen: string, toFen: string, side: Side): Balance {
  const change = (s: Side): { d: Record<string, number>; fresh: PieceType[] } => {
    const [x, y] = [counts(fromFen, s), counts(toFen, s)];
    const d: Record<string, number> = {};
    const fresh: PieceType[] = [];
    for (const t of TYPES) d[t] = (y[t] ?? 0) - (x[t] ?? 0);
    for (const t of TYPES) while (d[t] > 0) { fresh.push(t); d[t]--; d.p++; }
    return { d, fresh };
  };
  const [own, opp] = [change(side), change(other(side))];
  const net: Record<string, number> = {};
  for (const t of TYPES) net[t] = own.d[t] - opp.d[t];
  while (net.n * net.b < 0) { const s = Math.sign(net.n); net.n -= s; net.b += s; }
  const pick = (sign: number): PieceType[] => TYPES.flatMap((t) => Array(Math.max(0, sign * net[t])).fill(t) as PieceType[]);
  const sum = (ts: PieceType[]): number => ts.reduce((n, t) => n + VALUE[t], 0);
  const fresh = (ts: PieceType[]): number => sum(ts) - ts.length; // der Bauer ist weg
  const [won, lost] = [pick(1), pick(-1)];
  return { value: sum(won) - sum(lost) + fresh(own.fresh) - fresh(opp.fresh), won, lost, newOwn: own.fresh, newOpp: opp.fresh };
}

/** Dieselbe Bilanz, wenn die Seite direkt vor der Folge schon `piece` verloren hat (Zurückschlagen). */
export function withLostBefore(b: Balance, piece: PieceType): Balance {
  const won = [...b.won];
  const lost = [...b.lost];
  const same = won.findIndex((t) => t === piece || (VALUE[t] === 3 && VALUE[piece] === 3));
  if (same >= 0) won.splice(same, 1); else lost.push(piece);
  return { ...b, won, lost, value: b.value - VALUE[piece] };
}

const PLURAL: Record<PieceType, string> = { p: 'Bauern', n: 'Springer', b: 'Läufer', r: 'Türme', q: 'Damen', k: 'Könige' };
const NUMBER = ['', '', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht'];

/** 'einen Springer und zwei Bauern' (Akkusativ). */
export function pieces(ts: PieceType[]): string {
  return list(TYPES.filter((t) => ts.includes(t)).map((t) => {
    const n = ts.filter((x) => x === t).length;
    return n === 1 ? a(t, 'akk') : `${NUMBER[n]} ${PLURAL[t]}`;
  }));
}

/** „… hat Weiß einen Läufer verloren und dafür nur einen Bauern bekommen.“; null, wenn nichts Klares zu sagen ist. */
export function balanceSentence(b: Balance, side: Side, intro = 'Am Ende dieser Folge'): string | null {
  if (b.newOpp.length) {
    return b.newOwn.length ? null
      : balanceSentence({ value: -b.value, won: b.lost, lost: b.won, newOwn: b.newOpp, newOpp: [] }, other(side), intro);
  }
  const start = `${intro} hat ${sideName(side)}`;
  const fresh = TYPES.filter((t) => b.newOwn.includes(t)).map((t) => {
    const n = b.newOwn.filter((x) => x === t).length;
    return n === 1 ? a(t, 'akk').replace(' ', t === 'q' ? ' neue ' : ' neuen ') : `${NUMBER[n]} neue ${PLURAL[t]}`;
  });
  const won = [
    ...fresh,
    ...(b.won.length ? [pieces(b.won)] : []),
  ];
  if (!won.length && !b.lost.length) return null;
  if (!b.lost.length) return `${start} ${list(won)} ${b.won.length ? 'gewonnen' : 'bekommen'}.`;
  if (!won.length) return `${start} ${pieces(b.lost)} verloren.`;
  if (!b.newOwn.length) {
    const quality = (x: PieceType[], y: PieceType[]): boolean => x.join() === 'r' && (y.join() === 'n' || y.join() === 'b');
    if (quality(b.won, b.lost)) return `${start} die Qualität gewonnen (Turm gegen ${noun(b.lost[0])}).`;
    if (quality(b.lost, b.won)) return `${start} die Qualität verloren (Turm gegen ${noun(b.won[0])}).`;
  }
  if (b.value === 0) return `${start} ${pieces(b.lost)} gegen ${list(won)} getauscht.`;
  return b.value > 0
    ? `${start} ${list(won)} gewonnen und dafür nur ${pieces(b.lost)} gegeben.`
    : `${start} ${pieces(b.lost)} verloren und dafür nur ${list(won)} bekommen.`;
}

// ---- Ruhige Stellungen ----------------------------------------------------

/** Was die Seite am Zug sofort gewinnen kann (`gain`) und was ihr selbst gerade hängt (`loss`). */
function outlook(fen: string): { gain: number; loss: number } {
  const c = new Chess(fen);
  const me = c.turn();
  const sans = c.moves();
  if (sans.some((s) => s.endsWith('#'))) return { gain: Infinity, loss: 0 };
  const gain = Math.max(
    hanging(fen, other(me))[0]?.gain ?? 0,
    sans.some((s) => s.includes('=')) ? VALUE.q - VALUE.p : 0,
    fen.split(' ')[3] === '-' ? 0 : 1,
  );
  const hung = c.isCheck() ? null : hanging(fen, me)[0];
  if (hung === undefined) return { gain, loss: 0 };
  // Am Zug kann man die angegriffene Figur meist noch wegziehen, im Schach zählt jeder legale Zug.
  let loss = hung ? hung.gain : Infinity;
  for (const m of c.moves({ verbose: true, ...(hung ? { square: hung.square as CSquare } : {}) })) {
    const back = m.captured ? VALUE[m.captured] : 0;
    loss = Math.min(loss, Math.max(0, (hanging(m.after, me)[0]?.gain ?? 0) - back));
    if (loss === 0) break;
  }
  return { gain, loss };
}

/** Hängt nirgends etwas und droht nichts Unmittelbares? Billige Prüfungen zuerst. */
function isQuiet(fen: string): boolean {
  if (hanging(fen, 'w').length || hanging(fen, 'b').length) return false;
  const { gain, loss } = outlook(fen);
  return gain === 0 && loss === 0;
}

/** Schlägt auf `square` mit der billigsten Figur zurück, wenn sich das lohnt; sonst null. */
function retake(c: Chess, square: string): Move | null {
  if (exchangeGain(c.fen(), square as Square, c.turn()) <= 0) return null;
  const by = c.moves({ verbose: true }).filter((m) => m.to === square && (!m.promotion || m.promotion === 'q'))
    .sort((x, y) => VALUE[x.piece] - VALUE[y.piece])[0];
  return by ? c.move(by.san) : null;
}

export interface Line {
  steps: Move[];
  /** Wer am Ende der Folge matt setzt. */
  mate: Side | null;
  /**
   * Bilanz am letzten ruhigen Punkt: Dort hängt auf keiner Seite etwas. Endet die Folge später und unruhig,
   * gilt sie nur, wenn auch das Schlimmste danach die Aussage nicht umdreht. null = nicht sicher messbar.
   */
  settled: Balance | null;
  /** Ist schon die Schlussstellung selbst ruhig? */
  quietEnd: boolean;
  /** Grenzen für die Bilanz nach dem Ende der Folge (gleich, wenn die Schlussstellung ruhig ist). */
  lo: number;
  hi: number;
}

/** Spielt die Folge nach (bricht beim ersten illegalen Zug ab) und misst das Material aus Sicht von `side`. */
export function followLine(fen: string, ucis: string[], side: Side): Line | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const steps: Move[] = [];
  for (const u of ucis) {
    const m = play(c, u);
    if (!m) break;
    steps.push(m);
  }
  const line: Line = { steps, mate: null, settled: null, quietEnd: false, lo: -Infinity, hi: Infinity };
  if (!steps.length) return line;
  if (c.isCheckmate()) return { ...line, mate: other(c.turn()) };
  if (c.isGameOver()) return line;

  // Bricht die Folge mitten im Tausch ab, zählt das naheliegende Zurückschlagen für die Bilanz noch mit.
  let last: Move = steps[steps.length - 1];
  for (let i = 0; i < 4 && last.captured; i++) {
    const back = retake(c, last.to);
    if (!back) break;
    last = back;
  }
  if (c.isGameOver()) return line;
  const end = c.fen();
  const total = balance(fen, end, side);
  const { gain, loss } = outlook(end);
  const mine = c.turn() === side;
  const lo = total.value - (mine ? loss : gain);
  const hi = total.value + (mine ? gain : loss);
  if (gain === 0 && loss === 0) return { ...line, lo, hi, settled: total, quietEnd: last === steps[steps.length - 1] };

  const calm = steps.slice(0, -1).reverse().find((m) => isQuiet(m.after));
  if (!calm) return { ...line, lo, hi };
  const b = balance(fen, calm.after, side);
  const holds = b.value > 0 ? lo > 0 : b.value < 0 ? hi < 0 : lo <= 0 && hi >= 0 && !b.won.length && !b.lost.length;
  return { ...line, lo, hi, settled: holds ? b : null };
}

// ---- Zugfolge in Sätzen ---------------------------------------------------

function sentence(m: Move, last: Move | null, index: number): string {
  const c = new Chess(m.after);
  const me = sideName(m.color);
  const foe = other(m.color);
  const to = sq(m.to);
  const it = the(m.piece, 'akk');
  const mit = `mit ${the(m.piece, 'dat')}`;
  const mate = c.isCheckmate();
  const check = c.isCheck();
  const checkers = check ? c.attackers(c.findPiece({ type: 'k', color: foe })[0], m.color) : [];
  const direct = checkers.includes(m.to as CSquare);
  // Schach und Matt als Anhängsel, wenn der Zug eine andere Hauptsache hat
  const tail = mate ? ['setzt damit matt'] : check ? ['gibt dabei Schach'] : [];
  const end = `${c.isStalemate() ? `, und ${sideName(foe)} ist patt` : ''} (${toDisplaySan(m.san)}).`;
  const say = (subject: string, ...verbs: string[]): string => `${subject} ${list(verbs)}${end}`;

  if (m.san.startsWith('O-O')) return say(me, `rochiert ${m.san.startsWith('O-O-O') ? 'lang' : 'kurz'}`, ...tail);
  if (m.promotion) {
    const turns = `in ${a(m.promotion, 'akk')}`;
    return m.captured
      ? say(me, `schlägt ${the(m.captured, 'akk')} auf ${to}`, `verwandelt den Bauern ${turns}`, ...tail)
      : say(me, `verwandelt den Bauern auf ${to} ${turns}`, ...tail);
  }
  if (m.captured) {
    const victim = `${the(m.captured, 'akk')} auf`;
    if (m.isEnPassant()) return say(me, `schlägt ${victim} ${sq(m.to[0] + m.from[1])} im Vorbeigehen (en passant)`, ...tail);
    if (last?.captured && last.to === m.to) return say(me, `schlägt ${mit} zurück`, `nimmt ${victim} ${to}`, ...tail);
    return say(me, `schlägt ${mit} ${victim} ${to}`, ...tail);
  }

  const before = new Chess(m.before);
  if (before.isCheck()) {
    const replies = before.moves({ verbose: true });
    if (m.piece !== 'k') return say(me, `stellt ${it} auf ${to} dazwischen`, ...tail);
    if (replies.some((r) => r.piece !== 'k')) return say(me, `geht mit dem König nach ${to} aus dem Schach`, ...tail);
    const king = `Der ${m.color === 'w' ? 'weiße' : 'schwarze'} König`;
    return replies.length === 1
      ? say(king, `muss nach ${to} ausweichen`, ...tail) : say(king, 'muss ausweichen', `geht nach ${to}`, ...tail);
  }
  if (direct && mate) return say(me, `setzt ${mit} auf ${to} matt`);
  if (direct) return say(me, `gibt ${mit} auf ${to} ${checkers.length > 1 ? 'Doppelschach' : 'Schach'}`);
  if (check) return say(me, `zieht ${it} nach ${to}`, ...(mate ? tail : ['deckt damit ein Schach auf']));
  if (index % 3 === 1) return `Dann spielt ${me} ${it} nach ${to}${end}`;
  return index % 3 === 2 ? `Danach zieht ${me} ${it} nach ${to}${end}` : say(me, `zieht ${it} nach ${to}`);
}

/** Bilanz aus Sicht der Seite, die mehr davon hat. */
function plusSentence(b: Balance, side: Side, intro?: string): string | null {
  return b.value < 0 && !b.newOwn.length
    ? balanceSentence({ value: -b.value, won: b.lost, lost: b.won, newOwn: b.newOpp, newOpp: b.newOwn }, other(side), intro)
    : balanceSentence(b, side, intro);
}

/** Folge nach dem gespielten Zug; was er (und beim Zurückschlagen der Zug davor) geschlagen hat, zählt mit. */
function narrateAfter(played: Pick<MoveContext, 'fen' | 'uci' | 'prev'>, pv: string[], maxPlies: number): string[] {
  const side: Side = played.fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const line = followLine(played.fen, [played.uci, ...pv.slice(0, maxPlies)], side);
  if (!line || line.steps.length < 2) return [];
  const [first, ...steps] = line.steps;
  const out = steps.map((m, i) => sentence(m, steps[i - 1] ?? first, i));
  if (!line.quietEnd || !line.settled) return out;
  const before = first.captured ? played.prev?.captured : null;
  // Der Gegner hat davor woanders geschlagen: Dann beginnt die Bilanz mitten in der Abwicklung.
  if (before && played.prev!.uci.slice(2, 4) !== first.to) return out;
  const intro = before ? 'Am Ende dieser Folge, den Tausch davor mitgerechnet,'
    : first.captured || first.promotion ? 'Am Ende dieser Folge, den gespielten Zug mitgerechnet,' : undefined;
  const text = plusSentence(before ? withLostBefore(line.settled, before) : line.settled, side, intro);
  return text ? [...out, text] : out;
}

/**
 * Zugfolge in ganzen deutschen Sätzen, ein Satz je Zug (höchstens maxPlies). Dazu am Ende die Materialbilanz,
 * wenn die Schlussstellung ruhig ist und sich gegenüber dem Anfang etwas geändert hat.
 * `played`: der Zug, der zu `fen` geführt hat; hat er geschlagen, gehört das in die Bilanz.
 */
export function narrateLine(
  fen: string, pv: string[], maxPlies = 4, played?: Pick<MoveContext, 'fen' | 'uci' | 'prev'>,
): string[] {
  if (played) return narrateAfter(played, pv, maxPlies);
  const side: Side = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const line = followLine(fen, pv.slice(0, maxPlies), side);
  if (!line?.steps.length) return [];
  const { steps } = line;
  const out = steps.map((m, i) => sentence(m, steps[i - 1] ?? null, i));
  // Halbzugzähler 0: Der Zug davor kann ein Schlagen gewesen sein, dann begänne die Bilanz mitten im Tausch.
  const midExchange = !!steps[0].captured && fen.split(' ')[4] === '0';
  if (line.quietEnd && line.settled && !midExchange) {
    const text = plusSentence(line.settled, side);
    if (text) out.push(text);
  }
  return out;
}
