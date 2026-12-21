import { parseSquare, type Square } from '../core/squares';
import { pickSquare, type DrillConfig, type DrillStats } from './drillStats';

export type { DrillConfig, DrillMode, DrillStats, SquareStat } from './drillStats';
export {
  bestKey, loadBest, loadDrillStats, pickSquare, saveBestIfHigher, saveDrillStats, squareWeight,
} from './drillStats';

export const TIMED_SECONDS = 30;

export interface DrillState {
  cfg: DrillConfig;
  target: Square;
  score: number;
  attempts: number;
  finished: boolean;
  locked: boolean;
  stats: DrillStats;
}

export function startDrill(cfg: DrillConfig, stats: DrillStats, rng: () => number = Math.random): DrillState {
  return {
    cfg, target: pickSquare(stats, rng), score: 0, attempts: 0, finished: false, locked: false, stats,
  };
}

export function answer(
  state: DrillState,
  given: Square | string,
): { correct: boolean; expected: Square; ignored: boolean } {
  const expected = state.target;
  if (state.finished || state.locked) return { correct: false, expected, ignored: true };
  const parsed = parseSquare(given);
  const correct = parsed === expected;
  const stat = state.stats[expected] ?? { hits: 0, misses: 0 };
  if (correct) { stat.hits++; state.score++; } else stat.misses++;
  state.stats[expected] = stat;
  state.attempts++;
  state.locked = true;
  return { correct, expected, ignored: false };
}

export function next(state: DrillState, rng: () => number = Math.random): void {
  state.target = pickSquare(state.stats, rng, state.target);
  state.locked = false;
}

export function finish(state: DrillState): void {
  state.finished = true;
}
