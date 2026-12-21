# Stufe 1: Brett, Feldbeschriftung, Koordinaten-Übungen – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine offline-fähige Web-App fürs iPhone mit einem Schachbrett, bei dem jedes Feld groß beschriftet ist (A1 … H8), mit zwei Koordinaten-Übungen („Feld finden“, „Feld benennen“) und Einstellungen. Die App ist über GitHub Pages online.

**Architecture:** Statische Single-Page-App mit Vite + TypeScript, ohne Framework. Die reine Logik (Felder, Übung, Speicher) liegt in eigenen, mit Vitest getesteten Modulen. Die Oberfläche besteht aus kleinen DOM-Modulen (Brett, Bildschirme), getestet mit jsdom. vite-plugin-pwa erzeugt Manifest und Service Worker. Eine GitHub Action baut die App und veröffentlicht sie auf Pages. Spätere Stufen (Stockfish, chess.js) bauen auf `Board` und `store` auf.

**Tech Stack:** Node 24, Vite 6, TypeScript 5 (strict), Vitest + jsdom, vite-plugin-pwa, GitHub Actions + GitHub Pages. Figuren: „cburnett“-SVG-Set (GPL-2+, aus lichess-org/lila).

**Spec:** `docs/superpowers/specs/2026-12-21-schachtrainer-design.md`

## Global Constraints

- Oberfläche komplett auf Deutsch.
- Feldnamen in der Anzeige **immer in Großbuchstaben** („H1“). Intern sind Felder Kleinbuchstaben-Strings vom Typ `Square` („h1“).
- Feldbeschriftung ist standardmäßig **an** und in den Einstellungen abschaltbar.
- Zielgerät: iPhone 13, Safari, auch als Home-Bildschirm-App (standalone).
- Bedienbar mit einer Hand; Tippflächen ≥ 44 px; `touch-action: manipulation` (kein Doppeltipp-Zoom).
- Nach dem ersten Laden muss die App **offline** laufen.
- Keine API-Keys, kein Server-Code. Alle Daten bleiben im Gerät (localStorage).
- Hosting: öffentliches GitHub-Repo `jonasenglich/schachtrainer`, GitHub Pages, Basis-Pfad `/schachtrainer/`.
- Git-Identität: `user.email = jonas.englich@gmail.com`, zusätzlich lokal im Repo gesetzt.
- Lizenz des Repos: GPL-3.0 (passt zu Stockfish ab Stufe 2 und zu den cburnett-Figuren).

## Review Focus

1. **Schwarze Sicht:** Bei gedrehtem Brett muss oben links H1 stehen, und ein Tipp dort muss `h1` melden. Abgedeckt durch den Test `board > orientation black maps top-left to h1` in Task 3.
2. **Eingaben mit Groß-/Kleinschreibung und Leerzeichen** (" h1", "H 1"): Sie müssen als Feld erkannt werden, Unsinn wie „I9“ ergibt `null`. Abgedeckt durch die `parseSquare`-Tests in Task 2.
3. **Kaputter oder fehlender Speicher** (Safari-Privatmodus, beschädigtes JSON): Die App startet mit Standardwerten und stürzt nicht ab. Abgedeckt durch die Tests `store > corrupt json falls back to defaults` und `store > setItem throwing is swallowed` in Task 4.
4. **Schnelles Tippen in der Übung:** Ein zweiter Tipp, während die Rückmeldung noch angezeigt wird, darf nicht doppelt zählen. Abgedeckt durch den Test `drill > answer after finish or while locked is ignored` in Task 5.
5. **Offline nach erstem Laden mit Basis-Pfad `/schachtrainer/`:** Die Service-Worker-Scope muss stimmen. Abgedeckt durch den Build-Check in Task 7 und die Handy-Prüfung in Task 8.

---

## Dateistruktur

