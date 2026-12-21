import { beforeEach, expect, test } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../src/settings';

beforeEach(() => localStorage.clear());

test('corrupt json falls back to defaults', () => {
  localStorage.setItem('schach.settings', '{kaputt');
  expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
});

test('partial settings are merged with defaults', () => {
  localStorage.setItem('schach.settings', JSON.stringify({ showLabels: false }));
  expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, showLabels: false });
});

test('wrong types fall back to default per key', () => {
  localStorage.setItem('schach.settings', JSON.stringify({ showLabels: 'ja', orientation: 'green', explainLevel: 42 }));
  expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
});

test('saved settings are loaded back', () => {
  const s = { showLabels: false, orientation: 'black' as const, explainLevel: 'stark' as const };
  saveSettings(s);
  expect(loadSettings()).toEqual(s);
});
