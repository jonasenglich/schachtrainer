import { test, expect } from 'vitest';
import { MoveTree } from '../../src/chess/moveTree';

test('play builds mainline and reuses existing child', () => {
  const t = new MoveTree();
  t.play('e2e4'); t.play('e7e5');
  t.back();
  const again = t.play('e7e5');
  expect(t.root.children[0].children).toHaveLength(1);
  expect(again).toBe(t.root.children[0].children[0]);
});
test('illegal move returns null and keeps position', () => {
  const t = new MoveTree(); const fen = t.current.fen;
  expect(t.play('e2e5')).toBeNull(); expect(t.current.fen).toBe(fen);
  expect(t.play('')).toBeNull(); expect(t.play('zz')).toBeNull();
  expect(t.current.fen).toBe(fen);
});
test('alternative move creates a side line', () => {
  const t = new MoveTree();
  t.play('e2e4'); t.play('e7e5'); t.back();
  const side = t.play('c7c5')!;
  expect(t.isMainline(side)).toBe(false);
  expect(t.siblings(side).map(n => n.san)).toEqual(['e5']);
  expect(t.line().map(n => n.san)).toEqual(['e4', 'c5']);
});
test('back to mainline target is branch parent', () => {
  const t = new MoveTree();
  t.play('e2e4'); t.play('e7e5'); t.play('g1f3'); t.toStart(); t.play('e2e4'); t.play('c7c5'); t.play('g1f3');
  expect(t.mainlineNodeAt(t.current).san).toBe('e4');
});
test('mainlineNodeAt on mainline node returns itself', () => {
  const t = new MoveTree();
  const n = t.play('e2e4')!;
  expect(t.mainlineNodeAt(n)).toBe(n);
});
test('line includes main continuation after current', () => {
  const t = new MoveTree();
  t.play('e2e4'); t.play('e7e5'); t.play('g1f3'); t.toStart(); t.forward();
  expect(t.line().map(n => n.san)).toEqual(['e4', 'e5', 'Nf3']);
});
test('navigation bounds', () => {
  const t = new MoveTree();
  expect(t.back()).toBe(false); expect(t.forward()).toBe(false);
});
test('toEnd and promotion', () => {
  const t = new MoveTree('8/4P3/8/8/8/8/k7/4K3 w - - 0 1');
  expect(t.play('e7e8q')!.san).toBe('e8=Q');
  t.toStart(); t.toEnd();
  expect(t.current.san).toBe('e8=Q');
});
test('custom start fen', () => {
  const fen = '8/4P3/8/8/8/8/k7/4K3 w - - 0 1';
  expect(new MoveTree(fen).current.fen).toBe(fen);
  expect(() => new MoveTree('kaputt')).toThrow();
});
