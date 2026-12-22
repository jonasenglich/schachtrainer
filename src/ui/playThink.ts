import type { EngineLine } from '../engine/engineClient';
import type { Game } from '../play/game';
import { chooseEngineMove } from '../play/strength';
import { DEPTHS, type EngineHost } from './playEngine';

/** Antwortet die KI so lange nicht, gilt sie als ausgefallen (Neustart per Knopf). */
export const THINK_LIMIT_MS = 20_000;
/** So lange dauert ein KI-Zug mindestens, damit man ihm folgen kann. */
const MIN_THINK_MS = 400;
/** Kommt ein Zeitgeber so viel zu spät, war die App eingefroren. */
const FROZEN_MS = 2_000;
/** Ab hier (Hundertstel Bauern) steht eine Seite klar besser und meidet das Remis … */
const CLEARLY_BETTER = 150;
/** … solange auch der andere Zug noch so viel Vorteil behält. */
const STILL_BETTER = 100;

const points = ({ score }: EngineLine): number =>
  score.kind === 'cp' ? score.value : score.value > 0 ? 10_000 : -10_000;

/**
 * Die Engine kennt nur die Stellung, nicht den Verlauf. Führt `uci` zur dritten Wiederholung, obwohl die
 * Seite am Zug klar besser steht, kommt hier die beste andere Linie zurück, sonst null.
 */
export function insteadOfRepeat(game: Game, uci: string, lines: EngineLine[]): EngineLine | null {
  if (!lines[0] || points(lines[0]) < CLEARLY_BETTER || !game.wouldRepeat(uci)) return null;
  return lines.find((l) => l.pv.length > 0 && points(l) >= STILL_BETTER && !game.wouldRepeat(l.pv[0])) ?? null;
}

/** Ruft `onExpire` nach `ms`; Zeit, in der iOS die App angehalten hat, zählt nicht. */
function createWatchdog(ms: number, onExpire: () => void): { start(): void; stop(): void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  function arm(): void {
    if (timer !== null) clearTimeout(timer);
    const due = Date.now() + ms;
    timer = setTimeout(() => {
      if (Date.now() > due + FROZEN_MS) { arm(); return; }
      stop();
      onExpire();
    }, ms);
  }
  const onVisible = (): void => { if (timer !== null && document.visibilityState !== 'hidden') arm(); };
  function stop(): void {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    document.removeEventListener('visibilitychange', onVisible);
  }
  return {
    start() { arm(); document.addEventListener('visibilitychange', onVisible); },
    stop,
  };
}

export interface Thinker {
  /** Lässt die KI zur aktuellen Stellung ziehen; `onMove` bekommt einen noch gültigen Zug. */
  start(): void;
  /** Danach kommt von einer laufenden Aufgabe nichts mehr. */
  cancel(): void;
}

export function createThinker(game: Game, host: EngineHost, onMove: (uci: string | null) => void): Thinker {
  let job = 0;
  let pause: ReturnType<typeof setTimeout> | null = null;
  const watchdog = createWatchdog(THINK_LIMIT_MS, () => { if (host.engine) host.fail(host.engine); });

  function cancel(): void {
    job++;
    watchdog.stop();
    if (pause !== null) clearTimeout(pause);
    pause = null;
  }

  async function run(): Promise<void> {
    const mine = job;
    const stale = () => mine !== job;
    const { engine, analyst } = host;
    if (!engine) return;
    const began = Date.now();
    watchdog.start();
    try {
      // Erst das Erklären abbrechen, damit es der Antwort der KI nicht in die Quere kommt.
      await analyst?.stop().catch(() => {});
      if (stale()) return;
      let uci = await chooseEngineMove(engine, game.fen, game.strength);
      if (stale()) return;
      if (uci && game.wouldRepeat(uci)) {
        const lines = await engine.analyze(game.fen, DEPTHS[0], () => {});
        if (stale()) return;
        uci = insteadOfRepeat(game, uci, lines ?? [])?.pv[0] ?? uci;
      }
      watchdog.stop();
      const wait = Math.min(MIN_THINK_MS, MIN_THINK_MS - (Date.now() - began));
      if (wait > 0) await new Promise<void>((resolve) => { pause = setTimeout(resolve, wait); });
      if (stale()) return;
      onMove(uci);
    } catch {
      host.fail(engine);
    }
  }

  return { start() { cancel(); void run(); }, cancel };
}
