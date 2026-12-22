# Stufe 2: Schach-KI und Analysebrett mit „Was wenn …?“ – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein Analysebrett, auf dem Jonas Züge für beide Seiten ausprobiert (tippen, ziehen oder eintippen, z. B. „Sg5“). Stockfish rechnet direkt auf dem iPhone und zeigt Bewertung, Einschätzung in Worten und die drei besten Fortsetzungen. Ausprobierte Züge werden zu Nebenvarianten, zurück zur Hauptlinie geht es mit einem Tipp.

**Architecture:** Reine Logik-Module mit Tests: Notation, Zugbaum, UCI-Parser, Engine-Client und Bewertungstext. Der Engine-Client ist transportunabhängig. Im Browser spricht er per `postMessage` mit einem Web Worker (Stockfish 19 lite single-threaded), in Tests mit dem echten Stockfish über Node. Das Brett aus Stufe 1 bekommt Ziehen per Finger, Punkte für erlaubte Zielfelder, Pfeile und eine Markierung für den letzten Zug. Eine Eingabe-Steuerung verbindet Brett und Zugregeln, der neue Bildschirm „Analyse“ setzt alles zusammen.

**Tech Stack:** wie Stufe 1, dazu `chess.js` 1.4 (BSD-2) und `stockfish` 19.0.2 (npm, GPL-3; Dateien `bin/stockfish-19-lite-single.js` + `.wasm`).

**Spec:** `docs/superpowers/specs/2026-12-21-schachtrainer-design.md` (Ziel 3 „Was wenn …?“, Reihenfolge Schritt 2)

## Global Constraints

- Alle Regeln aus Stufe 1 gelten weiter: Deutsch, iPhone 13 Safari/standalone, Tippflächen ≥ 44 px, `touch-action: manipulation`, offline, keine API-Keys, Basis-Pfad `/schachtrainer/`, Git-E-Mail `jonas.englich@gmail.com`.
- **Notation (Festlegung):** Züge werden in deutscher Kurznotation angezeigt, **Felder immer in Großbuchstaben**: `SF3`, `LxC4`, `E4`, `exD5`, `O-O`, `E8=D+`, `DxH7#` (nur das Zielfeld groß; Linien-Buchstaben davor bleiben klein, sonst wäre `dxE5` vom Damenzug `DxE5` nicht zu unterscheiden). Figuren: K König, D Dame, T Turm, L Läufer, S Springer; Bauern haben keinen Buchstaben.
- **Eingabe** von Zügen nimmt jede Schreibweise an: deutsch oder englisch (`Sg5`, `Ng5`, `SG5`, `sg5`), mit oder ohne `x`, `+`, `#`, Leerzeichen; Rochade `O-O`/`0-0`; UCI (`g1f3`).
- **Bewertung** wird immer aus Sicht von Weiß angezeigt (`+0,4` heißt Weiß steht besser), mit deutschem Dezimalkomma, eine Nachkommastelle.
- Engine: **nur** `stockfish-19-lite-single` (keine Cross-Origin-Isolation nötig). Er läuft in einem Web Worker; die Oberfläche darf nie hängen.
- Engine-Dateien werden beim `npm install` aus `node_modules/stockfish/bin/` nach `public/engine/` kopiert (nicht eingecheckt) und vom Service Worker vorab gespeichert.
- Analyse-Einstellungen: MultiPV 3, `go depth 18`. Zwischenstände werden laufend angezeigt. Ein neuer Zug bricht die laufende Rechnung ab.

## Review Focus

1. **Schnelles Hin-und-her-Tippen** (Zug, zurück, Zug …): Alte Engine-Ergebnisse dürfen nie zur neuen Stellung angezeigt werden. Abgedeckt durch den Test `engineClient > superseded analysis never reports again` in Task 4 und `analysisScreen > stale engine lines are ignored` in Task 7.
2. **Bauernumwandlung** per Tippen, Ziehen und Eingabe (`e8=D`, `e8d`, `e7e8q`): Die App fragt nach der Figur bzw. nimmt die eingegebene. Abgedeckt durch den Test `notation > parses promotion inputs` in Task 2 und `moveInput > promotion asks for piece` in Task 6.
3. **Matt oder Patt auf dem Brett:** Die Engine liefert dann keine Züge. Die App zeigt „Schachmatt – Weiß gewinnt“ bzw. „Patt – Remis“ statt einer leeren Liste und stürzt nicht ab. Abgedeckt durch den Test `analysisScreen > shows checkmate text` in Task 7 und `engineClient > handles bestmove (none)` in Task 4.
4. **Engine lädt nicht** (Worker-Fehler, Datei fehlt): Die App zeigt „KI nicht verfügbar“, das Brett bleibt bedienbar, und der Router fällt bei einem Fehler im Bildschirm auf das Menü zurück. Abgedeckt durch `analysisScreen > engine failure keeps board usable` in Task 7 und `router > falls back to home when a screen throws` in Task 1.
5. **Uneindeutige oder falsche Eingabe** („S“, „Sd2“, wenn zwei Springer nach D2 können, „Xyz“): Die App zeigt die passenden Möglichkeiten bzw. „Zug nicht möglich“ und verändert die Stellung nicht. Abgedeckt durch die Tests `notation > ambiguous input lists candidates` und `notation > unknown input is rejected` in Task 2.

