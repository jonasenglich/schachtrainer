import type { Orientation } from '../board/board';
import { ALL_SQUARES, type Square } from '../core/squares';
import { loadJson, saveJson } from '../storage/store';

/** find: „Tippe auf F6“; name: ein Feld leuchtet, Frage „Wie heißt dieses Feld?“ */
export type DrillMode = 'find' | 'name';

export interface DrillConfig {
  mode: DrillMode;
  timed: boolean;
  orientation: Orientation;
  showLabels: boolean;
}

export interface SquareStat { hits: number; misses: number }
export type DrillStats = Partial<Record<Square, SquareStat>>;

/** Felder mit mehr Fehlern kommen häufiger dran. Ohne Statistik: 1. */
export function squareWeight(stat: SquareStat | undefined): number {
  if (!stat) return 1;
  return 1 + (3 * stat.misses) / (stat.hits + stat.misses + 1);
}

/** Zieht gewichtet zufällig ein Feld (nie `exclude`). */
export function pickSquare(stats: DrillStats, rng: () => number, exclude?: Square): Square {
  const candidates = ALL_SQUARES.filter((sq) => sq !== exclude);
  const weights = candidates.map((sq) => squareWeight(stats[sq]));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r < 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

export function bestKey(cfg: DrillConfig): string {
  return `${cfg.mode}|${cfg.timed ? 'timed' : 'untimed'}|${cfg.orientation}|${cfg.showLabels ? 'labels' : 'nolabels'}`;
}

const statsKey = (mode: DrillMode) => `schach.drill.stats.${mode}`;
const BEST_KEY = 'schach.drill.best';

export function loadDrillStats(mode: DrillMode): DrillStats {
  return loadJson<DrillStats>(statsKey(mode), {});
}

export function saveDrillStats(mode: DrillMode, s: DrillStats): void {
  saveJson(statsKey(mode), s);
}

export function loadBest(key: string): number {
  const all = loadJson<Record<string, number>>(BEST_KEY, {});
  const v = all[key];
  return typeof v === 'number' ? v : 0;
}

/** Speichert nur, wenn `score` den bisherigen Bestwert übertrifft. */
export function saveBestIfHigher(key: string, score: number): boolean {
  if (score <= loadBest(key)) return false;
  const all = loadJson<Record<string, number>>(BEST_KEY, {});
  saveJson(BEST_KEY, { ...all, [key]: score });
  return true;
}
