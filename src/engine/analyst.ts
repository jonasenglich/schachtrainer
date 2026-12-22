import { Chess } from 'chess.js';
import type { PositionAnalysis } from '../explain/types';
import type { EngineClient, EngineLine } from './engineClient';

export interface Analyst {
  /** Tiefstes fertiges Ergebnis zu dieser Stellung (optional genau in dieser Tiefe). */
  cached(fen: string, depth?: number): PositionAnalysis | null;
  /**
   * Analysiert die Stellungen in der gegebenen Reihenfolge, erst alle in Tiefe 12, dann alle in Tiefe 16.
   * Fertiges kommt aus dem Zwischenspeicher (sofort gemeldet). `onUpdate` meldet Zwischenstände
   * (done=false, nur für fens[0]) und jedes fertige Ergebnis (done=true). Ein neuer Aufruf löst den alten ab
   * (dessen Promise löst mit false auf, keine Meldungen mehr); true = alles fertig. Lehnt nur bei Engine-Fehler ab.
   */
  focus(fens: string[], onUpdate: (a: PositionAnalysis, done: boolean) => void): Promise<boolean>;
  /** Bricht die laufende Arbeit ab. */
  stop(): Promise<void>;
}

const MAX_POSITIONS = 300;

interface Job { cancel(): void }

function hasNoMoves(fen: string): boolean {
  try { return new Chess(fen).moves().length === 0; } catch { return false; }
}

/** Eine abgebrochene Suche hat mindestens eine Linie unter der verlangten Tiefe (oder gar keine). */
function isComplete(lines: EngineLine[], depth: number): boolean {
  return lines.length > 0 && lines.every(l => l.depth >= depth);
}

export function createAnalyst(engine: EngineClient, depths: number[] = [12, 16]): Analyst {
  /** Je Stellung ein Ergebnis pro Tiefe; älteste Benutzung zuerst. */
  const cache = new Map<string, Map<number, PositionAnalysis>>();
  let active: Job | null = null;
  /** Eigene Suche, die gerade in der Engine läuft. */
  let search: Promise<unknown> | null = null;

  function cached(fen: string, depth?: number): PositionAnalysis | null {
    const entry = cache.get(fen);
    if (!entry) return null;
    cache.delete(fen);
    cache.set(fen, entry);
    return entry.get(depth ?? Math.max(...entry.keys())) ?? null;
  }

  function store(a: PositionAnalysis): void {
    const entry = cache.get(a.fen) ?? new Map<number, PositionAnalysis>();
    entry.set(a.depth, a);
    cache.delete(a.fen);
    cache.set(a.fen, entry);
    if (cache.size > MAX_POSITIONS) cache.delete(cache.keys().next().value!);
  }

  async function run(
    job: Job, fens: string[], onUpdate: (a: PositionAnalysis, done: boolean) => void,
  ): Promise<boolean> {
    const live = () => active === job;
    const todo: Array<{ fen: string; depth: number }> = [];
    for (const depth of depths) {
      for (const fen of new Set(fens)) {
        if (!cached(fen, depth) && hasNoMoves(fen)) store({ fen, depth, lines: [] });
        const known = cached(fen, depth);
        if (!known) { todo.push({ fen, depth }); continue; }
        onUpdate(known, true);
        if (!live()) return false;
      }
    }
    if (todo.length === 0) {
      if (search) void engine.stop();
      return true;
    }

    await engine.init();
    for (const { fen, depth } of todo) {
      if (!live()) return false;
      let shown = cached(fen)?.depth ?? 0;
      const mine = engine.analyze(fen, depth, lines => {
        const d = lines[0]?.depth ?? 0;
        // Nur vollständige Sätze, nie flacher als schon gezeigt; die Zieltiefe kommt gleich als fertig.
        if (!live() || fen !== fens[0] || d <= shown || d >= depth || lines.some(l => l.depth !== d)) return;
        shown = d;
        onUpdate({ fen, depth: d, lines }, false);
      });
      search = mine;
      let lines: EngineLine[] | null;
      try { lines = await mine; } finally { if (search === mine) search = null; }
      if (!live() || !lines || !isComplete(lines, depth)) return false;
      const result = { fen, depth, lines };
      store(result);
      onUpdate(result, true);
    }
    return live();
  }

  return {
    cached,
    focus(fens, onUpdate) {
      return new Promise<boolean>((resolve, reject) => {
        const job: Job = { cancel: () => resolve(false) };
        const previous = active;
        active = job;
        previous?.cancel();
        const end = () => { if (active === job) active = null; };
        run(job, fens, onUpdate).then(
          ok => { end(); resolve(ok); },
          (err: unknown) => {
            end();
            if (engine.isDisposed) resolve(false); else reject(err);
          },
        );
      });
    },
    async stop() {
      active?.cancel();
      active = null;
      if (search) await engine.stop();
    },
  };
}