---

## Dateistruktur

```
scripts/copy-engine.mjs        kopiert Stockfish-Dateien nach public/engine/
src/core/types.ts              Orientation (aus board.ts hierher verschoben)
src/chess/notation.ts          deutsche Anzeige-Notation, Eingabe-Parser, Varianten-Text
src/chess/moveTree.ts          Zugbaum mit Haupt- und Nebenvarianten
src/engine/uci.ts              UCI-Zeilen parsen (rein)
src/engine/engineClient.ts     Engine-Steuerung über austauschbaren Transport
src/engine/browserEngine.ts    Transport über Web Worker
src/engine/evalText.ts         Bewertung → Zahl, Satz, Balkenanteil
src/board/board.ts             (erweitert) Ziehen, Punkte, Pfeile, letzter Zug
src/board/moveInput.ts         Tippen/Ziehen → legaler Zug, Umwandlungsdialog
src/ui/analysisScreen.ts       Bildschirm „Analyse“
src/ui/promotionDialog.ts      Auswahl D/T/L/S
tests/…                        spiegelt src/
```

---

### Task 1: Grundlagen aufräumen (aus der Abschlussprüfung von Stufe 1)

**Files:**
- Create: `src/core/types.ts`
- Modify: `src/board/board.ts`, `src/settings.ts`, `src/drills/drillStats.ts`, `src/ui/router.ts`, `src/styles.css`, Bildschirme, die `--chrome-height` brauchen
- Test: `tests/ui/router.test.ts`

**Interfaces:**
- Produces:
  - `src/core/types.ts`: `export type Orientation = 'white' | 'black'`. `board.ts` re-exportiert ihn (`export type { Orientation } from '../core/types'`), damit alte Importe weiter gehen. `settings.ts` und `drillStats.ts` importieren aus `core/types`.
  - `ScreenName` erhält `'analysis'`.
  - `createRouter`: Wirft eine Bildschirm-Fabrik oder `mount`, landet die App auf `home`, und auf dem Startbildschirm erscheint oben ein Hinweis `div.notice` mit „Das hat nicht geklappt. Bitte nochmal versuchen.“. Wirft `home` selbst, wird der Fehler weitergereicht (keine Endlosschleife).
  - CSS: `--chrome-height` gilt pro Bildschirm: `.screen.board-screen` und `.drill[data-mode="find"]` 160 px, `.drill[data-mode="name"]` 330 px, `.screen.analysis` 300 px (jeweils plus Safe-Areas).

- [ ] **Step 1: Test schreiben** – `router > falls back to home when a screen throws`: Die Fabrik für `board` wirft; `go('board')` → `current() === 'home'`, `root` enthält `.notice` mit dem Text oben. Ein zweiter Test: `home` wirft → `go('home')` wirft weiter.
- [ ] **Step 2: Fehlschlag prüfen** – `npx vitest run tests/ui/router.test.ts` → FAIL
- [ ] **Step 3: Implementieren** (Typ verschieben, Router, CSS)
- [ ] **Step 4: Alles grün** – `npm test`, `npm run build`
- [ ] **Step 5: Commit** – `refactor: Orientation in core, Router-Rückfall, Brettgröße pro Bildschirm`

---

### Task 2: Notation (Anzeige und Eingabe)

**Files:**
- Create: `src/chess/notation.ts`, `tests/chess/notation.test.ts`
- Modify: `package.json` (`npm i chess.js@^1.4.0`)

**Interfaces:**
- Produces:
  - `toDisplaySan(san: string): string` – englische SAN von chess.js → Anzeige: Figurbuchstaben N→S, B→L, R→T, Q→D (K bleibt), auch hinter `=`; Feld-Buchstaben groß; `x`, `+`, `#`, `O-O`, `O-O-O` bleiben.
  - `type ParseResult = { kind: 'move'; uci: string } | { kind: 'ambiguous'; options: { uci: string; display: string }[] } | { kind: 'invalid' }`
  - `parseMoveInput(input: string, fen: string): ParseResult`
  - `lineToDisplay(fen: string, uciMoves: string[], maxPlies?: number): string` – mit Zugnummern; beginnt Schwarz, steht `n…` davor. Standard `maxPlies = 8`. Bricht bei einem illegalen Zug ab (nur die gültigen Züge davor).
  - `uciToSan(fen: string, uci: string): string | null` (englische SAN, intern)

**Parser-Regel (festgelegt):** Eingabe normalisieren: trimmen, alle `0` → `o`, dann Leerzeichen, `+`, `#`, `!`, `?`, `x`, `:`, `=` und `-` entfernen, Kleinbuchstaben. Für jeden legalen Zug diese Kandidaten auf dieselbe Weise normalisieren:
1. englische SAN (`Nbd2`, `e8=Q`, `O-O`)
2. deutsche SAN (`toDisplaySan`)
3. UCI (`b1d2`, `e7e8q`)
4. nur bei Figurenzügen: Figurbuchstabe (deutsch und englisch) + UCI (`sb1d2`, `nb1d2`), damit `Sg1-f3` passt
5. nur bei Figurenzügen: Figurbuchstabe (deutsch und englisch) + Zielfeld ohne Linien-/Reihenzusatz (`sd2`, `nd2`), damit `Sd2` beide Springer findet

