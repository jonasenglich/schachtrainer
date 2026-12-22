import type { Score } from './uci';

const MINUS = '\u2212';

/**
 * Dreht die Bewertung auf die Sicht Weiß. UCI liefert die Bewertung aus Sicht der
 * Seite am Zug; ist Schwarz am Zug, wird das Vorzeichen gedreht.
 * `value` 0 bleibt immer +0 (kein -0).
 */
export function toWhite(score: Score, sideToMove: 'w' | 'b'): Score {
  if (sideToMove === 'w') return score;
  return { kind: score.kind, value: score.value === 0 ? 0 : -score.value };
}

/**
 * Zahl aus Sicht Weiß: `cp` in Bauerneinheiten mit einer Nachkommastelle und Komma,
 * immer mit Vorzeichen außer bei 0,0 (auch wenn gerundet 0,0 ergibt).
 * Negative Werte nutzen das echte Minuszeichen U+2212.
 * `mate` → `#3` bzw. `#−3`.
 */
export function formatEval(s: Score): string {
  if (s.kind === 'mate') {
    return s.value < 0 ? `#${MINUS}${-s.value}` : `#${s.value}`;
  }
  // Auf Zehntel runden, symmetrisch um 0 (halbe Schritte weg von 0).
  const tenths = Math.sign(s.value) * Math.round(Math.abs(s.value) / 10);
  if (tenths === 0) return '0,0';
  const sign = tenths > 0 ? '+' : MINUS;
  const abs = Math.abs(tenths);
  return `${sign}${Math.floor(abs / 10)},${abs % 10}`;
}

/**
 * Satz aus Sicht Weiß. Schwellen auf |cp|: <30 ausgeglichen, <100 etwas besser,
 * <250 besser, <500 deutlich besser, sonst Gewinn.
 * `mate n` → „{Seite} setzt in {n} {Zug|Zügen} matt“, Seite ist Weiß bei positiv, Schwarz bei negativ.
 * `mate 0` (Seite am Zug ist bereits matt) → „Schachmatt“. Aus Sicht Weiß ist nicht
 * erkennbar, wer matt ist; der Aufrufer behandelt das Spielende separat.
 */
export function describeEval(s: Score): string {
  if (s.kind === 'mate') {
    if (s.value === 0) return 'Schachmatt';
    const side = s.value > 0 ? 'Weiß' : 'Schwarz';
    const n = Math.abs(s.value);
    return `${side} setzt in ${n} ${n === 1 ? 'Zug' : 'Zügen'} matt`;
  }
  const abs = Math.abs(s.value);
  if (abs < 30) return 'Ausgeglichen';
  const side = s.value > 0 ? 'Weiß' : 'Schwarz';
  if (abs < 100) return `${side} steht etwas besser`;
  if (abs < 250) return `${side} steht besser`;
  if (abs < 500) return `${side} steht deutlich besser`;
  return `${side} steht auf Gewinn`;
}

/**
 * Anteil für den Balken in 0…100 aus Sicht Weiß.
 * `cp` → logistische Kurve, 0 cp ergibt exakt 50.
 * `mate` → 100 bzw. 0. `mate 0` → 50 (neutral, da der Gewinner aus Sicht Weiß unbekannt ist).
 */
export function whiteShare(s: Score): number {
  if (s.kind === 'mate') {
    if (s.value === 0) return 50;
    return s.value > 0 ? 100 : 0;
  }
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * s.value)) - 1);
}
