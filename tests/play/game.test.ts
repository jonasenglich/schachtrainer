import { Chess } from 'chess.js';
import { Game, legalPrefix, resultText, type GameSetup } from '../../src/play/game';
import { START_FEN } from '../../src/core/fen';

const base: GameSetup = { color: 'w', strength: 1, explain: 'live', opening: [] };
/** Englische SAN → UCI; wirft bei illegalen Zügen. */
const uci = (...san: string[]): string[] => {
  const c = new Chess();
  return san.map((s) => { const m = c.move(s); return m.from + m.to + (m.promotion ?? ''); });
};
const play = (g: Game, moves: string[]) => moves.forEach((m) => { if (!g.play(m)) throw new Error(m); });

describe('Game', () => {
  test('startet in der Grundstellung; Weiß ist am Zug', () => {
    const g = new Game(base);
    expect(g.fen).toBe(START_FEN);
    expect(g.playerToMove).toBe(true);
    expect(new Game({ ...base, color: 'b' }).playerToMove).toBe(false);
    expect(g.result).toBeNull();
  });

  test('merkt sich Züge mit Stellungen und geschlagener Figur', () => {
    const g = new Game(base);
    play(g, uci('e4', 'd5', 'exd5'));
    expect(g.moves).toEqual(['e2e4', 'd7d5', 'e4d5']);
    const last = g.plies[2];
    expect(last).toMatchObject({ san: 'exd5', captured: 'p', mover: 'w' });
    expect(last.before).toBe(g.plies[1].after);
    expect(last.after).toBe(g.fen);
  });

  test('lehnt illegale und unsinnige Züge ab', () => {
    const g = new Game(base);
    for (const m of ['e2e5', '', 'xx', 'e7e5', 'e2e4q9']) expect(g.play(m)).toBe(false);
    expect(g.moves).toEqual([]);
  });

  test('Matt', () => {
    const g = new Game(base);
    play(g, uci('f3', 'e5', 'g4', 'Qh4#'));
    expect(g.result).toEqual({ reason: 'checkmate', winner: 'b' });
    expect(resultText(g.result!, 'w')).toMatchObject({ title: 'Verloren' });
    expect(resultText(g.result!, 'b')).toMatchObject({ title: 'Gewonnen!' });
    expect(g.play('e1f2')).toBe(false);
  });

  test('Patt', () => {
    // Kürzeste bekannte Pattpartie (Sam Loyd)
    const g = new Game(base);
    play(g, uci('e3', 'a5', 'Qh5', 'Ra6', 'Qxa5', 'h5', 'h4', 'Rah6', 'Qxc7', 'f6', 'Qxd7+', 'Kf7',
      'Qxb7', 'Qd3', 'Qxb8', 'Qh7', 'Qxc8', 'Kg6', 'Qe6'));
    expect(g.result).toEqual({ reason: 'stalemate', winner: null });
    expect(resultText(g.result!, 'w').detail).toContain('Patt');
  });

  test('dreifache Stellungswiederholung zählt über die ganze Partie, auch nach dem Laden', () => {
    const moves = uci('Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8');
    const g = new Game(base);
    play(g, moves.slice(0, 7));
    expect(g.result).toBeNull();
    const loaded = Game.restore(JSON.parse(JSON.stringify(g.toData())))!;
    for (const x of [g, loaded]) {
      play(x, [moves[7]]);
      expect(x.result).toEqual({ reason: 'repetition', winner: null });
    }
    expect(g.takeBack()).toBe(true);
    expect(g.result).toBeNull();
  });

  test('wouldRepeat erkennt die dritte Wiederholung, ohne die Partie zu ändern', () => {
    const g = new Game(base);
    play(g, uci('Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1'));
    const fen = g.fen;
    expect(g.wouldRepeat('f6g8')).toBe(true);
    expect(g.wouldRepeat('f6g8')).toBe(true);
    expect(g.wouldRepeat('d7d5')).toBe(false);
    expect(g.wouldRepeat('a1a8')).toBe(false);
    expect(g.fen).toBe(fen);
    expect(g.result).toBeNull();
  });

  test('50-Züge-Regel', () => {
    // Springer und Türme laufen ohne Bauernzug und Schlagen; keine Stellung dreimal.
    const c = new Chess();
    const seen = new Map<string, number>();
    const key = () => c.fen().split(' ').slice(0, 4).join(' ');
    const moves: string[] = [];
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    while (moves.length < 100) {
      const ok = c.moves({ verbose: true }).filter((m) => m.piece === 'n' || m.piece === 'r').filter((m) => {
        if (m.captured) return false;
        c.move(m);
        const good = (seen.get(key()) ?? 0) < 1 && !c.isCheck();
        c.undo();
        return good;
      });
      const m = ok[Math.floor(rnd() * ok.length)];
      c.move(m);
      seen.set(key(), 1);
      moves.push(m.from + m.to);
    }
    const g = new Game(base);
    play(g, moves.slice(0, 99));
    expect(g.result).toBeNull();
    play(g, [moves[99]]);
    expect(g.result).toEqual({ reason: 'fifty', winner: null });
    expect(resultText(g.result!, 'w').detail).toContain('50');
  });

  test('zu wenig Material', () => {
    // Zufallspartie, die schlägt, wo es geht, bis nur noch Könige (und höchstens eine Leichtfigur) stehen
    let found: string[] | null = null;
    for (let s = 1; s < 400 && !found; s++) {
      let seed = s;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const c = new Chess();
      const moves: string[] = [];
      while (!c.isGameOver()) {
        const all = c.moves({ verbose: true });
        const caps = all.filter((m) => m.captured);
        const pick = caps.length ? caps : all;
        const m = pick[Math.floor(rnd() * pick.length)];
        c.move(m);
        moves.push(m.from + m.to + (m.promotion ?? ''));
      }
      if (c.isInsufficientMaterial()) found = moves;
    }
    const g = new Game(base);
    play(g, found!);
    expect(g.result).toEqual({ reason: 'material', winner: null });
  });

  test('Aufgeben: der Gegner gewinnt, danach keine Züge und kein Zurücknehmen', () => {
    const g = new Game(base);
    play(g, uci('e4', 'e5'));
    g.resign();
    expect(g.result).toEqual({ reason: 'resign', winner: 'b' });
    expect(g.play('g1f3')).toBe(false);
    expect(g.canTakeBack).toBe(false);
    expect(Game.restore(g.toData())!.result?.reason).toBe('resign');
  });

  test('Zurücknehmen: eigener Zug samt Antwort, oder nur der eigene, wenn die KI noch denkt', () => {
    const g = new Game(base);
    expect(g.canTakeBack).toBe(false);
    play(g, uci('e4', 'e5', 'Nf3', 'Nc6'));
    expect(g.takeBack()).toBe(true);
    expect(g.moves).toEqual(['e2e4', 'e7e5']);
    play(g, ['f1c4']);
    expect(g.takeBack()).toBe(true);
    expect(g.moves).toEqual(['e2e4', 'e7e5']);
    expect(g.playerToMove).toBe(true);
  });

  test('Zurücknehmen lässt den ersten KI-Zug und die Eröffnungszüge stehen', () => {
    const black = new Game({ ...base, color: 'b' });
    play(black, ['e2e4']);
    expect(black.canTakeBack).toBe(false);
    const g = new Game({ ...base, opening: uci('e4', 'c5') });
    expect(g.moves).toHaveLength(2);
    expect(g.canTakeBack).toBe(false);
    play(g, ['g1f3', 'd7d6']);
    expect(g.takeBack()).toBe(true);
    expect(g.takeBack()).toBe(false);
    expect(g.moves).toEqual(['e2e4', 'c7c5']);
  });

  test('restore verwirft beschädigte Daten', () => {
    const ok = new Game({ ...base, opening: ['e2e4'] }).toData();
    expect(Game.restore(ok)!.moves).toEqual(['e2e4']);
    for (const bad of [null, 5, 'x', [], {}, { ...ok, moves: 'e2e4' }, { ...ok, moves: ['e2e5'] }, { ...ok, moves: [3] },
      { ...ok, color: 'x' }, { ...ok, openingPlies: 9 }, { ...ok, openingPlies: -1 }, { ...ok, strength: 'a' },
      { ...ok, explain: 1 }]) {
      expect(Game.restore(bad)).toBeNull();
    }
  });

  test('legalPrefix behält nur den spielbaren Anfang', () => {
    expect(legalPrefix(['e2e4', 'e7e5', 'e4e5', 'g1f3'])).toEqual(['e2e4', 'e7e5']);
    expect(legalPrefix(undefined)).toEqual([]);
    expect(legalPrefix(['e2e4', 7])).toEqual(['e2e4']);
  });
});
