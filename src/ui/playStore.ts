import type { Side } from '../explain/types';
import { Game, type ExplainMode } from '../play/game';
import { STRENGTHS } from '../play/strength';
import { loadJson, saveJson } from '../storage/store';

const PREFS_KEY = 'schach.play.prefs';
const GAME_KEY = 'schach.play.game';

export type ColorChoice = Side | 'random';
export interface PlayPrefs { color: ColorChoice; strength: number; explain: ExplainMode }

/** Letzte Auswahl; fehlende oder unbekannte Werte fallen auf den Standard zurück. */
export function loadPrefs(): PlayPrefs {
  const stored = loadJson<unknown>(PREFS_KEY, null);
  const raw = (typeof stored === 'object' && stored !== null ? stored : {}) as Partial<Record<keyof PlayPrefs, unknown>>;
  return {
    color: raw.color === 'b' || raw.color === 'random' ? raw.color : 'w',
    strength: STRENGTHS.find((s) => s.id === raw.strength)?.id ?? STRENGTHS[0].id,
    explain: raw.explain === 'after' ? 'after' : 'live',
  };
}

export function savePrefs(p: PlayPrefs): void {
  saveJson(PREFS_KEY, p);
}

/** Letzte Partie (auch eine beendete); null, wenn keine da oder beschädigt ist. */
export function loadGame(): Game | null {
  const g = Game.restore(loadJson<unknown>(GAME_KEY, null));
  return g && STRENGTHS.some((s) => s.id === g.strength) ? g : null;
}

export function saveGame(g: Game): void {
  saveJson(GAME_KEY, g.toData());
}
