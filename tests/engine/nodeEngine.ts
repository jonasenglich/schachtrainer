import type { EngineTransport } from '../../src/engine/engineClient';

// Das Projekt hat keine @types/node; createRequire deshalb hier lokal typisiert.
type NodeRequire = ((id: string) => unknown) & { cache: Record<string, unknown> };
const { createRequire } = (await import(/* @vite-ignore */ 'node:module' as string)) as {
  createRequire(url: string): NodeRequire;
};
const requireNode = createRequire(import.meta.url);

type NodeStockfish = { processCommand(cmd: string): void; terminate(): void };
type StockfishFactory = ((variant: string, onLine: (line: string) => void) => NodeStockfish) & {
  findEngine(variant: string): string;
};
const stockfish = requireNode('stockfish') as StockfishFactory;
const ENGINE_FILE = stockfish.findEngine('lite-single');

/**
 * Echter Stockfish (lite-single) in Node hinter dem EngineTransport.
 * Eigenheiten der Node-Schnittstelle:
 * - Das Engine-Modul ist ein Singleton und überschreibt beim ersten Start sein `module.exports`;
 *   für eine frische Engine pro Test wird es deshalb aus dem require-Cache genommen.
 * - `quit` ruft `process.exit()` auf und wird hier nicht weitergereicht; `terminate` schickt
 *   stattdessen `stop`, damit keine verwaiste Suche weiterrechnet.
 */
export function nodeTransport(onPost: (cmd: string) => void = () => {}): EngineTransport {
  delete requireNode.cache[ENGINE_FILE];
  let listener: (line: string) => void = () => {};
  let alive = true;
  const sf = stockfish('lite-single', line => { if (alive) listener(line); });
  return {
    post: cmd => {
      if (!alive || cmd === 'quit') return;
      onPost(cmd);
      sf.processCommand(cmd);
    },
    onLine: cb => { listener = cb; },
    terminate: () => {
      if (!alive) return;
      sf.processCommand('stop');
      alive = false;
      sf.terminate();
    },
  };
}