Der Zug passt, wenn einer der Kandidaten gleich ist. Genau ein passender Zug → `move`. Mehrere → `ambiguous`. Keiner → Präfix-Suche: Bei Eingaben mit Länge ≥ 2 ergeben alle Züge, bei denen ein Kandidat mit der Eingabe beginnt, `ambiguous` (z. B. Umwandlung ohne Figur: `e8` → vier Optionen). Sonst, und bei leerer Eingabe → `invalid`. `options[].display` ist `toDisplaySan` der englischen SAN.

- [ ] **Step 1: Tests schreiben**

```ts
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
test.each([['Nf3','SF3'],['exd5','ExD5'],['Bxc4+','LxC4+'],['O-O','O-O'],['e8=Q+','E8=D+'],['Qxh7#','DxH7#'],['Rad1','TaD1']])(
  'toDisplaySan(%s) → %s', (i, o) => expect(toDisplaySan(i)).toBe(o));
// Hinweis: Linien-Zusatz bei Mehrdeutigkeit bleibt klein (Ta d1 → „TaD1“), weil nur das Zielfeld groß geschrieben wird.
test.each(['Sf3','sf3','SF3','Nf3','g1f3','S f3','Sg1-f3'])('parses %j as g1f3', i =>
  expect(parseMoveInput(i, START)).toEqual({ kind: 'move', uci: 'g1f3' }));
test('pawn move e4', () => expect(parseMoveInput('e4', START)).toEqual({ kind: 'move', uci: 'e2e4' }));
test('castling 0-0', () => {
  const fen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
  expect(parseMoveInput('0-0', fen)).toEqual({ kind: 'move', uci: 'e1g1' });
  expect(parseMoveInput('O-O', fen)).toEqual({ kind: 'move', uci: 'e1g1' });
});
test('parses promotion inputs', () => {
  const fen = '8/4P3/8/8/8/8/k7/4K3 w - - 0 1';
  for (const i of ['e8=D','e8D','e8=Q','e7e8q']) expect(parseMoveInput(i, fen)).toEqual({ kind: 'move', uci: 'e7e8q' });
  const r = parseMoveInput('e8', fen);
  expect(r.kind).toBe('ambiguous');
  if (r.kind === 'ambiguous') expect(r.options.map(o => o.uci).sort()).toEqual(['e7e8b','e7e8n','e7e8q','e7e8r']);
});
test('ambiguous input lists candidates', () => {
  const fen = '4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1'; // Springer B1 und F1 können beide nach D2
  const r = parseMoveInput('Sd2', fen);
  expect(r.kind).toBe('ambiguous');
  if (r.kind === 'ambiguous') expect(r.options.map(o => o.display).sort()).toEqual(['SbD2','SfD2']);
});
test('unknown input is rejected', () => {
  for (const i of ['', 'Xyz', 'Sf6', 'e5']) expect(parseMoveInput(i, START)).toEqual({ kind: 'invalid' });
});
test('lineToDisplay numbers moves', () => {
  expect(lineToDisplay(START, ['e2e4','e7e5','g1f3'])).toBe('1. E4 E5 2. SF3');
  const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  expect(lineToDisplay(afterE4, ['e7e5','g1f3'])).toBe('1… E5 2. SF3');
  expect(lineToDisplay(START, ['e2e4','e2e4'])).toBe('1. E4');
});
```

- [ ] **Step 2: Fehlschlag prüfen** – `npx vitest run tests/chess/notation.test.ts` → FAIL
- [ ] **Step 3: Implementieren** (chess.js `new Chess(fen).moves({ verbose: true })`)
- [ ] **Step 4: Tests grün** – PASS; `npm run build`
- [ ] **Step 5: Commit** – `feat: deutsche Zugnotation und Zugeingabe`

---

### Task 3: Zugbaum

**Files:**
- Create: `src/chess/moveTree.ts`, `tests/chess/moveTree.test.ts`

**Interfaces:**
- Consumes: chess.js
- Produces:
  - `interface MoveNode { id: number; parent: MoveNode | null; uci: string; san: string; fen: string; children: MoveNode[] }` (Wurzel: `uci = ''`, `san = ''`; `children[0]` ist die Hauptfortsetzung)
  - `class MoveTree`:
    - `constructor(startFen?: string)` (Standard: Grundstellung; ungültige FEN → `Error`)
    - `root: MoveNode`, `current: MoveNode`
    - `play(uci: string): MoveNode | null` – illegal → `null`, nichts ändert sich; gibt es das Kind schon, wird es wiederverwendet; sonst neues Kind hinten anhängen; `current` wird der Knoten
    - `back(): boolean`, `forward(): boolean` (folgt `children[0]`), `toStart()`, `toEnd()` (entlang `children[0]`), `goTo(node: MoveNode)`
    - `line(): MoveNode[]` – Weg von der Wurzel bis `current` (ohne Wurzel), danach die Hauptfortsetzung ab `current` entlang `children[0]`
    - `isMainline(node: MoveNode): boolean` – jeder Schritt von der Wurzel ist `children[0]`
    - `siblings(node: MoveNode): MoveNode[]` – andere Kinder des Elternknotens (ohne `node`)
    - `mainlineNodeAt(node: MoveNode): MoveNode` – der Knoten der Hauptlinie mit derselben Zugtiefe wie der erste Abzweig von `node` (Ziel für „Zurück zur Hauptlinie“: der Elternknoten des Abzweigs)

