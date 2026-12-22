import type { EngineClient } from '../engine/engineClient';

export interface Strength { id: number; name: string; hint: string }

/** STUB: 8 Stufen von „Anfänger“ bis „Maximal“. */
export const STRENGTHS: Strength[] = [{ id: 1, name: 'Anfänger', hint: '' }];

/** STUB: Zug der KI in der gewählten Stärke; null, wenn abgelöst/beendet oder kein Zug möglich. */
export function chooseEngineMove(
  _engine: EngineClient, _fen: string, _strengthId: number, _rng: () => number = Math.random,
): Promise<string | null> {
  return Promise.resolve(null);
}
