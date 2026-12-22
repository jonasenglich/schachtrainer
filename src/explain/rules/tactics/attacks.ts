import type { Square as CSquare } from 'chess.js';
import { ALL_SQUARES, type Square } from '../../../core/squares';
import { cap, list, sq, the, theOn } from '../../german';
import { exchangeGain, VALUE } from '../../position';
import type { PieceType } from '../../types';
import { attacks, captureGain, confirms, directions, ray } from './line';
import type { Motif, Scene } from './motif';

interface Target { square: Square; type: PieceType }

/** Gegnerische Figuren (ohne König und Bauern), die die Figur auf `from` mit Gewinn schlagen könnte. */
function winnable(s: Scene, from: Square, pawns = false): Target[] {
  const out: Target[] = [];
  for (const square of ALL_SQUARES) {
    const p = s.board.get(square as CSquare);
    if (!p || p.color !== s.enemy || p.type === 'k' || (p.type === 'p' && !pawns)) continue;
    if (attacks(s.board, from, square, s.side) && captureGain(s.ply.after, s.side, from, square) > 0) out.push({ square, type: p.type });
  }
  return out.sort((x, y) => VALUE[y.type] - VALUE[x.type]);
}

const names = (ts: Target[]): string => list(ts.map((t) => theOn(t.type, t.square, 'akk')));

export function fork(s: Scene): Motif | null {
  if (!s.safe) return null;
  const check = attacks(s.board, s.to, s.enemyKing, s.side);
  // Ein Bauer zählt nur neben einem Schach und nur, wenn die Variante ihn wirklich gewinnt.
  const loot = winnable(s, s.to, check).filter((t) => t.type !== 'p' || (s.out.known >= 2 && s.out.taken.get(t.square) === s.to));
  const targets: Target[] = check ? [{ square: s.enemyKing, type: 'k' }, ...loot] : loot;
  if (targets.length < 2) return null;
  if (targets.every((t) => attacks(s.before, s.from, t.square, s.side))) return null; // nichts Neues
  if (!confirms(s.out, loot.map((t) => t.square), s.to)) return null;
  if (s.out.known < 2 && loot.some((t) => attacks(s.board, t.square, s.to, s.enemy))) return null;
  const type = s.board.get(s.to as CSquare)!.type;
  // Kann ein Ziel die angreifende Figur gegen eine gleich teure abtauschen, ist es keine Gabel.
  if (loot.some((t) => VALUE[t.type] <= VALUE[type] && attacks(s.board, t.square, s.to, s.enemy))) return null;
  const real = type === 'n' || type === 'p';
  return {
    kind: 'fork', term: 'gabel',
    weight: s.out.known < 2 ? 65 : VALUE[loot[0].type] >= 5 ? 78 : loot[0].type === 'p' ? 60 : 74,
    own: real ? 'Das ist eine Gabel' : 'Das ist ein Doppelangriff',
    reply: real ? 'mit einer Gabel' : 'mit einem Doppelangriff',
    body: `${cap(theOn(type, s.to))} greift gleichzeitig ${names(targets)} an`,
    squares: [s.to, ...targets.map((t) => t.square)],
  };
}

/** Fesselung und Spieß: zwei gegnerische Figuren hintereinander auf einer Linie der gezogenen Figur. */
export function lineMotifs(s: Scene): Motif[] {
  const found: Motif[] = [];
  const slider = s.board.get(s.to as CSquare)!.type;
  if (!s.safe) return found;
  for (const dir of directions(slider)) {
    const [front, back] = ray(s.board, s.to, dir);
    if (!front || !back || front.piece.color !== s.enemy || back.piece.color !== s.enemy) continue;
    if (front.piece.type === 'p' || back.piece.type === 'p') continue;
    if (alignedBefore(s, front.square, back.square)) continue;
    const X = front.piece.type;
    const Y = back.piece.type;
    // Lohnt sich das Schlagen der hinteren Figur, sobald die vordere weg ist?
    s.board.remove(front.square as CSquare);
    const backLoose = VALUE[Y] > VALUE[slider] || s.board.attackers(back.square as CSquare, s.enemy).length === 0;
    s.board.put(front.piece, front.square as CSquare);
    const m = VALUE[X] > VALUE[Y] ? skewer(s, slider, front.square, X, back.square, Y, backLoose)
      : VALUE[X] < VALUE[Y] ? pin(s, slider, front.square, X, back.square, Y, backLoose) : null;
    if (m) found.push(m);
  }
  return found;
}

/** Standen die beiden Figuren schon vorher in derselben Linie einer eigenen Figur hintereinander? */
function alignedBefore(s: Scene, front: Square, back: Square): boolean {
  return s.before.board().flat().some((p) => p && p.color === s.side && directions(p.type).some((d) => {
    const [x, y] = ray(s.before, p.square as Square, d);
    return x?.square === front && y?.square === back;
  }));
}

