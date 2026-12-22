// Kopiert Stockfish (lite, single-threaded) aus node_modules nach public/engine/,
// damit Vite die Dateien ausliefert und der Service Worker sie vorab speichert.
// Läuft bei postinstall, predev und prebuild.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'node_modules', 'stockfish', 'bin');
const destDir = join(root, 'public', 'engine');
const files = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];

const missing = files.filter(f => !existsSync(join(srcDir, f)));
if (missing.length > 0) {
  console.error(
    `copy-engine: Stockfish-Dateien fehlen in ${srcDir}: ${missing.join(', ')}\n` +
      'Bitte "npm install" ausführen (Paket stockfish@19.0.2).',
  );
  process.exit(1);
}

mkdirSync(destDir, { recursive: true });
for (const f of files) copyFileSync(join(srcDir, f), join(destDir, f));
console.log(`copy-engine: ${files.length} Dateien nach public/engine/ kopiert.`);