```
index.html                 App-Hülle, iOS-Meta-Tags
vite.config.ts             base, PWA-Plugin, Vitest-Konfiguration
tsconfig.json
package.json
LICENSE                    GPL-3.0
public/pieces/*.svg        12 Figuren (wK.svg, wQ.svg, … bP.svg)
public/icons/              icon-192.png, icon-512.png, apple-touch-icon.png (180)
src/main.ts                Start: lädt Einstellungen, zeigt Startbildschirm
src/styles.css             globales Layout, Brett, Beschriftung
src/core/squares.ts        Feld-Typ und Feld-Hilfsfunktionen
src/core/fen.ts            Figurenstellung aus FEN lesen (nur Stellungsteil)
src/board/board.ts         Brett-Komponente (DOM)
src/storage/store.ts       sicheres localStorage-Lesen/-Schreiben
src/settings.ts            Settings-Typ, Standardwerte, laden/speichern
src/drills/coordDrill.ts   Logik der Koordinaten-Übung (rein)
src/drills/drillStats.ts   Statistik pro Feld, Gewichtung, Bestwerte
src/ui/router.ts           einfacher Bildschirmwechsel
src/ui/homeScreen.ts       Startmenü
src/ui/boardScreen.ts      Brett zum Anschauen (Startstellung, Drehen)
src/ui/drillScreen.ts      Übung „Feld finden“ / „Feld benennen“
src/ui/settingsScreen.ts   Einstellungen
tests/…                    spiegelt src/
.github/workflows/deploy.yml
```

---

### Task 1: Projektgerüst

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/styles.css`, `.gitignore`, `LICENSE`, `tests/smoke.test.ts`

**Interfaces:**
- Produces: `npm run dev` (Vite, `--host`, damit es im WLAN vom iPhone erreichbar ist), `npm test` (vitest run), `npm run build` (tsc --noEmit && vite build). `index.html` enthält `<div id="app"></div>`.

- [ ] **Step 1: Repo anlegen und Identität setzen**

```bash
git init -b main
git config user.email "jonas.englich@gmail.com"
git config user.name "jonasenglich"
```
Prüfen: `git config user.email` → `jonas.englich@gmail.com`

- [ ] **Step 2: Abhängigkeiten installieren**

```bash
npm init -y
npm i -D vite typescript vitest jsdom vite-plugin-pwa
```
In `package.json` die Skripte `dev: "vite --host"`, `build: "tsc --noEmit && vite build"`, `preview: "vite preview --host"` und `test: "vitest run"` setzen sowie `"type": "module"`.

- [ ] **Step 3: Konfiguration**

`tsconfig.json`: `strict: true`, `target/module: ES2022`, `moduleResolution: bundler`, `lib: ["ES2022","DOM"]`, `types: ["vitest/globals"]`.
`vite.config.ts`: `base: '/schachtrainer/'`, `test: { environment: 'jsdom', globals: true }`. Das PWA-Plugin kommt erst in Task 7.
`index.html`: `lang="de"`, `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, Titel „Schachtrainer“, `<div id="app">`, Skript `/src/main.ts`.

- [ ] **Step 4: Smoke-Test schreiben**

```ts
// tests/smoke.test.ts
test('app root exists after main runs', async () => {
  document.body.innerHTML = '<div id="app"></div>';
  await import('../src/main');
  expect(document.querySelector('#app')!.children.length).toBeGreaterThan(0);
});
```

- [ ] **Step 5: Test laufen lassen, er schlägt fehl**

Run: `npm test` → FAIL (main.ts leer)

- [ ] **Step 6: `src/main.ts` schreibt vorläufig eine Überschrift „Schachtrainer“ in `#app`**

- [ ] **Step 7: Tests und Build laufen**

Run: `npm test` → PASS; `npm run build` → erzeugt `dist/`

- [ ] **Step 8: Commit**

```bash
git add -A && git commit -m "chore: Projektgerüst mit Vite, TypeScript, Vitest"
```

---

### Task 2: Felder (`squares.ts`)

**Files:**
- Create: `src/core/squares.ts`, `tests/core/squares.test.ts`

**Interfaces:**
- Produces:
  - `type File = 'a'|'b'|'c'|'d'|'e'|'f'|'g'|'h'`, `type Rank = '1'|…|'8'`, `type Square = \`${File}${Rank}\``
  - `ALL_SQUARES: readonly Square[]` (64 Felder, a1…h8, Linie für Linie: a1,b1,…,h1,a2,…)
  - `squareLabel(sq: Square): string` → `"H1"`
  - `parseSquare(input: string): Square | null`
  - `isLightSquare(sq: Square): boolean`
  - `fileIndex(sq: Square): number` (a=0 … h=7), `rankIndex(sq: Square): number` (1→0 … 8→7)
  - `squareAt(fileIdx: number, rankIdx: number): Square`

- [ ] **Step 1: Tests schreiben**

