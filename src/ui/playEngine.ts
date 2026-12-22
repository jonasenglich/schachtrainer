import { createAnalyst, type Analyst } from '../engine/analyst';
import type { EngineClient } from '../engine/engineClient';

/** Rechentiefen für Erklärungen: erst schnell, dann genauer. */
export const DEPTHS = [12, 16];

/** Die eine Engine des Bildschirms samt Analyst; kann nach einem Ausfall neu gestartet werden. */
export interface EngineHost {
  readonly state: 'starting' | 'ready' | 'failed';
  readonly engine: EngineClient | null;
  readonly analyst: Analyst | null;
  /** Meldet einen Ausfall; Meldungen zu einer schon ersetzten Engine zählen nicht. */
  fail(which: EngineClient): void;
  start(): void;
  dispose(): void;
}

export function createEngineHost(create: () => EngineClient, onChange: () => void): EngineHost {
  let state: EngineHost['state'] = 'starting';
  let engine: EngineClient | null = null;
  let analyst: Analyst | null = null;
  let disposed = false;

  function drop(): void {
    const old = engine;
    engine = null;
    analyst = null;
    try { old?.dispose(); } catch { /* schon weg */ }
  }
  function failNow(): void {
    drop();
    state = 'failed';
    if (!disposed) onChange();
  }

  const host: EngineHost = {
    get state() { return state; },
    get engine() { return engine; },
    get analyst() { return analyst; },
    fail(which) { if (!disposed && which === engine) failNow(); },
    start() {
      if (disposed) return;
      drop();
      state = 'starting';
      let mine: EngineClient;
      try {
        mine = create();
        engine = mine;
        analyst = createAnalyst(mine, DEPTHS);
      } catch {
        failNow();
        return;
      }
      mine.init().then(() => {
        if (disposed || mine !== engine) return;
        state = 'ready';
        onChange();
      }, () => host.fail(mine));
    },
    dispose() {
      disposed = true;
      drop();
    },
  };
  return host;
}
