import type { PositionAnalysis } from '../explain/types';
import type { EngineClient } from './engineClient';

export interface Analyst {
  /** Tiefstes fertiges Ergebnis zu dieser Stellung (optional genau in dieser Tiefe). */
  cached(fen: string, depth?: number): PositionAnalysis | null;
  /**
   * Analysiert die Stellungen in der gegebenen Reihenfolge, erst alle in Tiefe 12, dann alle in Tiefe 16.
   * Fertiges kommt aus dem Zwischenspeicher (sofort gemeldet). `onUpdate` meldet Zwischenstände
   * (done=false, nur für fens[0]) und jedes fertige Ergebnis (done=true). Ein neuer Aufruf löst den alten ab
   * (dessen Promise löst mit false auf, keine Meldungen mehr); true = alles fertig. Lehnt nur bei Engine-Fehler ab.
   */
  focus(fens: string[], onUpdate: (a: PositionAnalysis, done: boolean) => void): Promise<boolean>;
  /** Bricht die laufende Arbeit ab. */
  stop(): Promise<void>;
}

/** STUB */
export function createAnalyst(_engine: EngineClient, _depths: number[] = [12, 16]): Analyst {
  return { cached: () => null, focus: () => Promise.resolve(true), stop: () => Promise.resolve() };
}
