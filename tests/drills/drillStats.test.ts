import { beforeEach, describe, expect, test } from 'vitest';
import {
  bestKey, loadBest, loadDrillStats, pickSquare, saveBestIfHigher, saveDrillStats, squareWeight,
  type DrillConfig, type DrillStats,
} from '../../src/drills/drillStats';

const cfg: DrillConfig = { mode: 'find', timed: false, orientation: 'white', showLabels: true };

beforeEach(() => localStorage.clear());

describe('drillStats', () => {
  test('weight grows with misses', () => {
    expect(squareWeight(undefined)).toBe(1);
    expect(squareWeight({ hits: 0, misses: 1 })).toBeCloseTo(2.5);
    expect(squareWeight({ hits: 9, misses: 0 })).toBe(1);
  });
  test('pickSquare never returns excluded square', () => {
    for (let i = 0; i < 200; i++) expect(pickSquare({}, Math.random, 'e4')).not.toBe('e4');
  });
  test('pickSquare prefers missed squares', () => {
    const stats: DrillStats = { f6: { hits: 0, misses: 20 } };
    let f6 = 0;
    for (let i = 0; i < 2000; i++) if (pickSquare(stats, Math.random) === 'f6') f6++;
    expect(f6).toBeGreaterThan((2000 / 64) * 2);
  });
  test('best score only saved when higher', () => {
    const k = bestKey({ ...cfg, timed: true });
    expect(k).toBe('find|timed|white|labels');
    expect(saveBestIfHigher(k, 10)).toBe(true);
    expect(saveBestIfHigher(k, 7)).toBe(false);
    expect(loadBest(k)).toBe(10);
    expect(loadBest('other')).toBe(0);
  });
  test('stats persist per mode', () => {
    saveDrillStats('name', { a1: { hits: 2, misses: 1 } });
    expect(loadDrillStats('name')).toEqual({ a1: { hits: 2, misses: 1 } });
    expect(loadDrillStats('find')).toEqual({});
  });
});