- [ ] **Step 1: Tests schreiben**

```ts
test('play builds mainline and reuses existing child', () => {
  const t = new MoveTree();
  t.play('e2e4'); t.play('e7e5');
  t.back();
  const again = t.play('e7e5');
  expect(t.root.children[0].children).toHaveLength(1);
  expect(again).toBe(t.root.children[0].children[0]);
});
test('illegal move returns null and keeps position', () => {
  const t = new MoveTree(); const fen = t.current.fen;
  expect(t.play('e2e5')).toBeNull(); expect(t.current.fen).toBe(fen);
});
test('alternative move creates a side line', () => {
  const t = new MoveTree();
  t.play('e2e4'); t.play('e7e5'); t.back();
  const side = t.play('c7c5')!;
  expect(t.isMainline(side)).toBe(false);
  expect(t.siblings(side).map(n => n.san)).toEqual(['e5']);
  expect(t.line().map(n => n.san)).toEqual(['e4', 'c5']);
});
test('back to mainline target is branch parent', () => {
  const t = new MoveTree();
  t.play('e2e4'); t.play('e7e5'); t.play('g1f3'); t.toStart(); t.play('e2e4'); t.play('c7c5'); t.play('g1f3');
  expect(t.mainlineNodeAt(t.current).san).toBe('e4');
});
test('line includes main continuation after current', () => {
  const t = new MoveTree();
  t.play('e2e4'); t.play('e7e5'); t.play('g1f3'); t.toStart(); t.forward();
  expect(t.line().map(n => n.san)).toEqual(['e4', 'e5', 'Nf3']);
});
test('navigation bounds', () => {
  const t = new MoveTree();
  expect(t.back()).toBe(false); expect(t.forward()).toBe(false);
});
test('custom start fen', () => {
  const fen = '8/4P3/8/8/8/8/k7/4K3 w - - 0 1';
  expect(new MoveTree(fen).current.fen).toBe(fen);
  expect(() => new MoveTree('kaputt')).toThrow();
});
```

- [ ] **Step 2: Fehlschlag prüfen** → FAIL
- [ ] **Step 3: Implementieren**
- [ ] **Step 4: Tests grün** → PASS; `npm run build`
- [ ] **Step 5: Commit** – `feat: Zugbaum mit Nebenvarianten`

---

### Task 4: Engine (UCI, Client, Worker, Dateien)

**Files:**
- Create: `scripts/copy-engine.mjs`, `src/engine/uci.ts`, `src/engine/engineClient.ts`, `src/engine/browserEngine.ts`, `tests/engine/uci.test.ts`, `tests/engine/engineClient.test.ts`
- Modify: `package.json` (`npm i stockfish@19.0.2`; Skripte `postinstall`, `predev`, `prebuild` rufen `node scripts/copy-engine.mjs`), `.gitignore` (`public/engine/`), `README.md` (Lizenz: Stockfish GPL-3)

**Interfaces:**
- Produces:
  - `type Score = { kind: 'cp'; value: number } | { kind: 'mate'; value: number }` (aus Sicht der Seite am Zug, wie UCI)
  - `interface EngineLine { multipv: number; depth: number; score: Score; pv: string[] }` (pv in UCI)
  - `parseInfo(line: string): EngineLine | null` (nur Zeilen mit `multipv`, `score` und `pv`; `lowerbound`/`upperbound`-Zeilen → `null`)
  - `parseBestMove(line: string): { best: string | null } | null` (`bestmove (none)` → `{ best: null }`)
  - `interface EngineTransport { post(cmd: string): void; onLine(cb: (line: string) => void): void; terminate(): void }`
  - `class EngineClient`:
    - `constructor(t: EngineTransport)`
    - `init(): Promise<void>` – `uci` → wartet `uciok`; `setoption name MultiPV value 3`; `isready` → wartet `readyok`. Timeout 15 s → reject `Error('Engine antwortet nicht')`
    - `analyze(fen: string, depth: number, onUpdate: (lines: EngineLine[]) => void): Promise<EngineLine[] | null>` – sortierte Linien (nach `multipv`), jede `multipv` nur in ihrer neuesten Fassung. Läuft schon eine Analyse: `stop` senden, deren `bestmove` abwarten, dann die neue starten. Die abgelöste Analyse ruft `onUpdate` nie wieder auf und löst mit `null` auf. Endet mit `bestmove` → löst mit den letzten Linien auf (bei `(none)`: `[]`).
    - `stop(): Promise<void>`, `dispose(): void` (`quit`, `terminate`)
  - `createBrowserEngine(): EngineClient` – `new Worker(import.meta.env.BASE_URL + 'engine/stockfish-19-lite-single.js')`; Worker-`error` → alle offenen Versprechen mit `Error('KI nicht verfügbar')` ablehnen.
  - `scripts/copy-engine.mjs`: kopiert `stockfish-19-lite-single.js` und `.wasm` aus `node_modules/stockfish/bin/` nach `public/engine/`; legt den Ordner an; bricht mit klarer Meldung ab, wenn die Quelle fehlt.