function pin(s: Scene, slider: PieceType, front: Square, X: PieceType, back: Square, Y: PieceType, backLoose: boolean): Motif | null {
  const absolute = Y === 'k';
  if (!absolute && (!(Y === 'q' || Y === 'r') || !backLoose)) return null;
  // Greift die hintere Figur auf derselben Linie zurück an, droht beim Wegziehen genauso der Angreifer verloren zu gehen.
  const straight = s.to[0] === back[0] || s.to[1] === back[1];
  if (VALUE[Y] <= VALUE[slider] && (Y === 'q' || straight)) return null;
  // Kann die „gefesselte“ Figur den Angreifer schlagen, ist es nur ein Abtauschangebot.
  if (attacks(s.board, front, s.to, s.enemy) && VALUE[X] <= VALUE[slider]) return null;
  const reply = s.next[0]?.move;
  if (reply && (reply.to === s.to || (!absolute && reply.from === front))) return null;
  if (s.out.mated) return null;
  const wins = s.out.known >= 2 && confirms(s.out, [front], null);
  const alongLine = attacks(s.board, front, s.to, s.enemy);
  return {
    kind: 'pin', term: 'fesselung',
    weight: wins ? 72 : absolute ? 58 : 48,
    own: 'Das ist eine Fesselung', reply: 'mit einer Fesselung',
    body: absolute
      ? `${cap(theOn(X, front))} darf ${alongLine ? 'die Linie nicht verlassen' : 'nicht wegziehen'}, weil sonst ${theOn(slider, s.to)} ${theOn(Y, back, 'akk')} angreifen würde`
      : `Zieht ${theOn(X, front)} weg, kann ${theOn(slider, s.to)} ${theOn(Y, back, 'akk')} schlagen`,
    squares: [s.to, front, back],
    ...(absolute ? {} : { minLevel: 'fortgeschritten' as const }),
  };
}

function skewer(s: Scene, slider: PieceType, front: Square, X: PieceType, back: Square, Y: PieceType, backLoose: boolean): Motif | null {
  if (!backLoose || !confirms(s.out, [front, back], s.to)) return null;
  if (X !== 'k' && captureGain(s.ply.after, s.side, s.to, front) <= 0) return null;
  if (s.out.known < 2 && attacks(s.board, front, s.to, s.enemy)) return null;
  return {
    kind: 'skewer', term: 'spiess', weight: s.out.known < 2 ? 65 : 76,
    own: 'Das ist ein Spieß', reply: 'mit einem Spieß',
    body: `${cap(theOn(slider, s.to))} greift ${theOn(X, front, 'akk')} an, und wenn ${the(X)} wegzieht, kann ${the(slider)} ${theOn(Y, back, 'akk')} schlagen`,
    squares: [s.to, front, back],
  };
}

/** Abzugsangriff, Abzugsschach und Doppelschach. */
export function discovered(s: Scene): Motif | null {
  const { move } = s.ply;
  if (move.isKingsideCastle() || move.isQueensideCastle() || move.isEnPassant()) return null;
  const opened = openedLine(s);
  if (!opened) return null;
  const { shooter, target } = opened;
  const moved = s.board.get(s.to as CSquare)!.type;
  const directCheck = attacks(s.board, s.to, s.enemyKing, s.side);
  const by = theOn(shooter.type, shooter.square);

  if (target.type === 'k' && directCheck) {
    return {
      kind: 'double-check', term: 'doppelschach', weight: 70,
      own: 'Das ist ein Doppelschach', reply: 'mit einem Doppelschach',
      body: `${cap(by)} und ${theOn(moved, s.to)} geben gleichzeitig Schach, deshalb muss der König ziehen`,
      squares: [s.to, shooter.square, target.square],
    };
  }
  if (target.type === 'k') {
    const extra = winnable(s, s.to).find((t) => s.out.known >= 2 && confirms(s.out, [t.square], s.to));
    return {
      kind: 'discovered-check', term: 'abzug', weight: extra ? 80 : 62,
      own: 'Das ist ein Abzugsschach', reply: 'mit einem Abzugsschach',
      body: `${cap(the(moved))} macht den Weg frei, sodass ${by} Schach gibt`
        + (extra ? `, und gleichzeitig greift ${the(moved)} ${theOn(extra.type, extra.square, 'akk')} an` : ''),
      squares: [s.to, shooter.square, target.square, ...(extra ? [extra.square] : [])],
    };
  }
  if (target.type === 'p' || !confirms(s.out, [target.square], shooter.square)) return null;
  // Deckt nur der König im Schach, gewinnt der Abzug trotzdem: Dann zählt allein die Variante.
  if (!(directCheck && s.out.known >= 2) && captureGain(s.ply.after, s.side, shooter.square, target.square) < 2) return null;
  if (s.out.known < 2 && (!s.safe || exchangeGain(s.ply.after, shooter.square, s.enemy) > 0
    || attacks(s.board, target.square, shooter.square, s.enemy))) return null;
  return {
    kind: 'discovered-attack', term: 'abzug', weight: s.out.known < 2 ? 64 : 76,
    own: 'Das ist ein Abzugsangriff', reply: 'mit einem Abzugsangriff',
    body: `${cap(the(moved))} macht ${directCheck ? 'mit Schach ' : ''}den Weg frei, sodass ${by} ${theOn(target.type, target.square, 'akk')} angreift`,
    squares: [s.to, shooter.square, target.square],
  };
}

