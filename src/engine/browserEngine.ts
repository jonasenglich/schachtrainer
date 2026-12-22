import { EngineClient, type EngineTransport } from './engineClient';

const ENGINE_FILE = 'engine/stockfish-19-lite-single.js';

/**
 * Stockfish 19 (lite, single-threaded) im Web Worker. Braucht weder SharedArrayBuffer noch
 * Cross-Origin-Isolation; die .wasm liegt neben der .js (siehe scripts/copy-engine.mjs).
 */
export function createBrowserEngine(): EngineClient {
  const worker = new Worker(import.meta.env.BASE_URL + ENGINE_FILE);
  const transport: EngineTransport = {
    post: cmd => worker.postMessage(cmd),
    onLine: cb => worker.addEventListener('message', (e: MessageEvent) => {
      if (typeof e.data === 'string') cb(e.data);
    }),
    onError: cb => {
      const fail = () => cb(new Error('KI nicht verfügbar'));
      worker.addEventListener('error', fail);
      worker.addEventListener('messageerror', fail);
    },
    terminate: () => worker.terminate(),
  };
  return new EngineClient(transport);
}
