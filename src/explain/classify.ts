import type { PositionAnalysis, Verdict } from './types';

/** STUB */
export function classify(_before: PositionAnalysis, _uci: string, _after: PositionAnalysis | null): Verdict {
  return { category: 'good', special: null, loss: 0, winBefore: 50, winAfter: 50 };
}
