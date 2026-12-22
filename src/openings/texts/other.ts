import type { OpeningText } from '../types';
import { QUEEN_PAWN_TEXTS } from './otherQueenPawn';
import { INDIAN_TEXTS } from './otherIndian';
import { FLANK_TEXTS } from './otherFlank';

/** Eröffnungen nach 1. d4, 1. c4, 1. Sf3 usw. Alle Fallen sind mit Stockfish geprüft. */
export const OTHER_TEXTS: OpeningText[] = [...QUEEN_PAWN_TEXTS, ...INDIAN_TEXTS, ...FLANK_TEXTS];
