import type { OpeningText } from '../types';
import { E4_ITALIAN_SPANISH } from './e4ItalianSpanish';
import { E4_GAMBITS } from './e4Gambits';
import { E4_OPEN } from './e4Open';
import { E4_SICILIAN } from './e4Sicilian';
import { E4_HALF_OPEN } from './e4HalfOpen';

/** Eröffnungen nach 1. e4. Fallen mit Stockfish (Tiefe 14–16) geprüft. */
export const E4_TEXTS: OpeningText[] = [
  ...E4_ITALIAN_SPANISH, ...E4_OPEN, ...E4_GAMBITS, ...E4_SICILIAN, ...E4_HALF_OPEN,
];
