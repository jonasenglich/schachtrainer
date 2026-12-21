import { beforeEach, expect, test, vi } from 'vitest';
import { loadJson, saveJson } from '../../src/storage/store';

beforeEach(() => localStorage.clear());

test('missing key returns fallback', () => expect(loadJson('schach.x', 5)).toBe(5));

test('round trip', () => {
  saveJson('schach.x', { a: 1 });
  expect(loadJson('schach.x', null)).toEqual({ a: 1 });
});

test('corrupt json returns fallback', () => {
  localStorage.setItem('schach.x', '{kaputt');
  expect(loadJson('schach.x', 7)).toBe(7);
});

test('getItem throwing returns fallback', () => {
  const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Privatmodus'); });
  expect(loadJson('schach.x', 3)).toBe(3);
  spy.mockRestore();
});

test('setItem throwing is swallowed', () => {
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota'); });
  expect(() => saveJson('schach.x', 1)).not.toThrow();
  spy.mockRestore();
});