- [ ] **Step 1: UCI-Tests schreiben**

```ts
test('parses multipv info', () => {
  const l = parseInfo('info depth 12 seldepth 20 multipv 2 score cp -36 nodes 1 nps 1 time 1 pv f8e7 d2d4');
  expect(l).toEqual({ multipv: 2, depth: 12, score: { kind: 'cp', value: -36 }, pv: ['f8e7', 'd2d4'] });
});
test('parses mate score', () => {
  expect(parseInfo('info depth 5 multipv 1 score mate -2 pv h7h8')!.score).toEqual({ kind: 'mate', value: -2 });
});
test('ignores bound and non-pv lines', () => {
  expect(parseInfo('info depth 10 multipv 1 score cp 20 lowerbound pv e2e4')).toBeNull();
  expect(parseInfo('info string NNUE evaluation')).toBeNull();
});
test('bestmove', () => {
  expect(parseBestMove('bestmove g8f6 ponder d2d3')).toEqual({ best: 'g8f6' });
  expect(parseBestMove('bestmove (none)')).toEqual({ best: null });
  expect(parseBestMove('readyok')).toBeNull();
});
```

- [ ] **Step 2: Engine-Client-Tests schreiben** (Datei beginnt mit `// @vitest-environment node`; echter Stockfish über `require('stockfish')('lite-single', onLine)` via `createRequire`; Adapter auf `EngineTransport`: `post` → `processCommand`, `terminate` → `terminate`; Timeout pro Test 30 s)

```ts
test('init and analyze start position', async () => {
  const c = new EngineClient(nodeTransport()); await c.init();
  const updates: number[] = [];
  const lines = await c.analyze(START, 10, ls => updates.push(ls.length));
  expect(lines!.length).toBe(3);
  expect(lines!.map(l => l.multipv)).toEqual([1, 2, 3]);
  expect(updates.length).toBeGreaterThan(0);
  c.dispose();
});
test('superseded analysis never reports again', async () => {
  const c = new EngineClient(nodeTransport()); await c.init();
  let oldCalls = 0, done = false;
  const first = c.analyze(START, 30, () => { if (done) oldCalls++; });
  const second = c.analyze(AFTER_E4, 8, () => {});
  done = true;
  expect(await first).toBeNull();
  const lines = await second;
  expect(new Chess(AFTER_E4).move(uciToMoveObj(lines![0].pv[0]))).toBeTruthy(); // legaler Zug von Schwarz
  // START und AFTER_E4 sind FEN-Konstanten im Test; uciToMoveObj('e7e5') → { from: 'e7', to: 'e5', promotion?: … }
  expect(oldCalls).toBe(0);
  c.dispose();
});
test('handles bestmove (none)', async () => {
  const c = new EngineClient(nodeTransport()); await c.init();
  const mated = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
  expect(await c.analyze(mated, 6, () => {})).toEqual([]);
  c.dispose();
});
test('init times out with German error', async () => {
  vi.useFakeTimers();
  const silent: EngineTransport = { post() {}, onLine() {}, terminate() {} };
  const p = new EngineClient(silent).init();
  vi.advanceTimersByTime(15_000);
  await expect(p).rejects.toThrow('Engine antwortet nicht');
  vi.useRealTimers();
});
```

- [ ] **Step 3: Fehlschlag prüfen** – `npx vitest run tests/engine` → FAIL
- [ ] **Step 4: Implementieren** (inkl. Kopier-Skript, npm-Skripte, `.gitignore`, README-Lizenzzeile)
- [ ] **Step 5: Tests grün** – PASS; `npm run build`; prüfen: `ls dist/engine/` zeigt `.js` und `.wasm`, und `grep -c "engine/stockfish-19-lite-single.wasm" dist/sw.js` ≥ 1
- [ ] **Step 6: Commit** – `feat: Stockfish im Web Worker mit Engine-Client`

---

### Task 5: Bewertung in Zahl, Satz und Balken

**Files:**
- Create: `src/engine/evalText.ts`, `tests/engine/evalText.test.ts`