```ts
test('ALL_SQUARES has 64 unique squares starting a1, ending h8', () => {
  expect(ALL_SQUARES).toHaveLength(64);
  expect(new Set(ALL_SQUARES).size).toBe(64);
  expect(ALL_SQUARES[0]).toBe('a1'); expect(ALL_SQUARES[63]).toBe('h8');
});
test('squareLabel is uppercase', () => { expect(squareLabel('h1')).toBe('H1'); });
test.each([['h1','h1'],['H1','h1'],[' e4 ','e4'],['E 4','e4'],['d8','d8']])(
  'parseSquare(%j) → %s', (i, o) => expect(parseSquare(i)).toBe(o));
test.each(['i9','a0','a9','','e','44','ee4'])('parseSquare(%j) → null', i =>
  expect(parseSquare(i)).toBeNull());
test('square colors', () => {
  expect(isLightSquare('a1')).toBe(false); // a1 ist dunkel
  expect(isLightSquare('h1')).toBe(true);
  expect(isLightSquare('d4')).toBe(false);
  expect(isLightSquare('e4')).toBe(true);
});
test('indices round-trip', () => {
  for (const sq of ALL_SQUARES) expect(squareAt(fileIndex(sq), rankIndex(sq))).toBe(sq);
});
```

- [ ] **Step 2: Fehlschlag prüfen** – `npm test` → FAIL (Modul fehlt)
- [ ] **Step 3: Implementieren** – `parseSquare` entfernt alle Leerzeichen, wandelt in Kleinbuchstaben um und prüft auf `/^[a-h][1-8]$/`.
- [ ] **Step 4: Tests grün** – `npm test` → PASS
- [ ] **Step 5: Commit** – `feat: Feld-Hilfsfunktionen`

---

### Task 3: Brett-Komponente

**Files:**
- Create: `src/core/fen.ts`, `src/board/board.ts`, `public/pieces/{w,b}{K,Q,R,B,N,P}.svg`, `tests/core/fen.test.ts`, `tests/board/board.test.ts`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `Square`, `ALL_SQUARES`, `squareLabel`, `isLightSquare`, `fileIndex`, `rankIndex`, `squareAt` aus Task 2
- Produces:
  - `type PieceCode = 'wK'|'wQ'|'wR'|'wB'|'wN'|'wP'|'bK'|'bQ'|'bR'|'bB'|'bN'|'bP'`
  - `type Placement = Partial<Record<Square, PieceCode>>`
  - `START_FEN: string` (Standard-Startstellung, vollständige FEN)
  - `placementFromFen(fen: string): Placement` (liest nur den ersten FEN-Teil; wirft `Error` bei ungültigem Stellungsteil)
  - `type Orientation = 'white' | 'black'`
  - `type HighlightKind = 'selected' | 'correct' | 'wrong' | 'target'`
  - `interface BoardOptions { orientation: Orientation; showLabels: boolean; placement?: Placement; onSquareTap?: (sq: Square) => void }`
  - `interface Board { el: HTMLElement; setOrientation(o: Orientation): void; setLabels(on: boolean): void; setPlacement(p: Placement): void; highlight(sq: Square, kind: HighlightKind): void; clearHighlights(): void; destroy(): void }`
  - `createBoard(container: HTMLElement, opts: BoardOptions): Board`
  - DOM-Vertrag (für Tests und spätere Stufen): jedes Feld ist `div.sq` mit `data-square="h1"`; Beschriftung ist `span.sq-label`, die Figur ist `img.piece` mit `alt` wie „weißer König“. Hervorhebungen werden als Klasse `hl-<kind>` gesetzt.

**Gestaltung (Festlegung aus der Spec: „groß, klar“):**
- Brettgröße: `min(100vw, 100dvh − Kopfzeile − Bedienleiste)`, quadratisch, 8×8 per CSS-Grid.
- Leeres Feld: Beschriftung mittig, Schriftgröße 38 % der Feldbreite (`font-size: calc(var(--sq) * 0.38)`), fett, Deckkraft 0,55, Farbe kontrastierend zum Feld.
- Besetztes Feld: Beschriftung rechts unten, 22 % der Feldbreite, volle Deckkraft mit leichtem Hintergrund, damit Figur und Name beide lesbar sind.
- Feldfarben: hell `#EEEED2`, dunkel `#769656`.
- Die Figuren-SVGs kommen aus `lichess-org/lila`, Pfad `public/piece/cburnett/` (Dateien `wK.svg` … `bP.svg`). Die Herkunft und GPL-2+ werden in `public/pieces/README.md` vermerkt.