/** Eigene Linienfigur, deren Strahl durch das verlassene Feld jetzt eine gegnerische Figur trifft; der König geht vor. */
function openedLine(s: Scene): { shooter: Target; target: Target } | null {
  let best: { shooter: Target; target: Target } | null = null;
  for (const p of s.board.board().flat()) {
    if (!p || p.color !== s.side || p.square === s.to) continue;
    for (const d of directions(p.type)) {
      if (ray(s.before, p.square as Square, d)[0]?.square !== s.from) continue;
      const hit = ray(s.board, p.square as Square, d)[0];
      if (!hit || hit.piece.color !== s.enemy) continue;
      if (!best || VALUE[hit.piece.type] > VALUE[best.target.type]) {
        best = { shooter: { square: p.square as Square, type: p.type }, target: { square: hit.square, type: hit.piece.type } };
      }
    }
  }
  return best;
}

/** Schlägt den Verteidiger einer Figur, die danach verloren geht. */
export function removesDefender(s: Scene): Motif | null {
  const { move } = s.ply;
  if (!move.captured || move.isEnPassant() || s.out.mated) return null;
  const gone = move.captured;
  for (const square of ALL_SQUARES) {
    const p = s.before.get(square as CSquare);
    if (!p || p.color !== s.enemy || p.type === 'k' || p.type === 'p' || square === s.to) continue;
    if (!attacks(s.before, s.to, square, s.enemy) || exchangeGain(s.ply.fen, square, s.side) > 0) continue;
    if (!defenderMattered(s, square)) continue;
    return {
      kind: 'removes-defender', weight: 74,
      own: 'Damit verschwindet ein Verteidiger', reply: 'und beseitigt einen Verteidiger',
      body: `${cap(theOn(gone, s.to))} hat ${theOn(p.type, square, 'akk')} gedeckt, und ohne diesen Schutz geht ${the(p.type)} verloren`,
      squares: [s.to, square],
    };
  }
  return null;
}

function defenderMattered(s: Scene, square: Square): boolean {
  const own = VALUE[s.ply.move.captured!];
  // Nur mit Variante: höchstens ein Zwischenzug, dann fällt die Figur; insgesamt bleibt mehr als der Abtausch.
  if (s.out.known < 2) return false;
  const hit = s.next[1]?.move;
  if (hit?.to !== square || !hit.captured || s.next[0].move.from === square) return false;
  // Der Schläger muss die Figur schon vorher angegriffen haben, sonst liegt es am neuen Angriff.
  if (!attacks(s.before, hit.from as Square, square, s.side)) return false;
  return s.out.delta + own >= 1 && exchangeGain(s.next[0].after, square, s.side) > 0;
}

/** Eine Figur muss zwei Dinge decken: Sie schlägt zurück, und das andere fällt. Nur mit Variante erkennbar. */
export function overload(s: Scene): Motif | null {
  const { move } = s.ply;
  const [back, hit] = s.next;
  if (!move.captured || !back || !hit || back.move.to !== s.to || !hit.move.captured || s.out.mated) return null;
  const lost = hit.move.to as Square;
  const guard = back.move.from as Square;
  if (lost === s.to || back.move.piece === 'k' || hit.move.captured === 'p') return null;
  if (!attacks(s.before, guard, lost, s.enemy) || !attacks(s.before, guard, s.to, s.enemy)) return null;
  // Könnte auch eine andere Figur zurückschlagen, hätte der Verteidiger keine zwei Aufgaben.
  if (s.board.moves({ verbose: true }).some((m) => m.to === s.to && m.from !== guard)) return null;
  if (exchangeGain(s.ply.fen, lost, s.side) > 0 || exchangeGain(back.after, lost, s.side) <= 0) return null;
  // Entsteht der Angriff auf die Figur erst durch den Zug (Abzug), liegt es nicht am Verteidiger.
  if (!attacks(s.before, hit.move.from as Square, lost, s.side)) return null;
  if (s.out.delta + VALUE[move.captured] < 1) return null;
  return {
    kind: 'overload', term: 'ueberlastung', weight: 72, minLevel: 'fortgeschritten',
    own: 'Das nutzt eine Überlastung aus', reply: 'und nutzt eine Überlastung aus',
    body: `${cap(theOn(back.move.piece, guard))} muss gleichzeitig ${sq(s.to)} und ${theOn(hit.move.captured, lost, 'akk')} decken und schafft nur eines davon`,
    squares: [s.to, guard, lost],
  };
}