**Interfaces:**
- Consumes: `Score` (Task 4)
- Produces:
  - `toWhite(score: Score, sideToMove: 'w' | 'b'): Score` (bei Schwarz am Zug Vorzeichen drehen)
  - `formatEval(s: Score): string` – Sicht Weiß: `cp` → Bauerneinheiten mit einer Nachkommastelle und Komma, immer mit Vorzeichen (`+0,4`, `−1,2` mit echtem Minuszeichen U+2212, `0,0` ohne Vorzeichen); `mate` → `#3` bzw. `#−3`
  - `describeEval(s: Score): string` – Sicht Weiß, Schwellen auf |cp|: < 30 „Ausgeglichen“; < 100 „{Seite} steht etwas besser“; < 250 „{Seite} steht besser“; < 500 „{Seite} steht deutlich besser“; sonst „{Seite} steht auf Gewinn“; `mate n` → „{Seite} setzt in {n} {Zug|Zügen} matt“ (Seite = Weiß bei positiv, Schwarz bei negativ)
  - `whiteShare(s: Score): number` – 0…100 für den Balken: `cp` → `50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)`; `mate` → 100 bzw. 0

- [ ] **Step 1: Tests schreiben**

```ts
test.each([[{kind:'cp',value:35},'+0,4'],[{kind:'cp',value:-120},'−1,2'],[{kind:'cp',value:0},'0,0'],[{kind:'mate',value:3},'#3'],[{kind:'mate',value:-2},'#−2']] as const)(
  'formatEval %j → %s', (s, o) => expect(formatEval(s as Score)).toBe(o));
test('toWhite flips for black', () => {
  expect(toWhite({kind:'cp',value:50}, 'b')).toEqual({kind:'cp',value:-50});
  expect(toWhite({kind:'mate',value:2}, 'w')).toEqual({kind:'mate',value:2});
});
test.each([[10,'Ausgeglichen'],[60,'Weiß steht etwas besser'],[-150,'Schwarz steht besser'],[300,'Weiß steht deutlich besser'],[-900,'Schwarz steht auf Gewinn']])(
  'describeEval cp %i', (cp, t) => expect(describeEval({kind:'cp',value:cp})).toBe(t));
test('describeEval mate', () => {
  expect(describeEval({kind:'mate',value:1})).toBe('Weiß setzt in 1 Zug matt');
  expect(describeEval({kind:'mate',value:-3})).toBe('Schwarz setzt in 3 Zügen matt');
});
test('whiteShare', () => {
  expect(whiteShare({kind:'cp',value:0})).toBe(50);
  expect(whiteShare({kind:'cp',value:300})).toBeGreaterThan(70);
  expect(whiteShare({kind:'mate',value:-1})).toBe(0);
});
```

- [ ] **Step 2–4:** Fehlschlag prüfen → implementieren → `npm test` PASS, `npm run build`
- [ ] **Step 5: Commit** – `feat: Bewertung als Zahl, Satz und Balken`

---

### Task 6: Brett zum Ziehen und Eingabe-Steuerung

**Files:**
- Modify: `src/board/board.ts`, `src/styles.css`, `tests/board/board.test.ts`
- Create: `src/board/moveInput.ts`, `src/ui/promotionDialog.ts`, `tests/board/moveInput.test.ts`

**Interfaces:**
- Consumes: `Board` (Stufe 1), chess.js
- Produces (Brett-Erweiterung; alle bisherigen Tests bleiben grün, Tippen per `pointerup` ohne vorheriges `pointerdown` zählt weiter als Tipp):
  - `HighlightKind` erhält `'lastmove'`.
  - `BoardOptions.onDragMove?: (from: Square, to: Square) => void`, `BoardOptions.canDrag?: (sq: Square) => boolean`
  - `Board.setDots(squares: Square[]): void` – `span.dot` auf leeren Zielfeldern, `span.dot.capture` (Ring) auf besetzten; leere Liste entfernt alle
  - `Board.setArrows(arrows: { from: Square; to: Square; kind: 'best' | 'alt' }[]): void` – ein SVG-Overlay `svg.arrows` über dem Brett, `kind` als Klasse; berücksichtigt die Brettdrehung
  - Ziehen: `pointerdown` auf einem Feld mit Figur, für das `canDrag` true ist, startet; erst nach ≥ 6 px Bewegung wird gezogen (sonst bleibt es ein Tipp). Während des Ziehens folgt eine Kopie der Figur dem Finger (`img.drag-ghost`, `position: fixed`), die Original-Figur ist halb durchsichtig. Loslassen über einem Feld → `onDragMove(from, to)` (nur wenn `to !== from`), danach kein `onSquareTap`. Pointer Capture benutzen; `pointercancel` bricht ab.
- Produces (Steuerung):
  - `type PromotionPiece = 'q' | 'r' | 'b' | 'n'`
  - `interface MoveInputOptions { board: Board; getFen: () => string; onMove: (uci: string) => void; choosePromotion: (color: 'w' | 'b') => Promise<PromotionPiece | null> }`
  - `createMoveInput(o: MoveInputOptions): { onTap(sq: Square): void; onDrag(from: Square, to: Square): void; canDrag(sq: Square): boolean; clear(): void }` – der Analyse-Bildschirm verdrahtet `onSquareTap`, `onDragMove` und `canDrag` damit.
    - Tippen auf eigene Figur (Seite am Zug) → `highlight(sq,'selected')` und `setDots(Zielfelder)`
    - Tippen auf erlaubtes Zielfeld → Zug; bei Umwandlung erst `choosePromotion`, `null` → kein Zug
    - Tippen auf andere eigene Figur → neu auswählen; sonst → Auswahl aufheben
    - `onDrag(from,to)` → legal? Zug (Umwandlung wie oben), sonst nichts
    - `canDrag(sq)` → Figur der Seite am Zug steht dort
  - `openPromotionDialog(root: HTMLElement, color: 'w' | 'b'): Promise<PromotionPiece | null>` – vier große Knöpfe mit Figurenbildern und deutschem Namen (Dame, Turm, Läufer, Springer), „Abbrechen“ → `null`