- [ ] **Step 1: FEN-Tests schreiben**

```ts
test('start position', () => {
  const p = placementFromFen(START_FEN);
  expect(p.e1).toBe('wK'); expect(p.d8).toBe('bQ'); expect(p.a2).toBe('wP');
  expect(p.e4).toBeUndefined(); expect(Object.keys(p)).toHaveLength(32);
});
test('invalid placement throws', () => {
  expect(() => placementFromFen('8/8/8/8 w - - 0 1')).toThrow();
  expect(() => placementFromFen('9/8/8/8/8/8/8/8 w - - 0 1')).toThrow();
});
```

- [ ] **Step 2: Brett-Tests schreiben**

```ts
const sqEl = (root: HTMLElement, s: string) => root.querySelector(`[data-square="${s}"]`)!;
test('renders 64 squares with uppercase labels', () => {
  const c = document.createElement('div');
  createBoard(c, { orientation: 'white', showLabels: true });
  expect(c.querySelectorAll('.sq')).toHaveLength(64);
  expect(sqEl(c, 'h1').querySelector('.sq-label')!.textContent).toBe('H1');
});
test('orientation white: first square in DOM order is a8, last is h1', () => {
  const c = document.createElement('div');
  createBoard(c, { orientation: 'white', showLabels: true });
  const all = c.querySelectorAll<HTMLElement>('.sq');
  expect(all[0].dataset.square).toBe('a8'); expect(all[63].dataset.square).toBe('h1');
});
test('orientation black maps top-left to h1', () => {
  const c = document.createElement('div');
  const taps: string[] = [];
  createBoard(c, { orientation: 'black', showLabels: true, onSquareTap: s => taps.push(s) });
  const first = c.querySelectorAll<HTMLElement>('.sq')[0];
  expect(first.dataset.square).toBe('h1');
  first.dispatchEvent(new Event('pointerup', { bubbles: true }));
  expect(taps).toEqual(['h1']);
});
test('setLabels(false) hides labels', () => {
  const c = document.createElement('div');
  const b = createBoard(c, { orientation: 'white', showLabels: true });
  b.setLabels(false);
  expect(c.querySelector('.board')!.classList.contains('no-labels')).toBe(true);
});
test('placement renders pieces and occupied label class', () => {
  const c = document.createElement('div');
  createBoard(c, { orientation: 'white', showLabels: true, placement: placementFromFen(START_FEN) });
  expect(c.querySelectorAll('img.piece')).toHaveLength(32);
  expect(sqEl(c, 'e1').classList.contains('occupied')).toBe(true);
  expect(sqEl(c, 'e4').classList.contains('occupied')).toBe(false);
});
test('highlight and clear', () => {
  const c = document.createElement('div');
  const b = createBoard(c, { orientation: 'white', showLabels: true });
  b.highlight('f6', 'wrong');
  expect(sqEl(c, 'f6').classList.contains('hl-wrong')).toBe(true);
  b.clearHighlights();
  expect(c.querySelector('[class*="hl-"]')).toBeNull();
});
```

- [ ] **Step 3: Fehlschlag prüfen** – `npm test` → FAIL
- [ ] **Step 4: `fen.ts` und `board.ts` implementieren.** Tipps über einen einzigen `pointerup`-Listener am Brett-Element (Event-Delegation über `closest('.sq')`), nicht über `click`, damit es auf iOS ohne Verzögerung reagiert. `setOrientation` rendert die Felder neu. Bilder: `${import.meta.env.BASE_URL}pieces/${code}.svg`.
- [ ] **Step 5: Figuren-SVGs holen** – die 12 Dateien aus `https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/cburnett/<Code>.svg` nach `public/pieces/` laden; `public/pieces/README.md` mit Herkunft und Lizenz anlegen.
- [ ] **Step 6: Styles** in `src/styles.css` wie unter „Gestaltung“; `.board { touch-action: manipulation; user-select: none; -webkit-user-select: none; }`.
- [ ] **Step 7: Tests grün** – `npm test` → PASS
- [ ] **Step 8: Commit** – `feat: Brett mit großer Feldbeschriftung`

---

### Task 4: Speicher und Einstellungen

