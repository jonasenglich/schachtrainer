import type { Square } from '../core/squares';
import type { EngineLine } from '../engine/uci';
import type { ExplainLevel } from '../settings';

export type Side = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

/** Engine-Ergebnis zu einer Stellung. `score` in den Linien: Sicht der Seite am Zug (UCI). */
export interface PositionAnalysis {
  fen: string;
  depth: number;
  lines: EngineLine[];
}

export type Category = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';
export type Special = 'checkmate' | 'forced' | 'only-move' | 'missed-mate' | 'allowed-mate';

export interface Verdict {
  category: Category;
  special: Special | null;
  /** Verlust an Gewinnchance in Prozentpunkten (0…100), Sicht der ziehenden Seite. */
  loss: number;
  winBefore: number;
  winAfter: number;
}

/** Alles, was die Erkennungsregeln über einen Zug wissen. */
export interface MoveContext {
  fen: string;
  uci: string;
  fenAfter: string;
  mover: Side;
  /** Engine-Hauptvariante NACH dem Zug (UCI); pv[0] ist die Antwort des Gegners. Kann leer sein. */
  pv: string[];
  /** Zug direkt davor; `captured` ist die dabei geschlagene Figur. */
  prev: { uci: string; captured: PieceType | null } | null;
  /** Alle Züge (UCI) von der Grundstellung bis vor diesen Zug; null, wenn nicht aus der Grundstellung. */
  history: string[] | null;
}

export type Term =
  | 'gabel' | 'fesselung' | 'spiess' | 'abzug' | 'doppelschach' | 'ueberlastung' | 'grundreihenmatt'
  | 'entwicklung' | 'zentrum' | 'rochade' | 'freibauer' | 'doppelbauer' | 'isolani' | 'offene-linie' | 'ungedeckt';

export interface Reason {
  /** Stabiler Schlüssel der Regel, z. B. 'fork', 'hangs-piece', 'develops'. */
  kind: string;
  /** Spricht für den Zug ('good') oder gegen ihn ('bad'). */
  polarity: 'good' | 'bad';
  /** Wichtigkeit 0…100: Matt 100, Figurengewinn/-verlust 80–95, Taktik 60–80, Drohung 50, Eröffnung 30–45, Stellung 10–30. */
  weight: number;
  /** Ein ganzer deutscher Satz mit Punkt, Felder groß. */
  text: string;
  squares: Square[];
  term?: Term;
  /** Erst ab dieser Stufe zeigen (Standard: einsteiger). */
  minLevel?: ExplainLevel;
}

export interface Explanation {
  verdict: Verdict;
  /** 'Bester Zug' | 'Guter Zug' | 'Ungenau' | 'Fehler' | 'Patzer' | Sonderfall ('Schachmatt!', 'Einziger Zug', …). */
  title: string;
  /** 1–2 Sätze, höchstens ~200 Zeichen, für das Feld unter dem Brett. */
  short: string;
  why: string[];
  /** Was der Gegner jetzt spielen kann, Zug für Zug; nur bei inaccuracy/mistake/blunder. */
  refutation: string[] | null;
  /** Besserer Zug mit Begründung; null beim besten Zug. */
  better: { uci: string; display: string; why: string[] } | null;
  glossary: { term: Term; title: string; text: string }[];
  /** Pfeil der stärksten Antwort bei schlechten Zügen. */
  threat: { from: Square; to: Square } | null;
  squares: Square[];
}

/** Begründeter Vorschlag für die Seite am Zug („Beste Antwort: SF6 – …“). */
export interface Suggestion {
  uci: string;
  display: string;
  why: string[];
}