- [ ] **Step 1: Brett-Tests ergänzen** – `setDots` erzeugt `.dot` bzw. `.dot.capture`; `setArrows` erzeugt ein `svg.arrows` mit einem Pfeil-Element pro Eintrag und leert sich bei `[]`; Ziehen: `pointerdown` auf E2 (mit Figur), `pointermove` um 30 px, `pointerup` über E4 (per `document.elementFromPoint`-Stub oder Ziel-Ermittlung aus den Koordinaten, wie implementiert) → `onDragMove('e2','e4')` und kein Tipp; `pointerdown` + `pointerup` ohne Bewegung → `onSquareTap('e2')`.
- [ ] **Step 2: Steuerungs-Tests schreiben**

```ts
test('tap own piece shows dots, tap target moves', () => {
  // Grundstellung: Tipp E2 → setDots enthält e3,e4; Tipp E4 → onMove('e2e4')
});
test('tap opponent piece does not select', () => { /* Tipp E7 bei Weiß am Zug → keine Dots, kein Zug */ });
test('promotion asks for piece', async () => {
  // FEN '8/4P3/8/8/8/8/k7/4K3 w - - 0 1': Tipp E7, Tipp E8 → choosePromotion('w') wurde aufgerufen; Antwort 'n' → onMove('e7e8n'); Antwort null → kein onMove
});
test('drag illegal move does nothing', () => { /* onDrag('e2','e5') → kein onMove */ });
test('canDrag only for side to move', () => { /* e2 true, e7 false */ });
```
(Die Kommentare sind die genauen Abläufe und Erwartungen; als echte Tests mit Asserts ausschreiben.)

- [ ] **Step 3: Fehlschlag prüfen** → FAIL
- [ ] **Step 4: Implementieren**; Styles: Punkte 28 % des Feldes, halbtransparent dunkel; Ring für Schlagzüge; Pfeile `best` grün-deckend, `alt` blau-halbtransparent; `lastmove` gelblich.
- [ ] **Step 5: Tests grün** → `npm test` PASS, `npm run build`
- [ ] **Step 6: Commit** – `feat: Züge per Tippen und Ziehen, Umwandlung`

---

### Task 7: Bildschirm „Analyse“

**Files:**
- Create: `src/ui/analysisScreen.ts`, `tests/ui/analysisScreen.test.ts`
- Modify: `src/main.ts` (Route `analysis`), `src/ui/homeScreen.ts` (Kachel „Analyse“ aktiv: „Züge ausprobieren, KI rechnet mit“), `src/styles.css`

**Interfaces:**
- Consumes: alles aus Task 1–6, `loadSettings`
- Produces: `analysisScreen(go: Go, params?: { fen?: string }, createEngine: () => EngineClient = createBrowserEngine): Screen`

**Aufbau von oben nach unten (Festlegung, 390 × 844):**
1. Kopfzeile: „‹ Menü“, Titel „Analyse“, rechts Knopf „Drehen“ und Knopf „⋯“ (Menü: „Neue Stellung (Grundstellung)“, „Stellung eingeben (FEN)“ per `prompt`, ungültige FEN → `alert('Diese Stellung ist ungültig.')`).
2. Bewertungsbalken (10 px hoch, volle Breite, weißer Anteil = `whiteShare`) mit Zahl `formatEval` rechts daneben.
3. Brett (Beschriftung nach Einstellungen, Sicht nach Einstellungen), letzter Zug `lastmove`, Pfeil `best` für Zug 1 der ersten Linie, Pfeile `alt` für Linie 2 und 3.
4. Einschätzung: `describeEval` + „· Tiefe {n}“; während des Ladens „KI startet …“; bei Fehler „KI nicht verfügbar“. Ist die Partie vorbei: „Schachmatt – Weiß gewinnt“ / „Schachmatt – Schwarz gewinnt“ / „Patt – Remis“ / „Remis“ (chess.js `isCheckmate`, `isStalemate`, `isDraw`), dann keine Linien.
5. Drei Linien-Zeilen (`button.pv-line`, `data-testid="pv-1"` …): Bewertung `formatEval(toWhite(...))` und `lineToDisplay(fen, pv, 8)`. Tippen → erster Zug der Linie wird gespielt. Über den Linien die Zeile „Beste Antwort: {display}“ (`data-testid="best-reply"`), das ist der „Was wenn“-Kern.
6. Zugliste (`div.moves`, waagerecht scrollbar): `tree.line()` als Knöpfe mit Nummern, aktueller Zug hervorgehoben, Tippen → `goTo`. Ist `current` in einer Nebenvariante: Hinweis „Nebenvariante“ und Knopf „Zur Hauptlinie“ (`data-action="to-mainline"` → `goTo(mainlineNodeAt(current))`). Gibt es am aktuellen Knoten Geschwister: „Auch möglich: …“ als Knöpfe.
7. Navigationsleiste: ⏮ ◀ ▶ ⏭ (`data-action="start|back|forward|end"`), „KI-Zug“ (`data-action="engine-move"` spielt Zug 1 der ersten Linie).
8. Eingabefeld „Zug eingeben (z. B. SG5)“ (`input[data-testid="move-input"]`, `enterkeyhint="go"`, `autocapitalize="off"`, `autocomplete="off"`) mit Knopf „Ziehen“. `parseMoveInput`: `move` → spielen und Feld leeren; `ambiguous` → Auswahlknöpfe darunter; `invalid` → „Zug nicht möglich“ (`data-testid="input-error"`).