**Files:**
- Create: `src/storage/store.ts`, `src/settings.ts`, `tests/storage/store.test.ts`, `tests/settings.test.ts`

**Interfaces:**
- Produces:
  - (nutzt `Orientation` aus Task 3, `src/board/board.ts`)
  - `loadJson<T>(key: string, fallback: T): T` – gibt `fallback` zurück, wenn der Schlüssel fehlt, das JSON kaputt ist oder `localStorage` wirft
  - `saveJson(key: string, value: unknown): void` – schluckt Fehler (z. B. QuotaExceeded, Privatmodus)
  - Alle Schlüssel tragen das Präfix `schach.` (z. B. `schach.settings`)
  - `type ExplainLevel = 'einsteiger' | 'fortgeschritten' | 'stark'`
  - `interface Settings { showLabels: boolean; orientation: Orientation; explainLevel: ExplainLevel }`
  - `DEFAULT_SETTINGS: Settings = { showLabels: true, orientation: 'white', explainLevel: 'einsteiger' }`
  - `loadSettings(): Settings` (fehlende Felder werden mit Standardwerten aufgefüllt), `saveSettings(s: Settings): void`

- [ ] **Step 1: Tests schreiben**

```ts
beforeEach(() => localStorage.clear());
test('missing key returns fallback', () => expect(loadJson('schach.x', 5)).toBe(5));
test('round trip', () => { saveJson('schach.x', { a: 1 }); expect(loadJson('schach.x', null)).toEqual({ a: 1 }); });
test('corrupt json falls back to defaults', () => {
  localStorage.setItem('schach.settings', '{kaputt');
  expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
});
test('setItem throwing is swallowed', () => {
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota'); });
  expect(() => saveJson('schach.x', 1)).not.toThrow();
  spy.mockRestore();
});
test('partial settings are merged with defaults', () => {
  localStorage.setItem('schach.settings', JSON.stringify({ showLabels: false }));
  expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, showLabels: false });
});
```

- [ ] **Step 2: Fehlschlag prüfen** – `npm test` → FAIL
- [ ] **Step 3: Implementieren**
- [ ] **Step 4: Tests grün** – `npm test` → PASS
- [ ] **Step 5: Commit** – `feat: sicherer Speicher und Einstellungen`

---

### Task 5: Logik der Koordinaten-Übung

**Files:**
- Create: `src/drills/drillStats.ts`, `src/drills/coordDrill.ts`, `tests/drills/drillStats.test.ts`, `tests/drills/coordDrill.test.ts`

**Interfaces:**
- Consumes: `Square`, `ALL_SQUARES`, `parseSquare` (Task 2); `loadJson`, `saveJson` (Task 4); `Orientation` (Task 3)
- Produces:
  - `type DrillMode = 'find' | 'name'` (find: „Tippe auf F6“; name: ein Feld leuchtet, Frage „Wie heißt dieses Feld?“)
  - `interface DrillConfig { mode: DrillMode; timed: boolean; orientation: Orientation; showLabels: boolean }`
  - `interface SquareStat { hits: number; misses: number }`, `type DrillStats = Partial<Record<Square, SquareStat>>`
  - `squareWeight(stat: SquareStat | undefined): number`
  - `pickSquare(stats: DrillStats, rng: () => number, exclude?: Square): Square`
  - `bestKey(cfg: DrillConfig): string` → z. B. `"find|timed|white|labels"`
  - `loadDrillStats(mode: DrillMode): DrillStats`, `saveDrillStats(mode: DrillMode, s: DrillStats): void` (Schlüssel `schach.drill.stats.<mode>`)
  - `loadBest(key: string): number`, `saveBestIfHigher(key: string, score: number): boolean` (Schlüssel `schach.drill.best`, gespeichert als Objekt)
  - `TIMED_SECONDS = 30`
  - `interface DrillState { cfg: DrillConfig; target: Square; score: number; attempts: number; finished: boolean; locked: boolean; stats: DrillStats }`
  - `startDrill(cfg: DrillConfig, stats: DrillStats, rng?: () => number): DrillState`
  - `answer(state: DrillState, given: Square | string): { correct: boolean; expected: Square; ignored: boolean }` – verändert `state`: Treffer erhöht `score` und `stats[target].hits`, Fehler erhöht `stats[target].misses`. Danach ist `locked = true`, bis `next()` aufgerufen wird. Bei `finished` oder `locked` gilt `ignored: true`, und nichts ändert sich. Strings laufen durch `parseSquare`; ein unlesbarer String zählt als Fehler.
  - `next(state: DrillState, rng?: () => number): void` – neues Ziel (nie dasselbe wie vorher), `locked = false`
  - `finish(state: DrillState): void` – `finished = true`

