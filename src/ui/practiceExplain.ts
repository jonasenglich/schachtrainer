import { Chess } from 'chess.js';
import { createAnalyst, type Analyst } from '../engine/analyst';
import type { EngineClient } from '../engine/engineClient';
import { explainMove } from '../explain/explain';
import type { Explanation, MoveContext, PieceType, PositionAnalysis } from '../explain/types';
import type { ExplainLevel } from '../settings';
import { spoilerTest, withoutSolution } from './practiceSpoiler';

/** `reply`: stärkste Antwort des Gegners laut KI (UCI). */
export type ExplainUpdate =
  | { kind: 'message'; text: string }
  | { kind: 'explained'; explanation: Explanation; reply: string | null };

export interface ExplainOptions {
  /** Name der Eröffnung, wenn der Zug Theorie ist. */
  theory?: string;
  /** Gesuchter Zug (UCI), der nicht verraten werden darf. */
  hide?: string | null;
}

export interface MoveExplainer {
  /** Erklärt den Zug nach `history`; meldet erst die schnelle, dann die genauere Fassung. Löst einen älteren Auftrag ab. */
  explain(history: string[], uci: string, options: ExplainOptions, onUpdate: (u: ExplainUpdate) => void): void;
  cancel(): void;
  destroy(): void;
}

const FAILED = 'Die KI ist nicht verfügbar, darum gibt es keine Erklärung. Üben geht trotzdem.';
const NOTHING = 'Dazu kann die KI gerade nichts Sicheres sagen.';

interface Task {
  history: string[]; uci: string; options: ExplainOptions; onUpdate: (u: ExplainUpdate) => void;
  fen: string; fenAfter: string; over: boolean; prev: MoveContext['prev'];
}

function toTask(history: string[], uci: string, options: ExplainOptions, onUpdate: Task['onUpdate']): Task | null {
  const c = new Chess();
  let prev: MoveContext['prev'] = null;
  const step = (u: string) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  try {
    for (const u of history) prev = { uci: u, captured: (step(u).captured as PieceType | undefined) ?? null };
    const fen = c.fen();
    step(uci);
    return { history: [...history], uci, options, onUpdate, fen, fenAfter: c.fen(), over: c.isGameOver(), prev };
  } catch {
    return null;
  }
}

/** Rechnet Erklärungen zu einzelnen Zügen. Fällt die KI aus, kommt nur noch eine Meldung. */
export function createMoveExplainer(createEngine: () => EngineClient, level: ExplainLevel): MoveExplainer {
  let state: 'starting' | 'ready' | 'failed' = 'starting';
  let engine: EngineClient | null = null;
  let analyst: Analyst | null = null;
  let task: Task | null = null;
  let destroyed = false;

  function drop(): void {
    try { engine?.dispose(); } catch { /* schon weg */ }
    engine = null;
    analyst = null;
  }
  function fail(): void {
    if (destroyed || state === 'failed') return;
    state = 'failed';
    drop();
    task?.onUpdate({ kind: 'message', text: FAILED });
  }

  function compute(t: Task): void {
    if (!analyst) return;
    const befores = new Map<number, PositionAnalysis>();
    const afters = new Map<number, PositionAnalysis>();
    let shown = false;
    const hide = t.options.hide ?? null;
    const spoils = hide ? spoilerTest(t.fen, hide, t.uci) : () => false;
    const stale = () => destroyed || task !== t;
    const onUpdate = (a: PositionAnalysis, done: boolean): void => {
      if (!done || stale()) return;
      if (a.fen === t.fen) befores.set(a.depth, a);
      else if (a.fen === t.fenAfter) afters.set(a.depth, a);
      else return;
      const before = befores.get(a.depth); // nur gleiche Tiefen vergleichen
      const after = t.over ? null : afters.get(a.depth);
      if (!before || after === undefined) return;
      let explanation: Explanation | null = null;
      try {
        explanation = explainMove({
          fen: t.fen, uci: t.uci, before, after, prev: t.prev, history: t.history, level,
          theory: t.options.theory ?? null, hideBetter: hide !== null,
        });
      } catch (err) {
        console.error(err);
      }
      if (!explanation) return;
      shown = true;
      const reply = after?.lines[0]?.pv[0];
      t.onUpdate({
        kind: 'explained',
        explanation: hide ? withoutSolution(explanation, spoils) : explanation,
        reply: reply && !spoils(`${reply.slice(0, 2)} ${reply.slice(2, 4)}`.toUpperCase()) ? reply : null,
      });
    };
    analyst.focus(t.over ? [t.fen] : [t.fen, t.fenAfter], onUpdate).then((complete) => {
      if (complete && !shown && !stale()) t.onUpdate({ kind: 'message', text: NOTHING });
    }, fail);
  }

  try {
    engine = createEngine();
    analyst = createAnalyst(engine);
    engine.init().then(() => {
      if (destroyed || state === 'failed') return;
      state = 'ready';
      if (task) compute(task);
    }, fail);
  } catch {
    fail();
  }

  function cancel(): void {
    if (!task) return;
    task = null;
    if (state === 'ready') analyst?.stop().catch(() => {});
  }

  return {
    explain(history, uci, options, onUpdate) {
      task = toTask(history, uci, options, onUpdate);
      if (!task || destroyed) return;
      if (state === 'failed') { onUpdate({ kind: 'message', text: FAILED }); return; }
      onUpdate({ kind: 'message', text: state === 'starting' ? 'KI startet …' : 'KI rechnet …' });
      if (state === 'ready') compute(task);
    },
    cancel,
    destroy() {
      cancel();
      destroyed = true;
      drop();
    },
  };
}