**Verhalten:**
- Nach jeder Stellungsänderung: Brett aktualisieren, Eingabe-Auswahl leeren, `engine.analyze(current.fen, 18, update)`. Zwischenstände aktualisieren Balken, Einschätzung, Linien und Pfeile; ein Ergebnis wird nur angezeigt, wenn es zur aktuell angezeigten FEN gehört.
- Engine-Start: `createEngine()` beim `mount`, `init()`; schlägt das fehl, bleibt das Brett bedienbar, Linienbereich zeigt „KI nicht verfügbar“. `unmount` → `dispose()`.
- Ein Spielzug von `moveInput` → `tree.play(uci)`.

- [ ] **Step 1: Tests schreiben** (mit einer Fake-Engine: ein `EngineClient`-ähnliches Objekt, dessen `analyze` die `onUpdate`-Funktion und FEN speichert, damit der Test Ergebnisse gezielt liefern kann)
  - `analysisScreen > shows engine lines in German notation` – Fake liefert für die Grundstellung Linie 1 `{score cp 30, pv ['e2e4','e7e5']}` → `pv-1` enthält „1. E4 E5“ und „+0,3“; `best-reply` enthält „E4“.
  - `analysisScreen > typed move plays and shows best reply` – Eingabe „e4“ + Ziehen → Zugliste enthält „E4“; Fake bekommt die FEN nach 1. e4.
  - `analysisScreen > invalid input shows error and keeps position` – „Xyz“ → `input-error` sichtbar, Fake-FEN unverändert.
  - `analysisScreen > side line and back to mainline` – e4, e5, zurück, c5 → „Nebenvariante“ sichtbar; `to-mainline` → aktueller Zug ist E4 und Hinweis weg.
  - `analysisScreen > stale engine lines are ignored` – Fake-Update für die alte FEN nach einem neuen Zug → Linien bleiben leer bzw. zeigen nicht die alte Linie.
  - `analysisScreen > shows checkmate text` – Start mit Matt-FEN (`params.fen`) → Text „Schachmatt – Schwarz gewinnt“, keine `pv-line`.
  - `analysisScreen > engine failure keeps board usable` – `init` lehnt ab → „KI nicht verfügbar“; Eingabe „e4“ funktioniert trotzdem.
  - `analysisScreen > unmount disposes engine` – `dispose` wurde aufgerufen.
- [ ] **Step 2: Fehlschlag prüfen** → FAIL
- [ ] **Step 3: Implementieren** (Datei bleibt unter ~300 Zeilen; Hilfsfunktionen für Linienbereich/Zugliste dürfen in `src/ui/analysisParts.ts` liegen)
- [ ] **Step 4: Tests grün** → `npm test` PASS, `npm run build`
- [ ] **Step 5: Commit** – `feat: Analysebildschirm mit KI und Was-wenn`

---

### Task 8: Im Browser und offline prüfen, veröffentlichen

**Files:** keine neuen (nur Korrekturen aus der Prüfung)

- [ ] **Step 1: Browser-Prüfung (Controller)** – `npm run dev`, Fenster 390 × 844: Analyse öffnen; KI startet und zeigt nach < 3 s drei Linien; Züge per Tippen, Ziehen und Eingabe („Sf3“, „0-0“, „e8=D“ in passender Stellung); Nebenvariante und „Zur Hauptlinie“; Matt-Stellung per FEN; Brett drehen; nichts überlappt, nichts scrollt außer der Zugliste.
- [ ] **Step 2: Offline-Prüfung (Controller)** – `npm run build && npm run preview`; Seite laden, Server stoppen, neu laden → Analyse öffnet und die KI rechnet (Engine aus dem Cache).
- [ ] **Step 3: Nach Jonas' Ja veröffentlichen** – `stufe-2` in `main` übernehmen (`--ff-only`), `npm test`, `git push`; `gh run watch` bis grün; `curl -sI https://jonasenglich.github.io/schachtrainer/engine/stockfish-19-lite-single.wasm` → `200`.
