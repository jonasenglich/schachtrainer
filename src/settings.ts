import type { Orientation } from './board/board';
import { loadJson, saveJson } from './storage/store';

export type ExplainLevel = 'einsteiger' | 'fortgeschritten' | 'stark';

export interface Settings {
  showLabels: boolean;
  orientation: Orientation;
  explainLevel: ExplainLevel;
}

export const DEFAULT_SETTINGS: Settings = {
  showLabels: true,
  orientation: 'white',
  explainLevel: 'einsteiger',
};

const KEY = 'schach.settings';
const ORIENTATIONS: readonly Orientation[] = ['white', 'black'];
const EXPLAIN_LEVELS: readonly ExplainLevel[] = ['einsteiger', 'fortgeschritten', 'stark'];

/** Lädt die Einstellungen; fehlende oder falsch typisierte Werte fallen auf den Standard zurück. */
export function loadSettings(): Settings {
  const stored = loadJson<Partial<Record<keyof Settings, unknown>>>(KEY, {});
  const raw = typeof stored === 'object' && stored !== null ? stored : {};
  return {
    showLabels: typeof raw.showLabels === 'boolean' ? raw.showLabels : DEFAULT_SETTINGS.showLabels,
    orientation: ORIENTATIONS.includes(raw.orientation as Orientation)
      ? (raw.orientation as Orientation)
      : DEFAULT_SETTINGS.orientation,
    explainLevel: EXPLAIN_LEVELS.includes(raw.explainLevel as ExplainLevel)
      ? (raw.explainLevel as ExplainLevel)
      : DEFAULT_SETTINGS.explainLevel,
  };
}

export function saveSettings(s: Settings): void {
  saveJson(KEY, s);
}