Gewichtung (festgelegt): `squareWeight = 1 + 3 * misses / (hits + misses + 1)`; ohne Statistik ist das Gewicht 1. `pickSquare` zieht gewichtet zufällig mit `rng`.

- [ ] **Step 1: Tests schreiben**

```ts
const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };
const cfg: DrillConfig = { mode: 'find', timed: false, orientation: 'white', showLabels: true };

test('weight grows with misses', () => {
  expect(squareWeight(undefined)).toBe(1);
  expect(squareWeight({ hits: 0, misses: 1 })).toBeCloseTo(2.5);
  expect(squareWeight({ hits: 9, misses: 0 })).toBe(1);
});
test('pickSquare never returns excluded square', () => {
  for (let i = 0; i < 200; i++) expect(pickSquare({}, Math.random, 'e4')).not.toBe('e4');
});
test('pickSquare prefers missed squares', () => {
  const stats: DrillStats = { f6: { hits: 0, misses: 20 } };
  let f6 = 0; for (let i = 0; i < 2000; i++) if (pickSquare(stats, Math.random) === 'f6') f6++;
  expect(f6).toBeGreaterThan(2000 / 64 * 2); // deutlich öfter als gleichverteilt
});
test('correct answer scores and locks', () => {
  const s = startDrill(cfg, {}, seq(0.5));
  const r = answer(s, s.target.toUpperCase());
  expect(r).toEqual({ correct: true, expected: s.target, ignored: false });
  expect(s.score).toBe(1); expect(s.stats[s.target]!.hits).toBe(1); expect(s.locked).toBe(true);
});
test('wrong answer records miss', () => {
  const s = startDrill(cfg, {}, seq(0.5));
  const wrong = s.target === 'a1' ? 'b1' : 'a1';
  const r = answer(s, wrong);
  expect(r.correct).toBe(false); expect(s.score).toBe(0); expect(s.stats[s.target]!.misses).toBe(1);
});
test('answer after finish or while locked is ignored', () => {
  const s = startDrill(cfg, {}, seq(0.5));
  answer(s, s.target);
  expect(answer(s, s.target).ignored).toBe(true); expect(s.score).toBe(1);
  next(s, seq(0.1)); finish(s);
  expect(answer(s, s.target).ignored).toBe(true); expect(s.score).toBe(1);
});
test('next never repeats target', () => {
  const s = startDrill(cfg, {}, Math.random);
  for (let i = 0; i < 100; i++) { const prev = s.target; answer(s, prev); next(s, Math.random); expect(s.target).not.toBe(prev); }
});
test('best score only saved when higher', () => {
  localStorage.clear();
  const k = bestKey({ ...cfg, timed: true });
  expect(k).toBe('find|timed|white|labels');
  expect(saveBestIfHigher(k, 10)).toBe(true);
  expect(saveBestIfHigher(k, 7)).toBe(false);
  expect(loadBest(k)).toBe(10);
});
```

- [ ] **Step 2: Fehlschlag prüfen** – `npm test` → FAIL
- [ ] **Step 3: Implementieren**
- [ ] **Step 4: Tests grün** – `npm test` → PASS
- [ ] **Step 5: Commit** – `feat: Logik der Koordinaten-Übung`

---

### Task 6: Bildschirme (Start, Brett, Übung, Einstellungen)

**Files:**
- Create: `src/ui/router.ts`, `src/ui/homeScreen.ts`, `src/ui/boardScreen.ts`, `src/ui/drillScreen.ts`, `src/ui/settingsScreen.ts`, `tests/ui/drillScreen.test.ts`, `tests/ui/router.test.ts`
- Modify: `src/main.ts`, `src/styles.css`

