// Erzeugt src/openings/data.json aus den Eröffnungsdaten von Lichess.
//
// Quelle:  https://github.com/lichess-org/chess-openings (a.tsv … e.tsv, Zweig master)
// Lizenz:  CC0 1.0 (gemeinfrei)
// Abruf:   22.12.2026
//
// Aufruf:  node scripts/build-openings.mjs <Ordner mit a.tsv … e.tsv>
// Das Ergebnis wird eingecheckt; App und Build brauchen dafür kein Netz.
//
// Format von data.json:
//   lines:  "ECO|Name|n|restliche Züge (UCI)", nach Zügen sortiert; die ersten n Züge wie in der Zeile davor.
//   same:   [i, j, …] Stellung i ist dieselbe wie die frühere Stellung j (Zugumstellung). Stellungen sind
//           in der Reihenfolge nummeriert, in der `lines` neue Züge bringt; 0 ist die Grundstellung.
//   extra:  "i Zug j": legaler Zug, der ohne eigene Buchlinie von i in die Buchstellung j führt.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const dir = process.argv[2];
if (!dir) {
  console.error('Aufruf: node scripts/build-openings.mjs <Ordner mit a.tsv … e.tsv>');
  process.exit(1);
}
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'openings', 'data.json');

const uciOf = m => m.from + m.to + (m.promotion ?? '');
const keyOf = chess => chess.fen().split(' ').slice(0, 4).join(' ');

function fail(msg) {
  console.error(`build-openings: ${msg}`);
  process.exit(1);
}

const openings = [];
for (const letter of 'abcde') {
  const rows = readFileSync(join(dir, `${letter}.tsv`), 'utf8').split(/\r?\n/).filter(Boolean);
  if (rows[0] !== 'eco\tname\tpgn') fail(`${letter}.tsv: unerwartete Kopfzeile`);
  rows.slice(1).forEach((row, i) => {
    const where = `${letter}.tsv Zeile ${i + 2}`;
    const [eco, name, pgn, ...rest] = row.split('\t');
    if (!/^[A-E]\d\d$/.test(eco) || !name || !pgn || rest.length || name.includes('|')) fail(`${where}: ${row}`);
    const chess = new Chess();
    for (const san of pgn.split(/\s+/).filter(t => !/^\d+\.+$/.test(t))) {
      try { chess.move(san); } catch { fail(`${where}: illegaler Zug ${san} in ${pgn}`); }
    }
    openings.push({ eco, name, moves: chess.history({ verbose: true }).map(uciOf) });
  });
}
for (const o of openings) o.id = o.moves.join(' ');
openings.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

const lines = [];
const same = [];
const byKey = new Map();
const nodes = [];
function addNode(chess, ply) {
  const index = nodes.length;
  const key = keyOf(chess);
  const first = byKey.get(key);
  if (first === undefined) byKey.set(key, index);
  else same.push(index, first);
  nodes.push({ key, ply, canon: first ?? index, fen: chess.fen(), moves: new Set() });
  return index;
}
addNode(new Chess(), 0);

let prev = { moves: [], path: [0] };
for (const o of openings) {
  if (o.id === prev.id) fail(`doppelte Zugfolge: ${o.id} (${o.name})`);
  let n = 0;
  while (n < prev.moves.length && prev.moves[n] === o.moves[n]) n++;
  o.path = prev.path.slice(0, n + 1);
  const chess = new Chess(nodes[o.path[n]].fen);
  for (const uci of o.moves.slice(n)) {
    nodes[nodes[o.path.at(-1)].canon].moves.add(uci);
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    o.path.push(addNode(chess, o.path.length));
  }
  lines.push(`${o.eco}|${o.name}|${n}|${o.moves.slice(n).join(' ')}`);
  prev = o;
}

const extra = [];
nodes.forEach((node, i) => {
  if (node.canon !== i) return;
  for (const m of new Chess(node.fen).moves({ verbose: true })) {
    const uci = uciOf(m);
    const target = byKey.get(m.after.split(' ').slice(0, 4).join(' '));
    // Nur vorwärts: Hin- und Herziehen zurück in eine frühere Stellung ist keine Theorie.
    if (target === undefined || node.moves.has(uci) || nodes[target].ply <= node.ply) continue;
    if (process.argv.includes('--extra')) console.log(node.ply, nodes[target].ply, node.key, m.san);
    extra.push(`${i} ${uci} ${target}`);
  }
});

const list = items => `[\n${items.map(x => JSON.stringify(x)).join(',\n')}\n]`;
writeFileSync(out, `{\n"lines": ${list(lines)},\n"same": ${JSON.stringify(same)},\n"extra": ${list(extra)}\n}\n`);
console.log(`build-openings: ${openings.length} Eröffnungen, ${byKey.size} Stellungen (${same.length / 2} Zugumstellungen, ${extra.length} Zusatzzüge)`);
