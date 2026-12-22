/** Eine benannte Eröffnung oder Variante aus lichess-org/chess-openings (CC0). */
export interface Opening {
  /** Stabil: Züge als UCI, mit Leerzeichen verbunden. */
  id: string;
  eco: string;
  /** Englischer Originalname, z. B. "Sicilian Defense: Najdorf Variation". */
  name: string;
  moves: string[];
}

export interface OpeningTrap {
  title: string;
  /** Züge ab Grundstellung in englischer SAN (chess.js), per Test auf Legalität geprüft. */
  san: string[];
  /** Was passiert und warum, in einfachen deutschen Sätzen. */
  text: string;
}

/** Handgeschriebener Text zu einer Haupteröffnung. */
export interface OpeningText {
  /** Englischer Familienname = Teil vor dem Doppelpunkt, z. B. "Sicilian Defense" (oder ganzer Name einer Variante). */
  family: string;
  /** Deutscher Name, z. B. „Sizilianische Verteidigung“. */
  de: string;
  /** Wessen Eröffnung das ist (Seite, die man damit lernt). */
  side: 'white' | 'black';
  /** Hauptzugfolge ab Grundstellung, englische SAN. */
  main: string[];
  idea: string;
  plansWhite: string[];
  plansBlack: string[];
  traps: OpeningTrap[];
  /** Von der KI klar widerlegt (z. B. Englund-Gambit). */
  dubious?: boolean;
}