**Interfaces:**
- Consumes: alles aus Task 3–5
- Produces:
  - `type ScreenName = 'home' | 'board' | 'drill' | 'settings'`
  - `interface Screen { mount(root: HTMLElement): void; unmount(): void }`
  - `createRouter(root: HTMLElement, screens: Record<ScreenName, (go: (n: ScreenName, params?: unknown) => void, params?: unknown) => Screen>): { go(n: ScreenName, params?: unknown): void; current(): ScreenName }`
  - `drillScreen(go, params: { mode: DrillMode })` – spätere Stufen fügen weitere Bildschirme über dieselbe `Screen`-Schnittstelle hinzu

**Verhalten (Festlegungen):**
- **Start:** große Kacheln „Brett ansehen“, „Feld finden“, „Feld benennen“, „Einstellungen“. Ausgegraut mit „kommt bald“: „Gegen die KI“, „Eröffnungen“, „Analyse“, „Aufgaben“.
- **Brett ansehen:** Startstellung, Knopf „Brett drehen“, Schalter „Beschriftung“. Tippt man auf ein Feld, erscheint sein Name groß über dem Brett.
- **Übung, Kopfzeile:** Aufgabe („Tippe auf **F6**“ bzw. „Wie heißt dieses Feld?“), Punkte, bei Zeitmodus die Restzeit. Vor dem Start gibt es eine Auswahl: „Üben (ohne Zeit)“ / „30 Sekunden“, „Mit / ohne Beschriftung“ und „Weiß / Schwarz unten“. Voreinstellung kommt aus den Settings.
- **Modus „name“:** Unter dem Brett liegt ein Eingabefeld aus zwei Tastenreihen, A–H und 1–8. Zwei Tipps ergeben die Antwort, eine Taste „Löschen“ setzt zurück. Kein iOS-Keyboard.
- **Rückmeldung:** Richtig → Feld grün (`correct`), nach 400 ms nächstes. Falsch → getipptes Feld rot (`wrong`), richtiges Feld grün mit Namen, „Weiter“ per Tipp, im Zeitmodus automatisch nach 900 ms. Solange die Rückmeldung läuft, ist `locked` aktiv.
- **Ende Zeitmodus:** Ergebnis, Bestwert, „Neuer Rekord!“ falls `saveBestIfHigher` true, die 5 Felder mit den meisten Fehlern („Übe noch: F6, C3, …“), Knöpfe „Nochmal“ und „Menü“.
- **Einstellungen:** Beschriftung an/aus, Standard-Sicht Weiß/Schwarz, Erklär-Stufe (Einsteiger/Fortgeschritten/Stark, wirkt ab Stufe 3), „Übungsstatistik zurücksetzen“ (mit Rückfrage).
- Jeder Bildschirm hat oben links „‹ Menü“.

- [ ] **Step 1: Tests schreiben**

```ts
test('router mounts and unmounts screens', () => { /* zwei Fake-Screens, go('board') ruft unmount auf home und mount auf board; current() === 'board' */ });

test('find drill: tapping the asked square increases score', async () => {
  vi.useFakeTimers(); localStorage.clear();
  const root = document.createElement('div'); document.body.append(root);
  const s = drillScreen(() => {}, { mode: 'find' }); s.mount(root);
  root.querySelector<HTMLButtonElement>('[data-action="start-untimed"]')!.click();
  const asked = root.querySelector('[data-testid="target"]')!.textContent!; // z. B. "F6"
  root.querySelector(`[data-square="${asked.toLowerCase()}"]`)!
      .dispatchEvent(new Event('pointerup', { bubbles: true }));
  expect(root.querySelector('[data-testid="score"]')!.textContent).toContain('1');
  vi.advanceTimersByTime(400);
  expect(root.querySelector('[data-testid="target"]')!.textContent).not.toBe(asked);
  vi.useRealTimers();
});

test('name drill: two key taps answer', () => {
  // start-untimed; Zielfeld aus data-target des hervorgehobenen Felds lesen,
  // Tasten [data-key="F"] und [data-key="6"] passend tippen → score enthält "1"
});

test('timed drill ends after 30 s and shows result', () => {
  // start-timed; vi.advanceTimersByTime(30_000) → [data-testid="result"] existiert
});
```

- [ ] **Step 2: Fehlschlag prüfen** – `npm test` → FAIL
- [ ] **Step 3: Implementieren** (Router, vier Bildschirme, `main.ts` startet mit `home`)
- [ ] **Step 4: Tests grün** – `npm test` → PASS
- [ ] **Step 5: Im Browser prüfen** – `npm run dev`, im Browser-Fenster mit iPhone-Größe (390×844) jede Kachel durchklicken: Labels lesbar, Brett passt ohne Scrollen, schwarze Sicht korrekt.
- [ ] **Step 6: Commit** – `feat: Startmenü, Brettansicht, Koordinaten-Übungen, Einstellungen`

