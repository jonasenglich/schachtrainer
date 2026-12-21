import { describe, expect, test } from 'vitest';
import { answer, finish, next, startDrill, TIMED_SECONDS, type DrillConfig } from '../../src/drills/coordDrill';

const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };
const cfg: DrillConfig = { mode: 'find', timed: false, orientation: 'white', showLabels: true };

describe('coordDrill', () => {
  test('timed constant', () => expect(TIMED_SECONDS).toBe(30));
  test('correct answer scores and locks', () => {
    const s = startDrill(cfg, {}, seq(0.5));
    const r = answer(s, s.target.toUpperCase());
    expect(r).toEqual({ correct: true, expected: s.target, ignored: false });
    expect(s.score).toBe(1); expect(s.stats[s.target]!.hits).toBe(1); expect(s.locked).toBe(true);
  });
  test('wrong answer records miss', () => {
    const s = startDrill(cfg, {}, seq(0.5));
    const wrong = s.target === 'a1' ? 'b1' : 'a1';
    const r = answer(s, wrong);
    expect(r.correct).toBe(false); expect(s.score).toBe(0); expect(s.stats[s.target]!.misses).toBe(1);
  });
  test('unparseable answer is a miss', () => {
    const s = startDrill(cfg, {}, seq(0.5));
    const r = answer(s, 'zz');
    expect(r).toEqual({ correct: false, expected: s.target, ignored: false });
    expect(s.stats[s.target]!.misses).toBe(1); expect(s.locked).toBe(true);
  });
  test('answer after finish or while locked is ignored', () => {
    const s = startDrill(cfg, {}, seq(0.5));
    answer(s, s.target);
    expect(answer(s, s.target).ignored).toBe(true); expect(s.score).toBe(1);
    next(s, seq(0.1)); finish(s);
    expect(answer(s, s.target).ignored).toBe(true); expect(s.score).toBe(1);
  });
  test('next never repeats target', () => {
    const s = startDrill(cfg, {}, Math.random);
    for (let i = 0; i < 100; i++) {
      const prev = s.target; answer(s, prev); next(s, Math.random);
      expect(s.target).not.toBe(prev); expect(s.locked).toBe(false);
    }
  });
});