---

### Task 7: Offline-fähig (PWA) und iPhone-Home-Bildschirm

**Files:**
- Create: `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/apple-touch-icon.png`
- Modify: `vite.config.ts`, `index.html`, `src/main.ts`

**Interfaces:**
- Produces: Service Worker, der alle gebauten Dateien vorab speichert (Workbox `globPatterns: ['**/*.{js,css,html,svg,png,wasm,json}']`; `wasm`/`json` schon jetzt, damit Stufe 2 nichts umbauen muss). `maximumFileSizeToCacheInBytes: 20 * 1024 * 1024`.

- [ ] **Step 1: Icons erzeugen** – einfaches Icon (Springer auf grünem Feld) als SVG zeichnen und per Skript (`sharp` als einmaliges Dev-Tool im Scratchpad, nicht im Projekt) in 192/512/180 px umwandeln.
- [ ] **Step 2: PWA-Plugin konfigurieren** – `VitePWA({ registerType: 'autoUpdate', manifest: { name: 'Schachtrainer', short_name: 'Schach', lang: 'de', display: 'standalone', start_url: '/schachtrainer/', scope: '/schachtrainer/', background_color: '#1e1e1e', theme_color: '#769656', icons: [...] }, workbox: {...} })`.
- [ ] **Step 3: iOS-Tags in `index.html`** – `apple-mobile-web-app-capable=yes`, `apple-mobile-web-app-status-bar-style=black-translucent`, `apple-mobile-web-app-title=Schach`, `<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">`. In CSS die sicheren Ränder (`env(safe-area-inset-*)`) für die Notch.
- [ ] **Step 4: Build-Check**

Run: `npm run build` → `dist/sw.js` und `dist/manifest.webmanifest` existieren; `grep -c "pieces/wK.svg" dist/sw.js` ≥ 1; im Manifest `"scope": "/schachtrainer/"`.

- [ ] **Step 5: Offline-Check lokal** – `npm run preview`, Seite unter `http://localhost:4173/schachtrainer/` laden, in den Entwicklertools „Offline“ einschalten und neu laden: Die App startet, die Figuren sind da.
- [ ] **Step 6: Commit** – `feat: offline-fähig als Home-Bildschirm-App`

---

### Task 8: Veröffentlichen auf GitHub Pages

**Files:**
- Create: `.github/workflows/deploy.yml`, `README.md`

**Interfaces:**
- Produces: öffentliche URL `https://jonasenglich.github.io/schachtrainer/`

- [ ] **Step 1: Workflow** – bei Push auf `main`: `actions/checkout`, `actions/setup-node` (Node 24, npm-Cache), `npm ci`, `npm test`, `npm run build`, `actions/upload-pages-artifact` (`dist`), `actions/deploy-pages`. Berechtigungen `pages: write`, `id-token: write`.
- [ ] **Step 2: README** – kurz: was die App ist, Link, „Zum Home-Bildschirm hinzufügen“ in 3 Schritten, Lizenzen (GPL-3, Figuren cburnett GPL-2+).
- [ ] **Step 3: Vor dem Anlegen bestätigen lassen** – Jonas fragen: „Lege jetzt das öffentliche Repo jonasenglich/schachtrainer an und veröffentliche Stufe 1?“ Erst nach seinem Ja weitermachen.
- [ ] **Step 4: Repo anlegen und pushen** – `git config user.email` prüfen (→ Gmail), dann `gh repo create jonasenglich/schachtrainer --public --source . --push`, danach Pages auf „GitHub Actions“ stellen: `gh api -X POST repos/jonasenglich/schachtrainer/pages -f build_type=workflow`.
- [ ] **Step 5: Deployment prüfen** – `gh run watch` bis grün; `curl -sI https://jonasenglich.github.io/schachtrainer/` → `200`.
- [ ] **Step 6: Jonas testet auf dem iPhone 13** – Safari öffnen → Link → Teilen → „Zum Home-Bildschirm“ → App öffnen → Flugmodus an → App neu öffnen → Startmenü, Brett und Übung laufen. Seine Rückmeldung zu Lesbarkeit und Größe der Beschriftung einholen.
