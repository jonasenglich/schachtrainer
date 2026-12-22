# Stufen 3–5: paralleler Bau

Spec: `docs/superpowers/specs/2026-12-21-schachtrainer-design.md` (verbindlich). Branch `stufe-3`.
Alle Agenten arbeiten gleichzeitig im selben Ordner. Die Schnittstellen stehen als STUB im Code.

## Regeln für alle

- Nur die eigenen Dateien ändern. Exportierte Namen, Signaturen und Bedeutungen der Stubs nicht ändern;
  zusätzliche Exporte sind erlaubt. Fremde Stubs werden gerade gefüllt: in eigenen Tests per `vi.mock` ersetzen.
- Kein Git (kein add, commit, stash, checkout, reset). Keine Pakete installieren. Keine Unteragenten.
- Test zuerst, nur eigene Testdateien ausführen: `npx vitest run <datei>`. Fehler von `npx tsc --noEmit`
  in fremden Dateien ignorieren, in eigenen beheben.
- TypeScript strict, keine Bibliothek zusätzlich, Dateien bis ~300 Zeilen, Kommentare sparsam und deutsch.
- Oberfläche: Deutsch, iPhone 13 (390×844, auch 390×664 in Safari), Tippflächen ≥ 44 px, dunkles Design wie
  `src/styles.css`. Eigene CSS-Datei neben dem Bildschirm, dort importiert; `src/styles.css` nicht ändern.
- Felder in Texten GROSS (F3). Züge über `toDisplaySan` (SF3, exD5, O-O). Zahlen über `formatEval`.
- **Nie selbstbewusst falsch.** Jede Aussage muss aus Stellung oder Hauptvariante belegbar sein. Im Zweifel keine
  Aussage. Deutsche Grammatik über `src/explain/german.ts`; einfache Wörter, Jonas ist Einsteiger.
- Schachstellungen in Tests mit chess.js auf Legalität prüfen, nicht aus dem Kopf vertrauen.

## Zuständigkeiten

| Agent | Dateien |
|---|---|
| Einstufung und Text | `src/explain/{classify,explain,glossary}.ts` |
| Material und Zugfolge | `src/explain/rules/material.ts`, `src/explain/narrate.ts` |
| Taktik | `src/explain/rules/tactics.ts` (bei Bedarf `rules/tactics/*.ts`) |
| Eröffnung und Stellung | `src/explain/rules/{opening,positional}.ts` |
| Engine | `src/engine/{analyst,engineClient,uci}.ts`, `src/play/strength.ts` |
| Erklärfeld und Analyse | `src/ui/{explainPanel,analysisScreen,analysisParts}.ts`, `src/ui/*.css` dazu, `src/board/board.ts` |
| KI-Partie | `src/ui/playScreen.ts`, `src/play/game.ts`, `src/ui/play.css` |
| Eröffnungsdaten | `scripts/build-openings.mjs`, `src/openings/{book,data*}.ts/json` |
| Liste und Lernen | `src/ui/{openingsScreen,openingLearnScreen}.ts`, `src/ui/openings.css` |
| Üben | `src/openings/{progress,practice}.ts`, `src/ui/openingPracticeScreen.ts`, `src/ui/practice.css` |
| Texte 1. e4 | `src/openings/texts/e4.ts` |
| Texte übrige | `src/openings/texts/other.ts` |
| Hauptsitzung | `src/main.ts`, `homeScreen`, `settingsScreen`, `router`, README, Zusammensetzen, Git |

## Schwellen (aus Probe mit Stockfish, Tiefe 12/16)

Verlust an Gewinnchance in Prozentpunkten (`whiteShare`): < 5 gut, 5–10 ungenau, 10–15 Fehler, ≥ 15 Patzer.
„Bester Zug“: gespielter Zug = erster Zug der KI oder Verlust < 0,5. Rechenrauschen zwischen zwei Tiefen liegt bei 2–4 Punkten.
Gemessen: Dxf6-Ausflug nach 1. e4 e5 2. Sf3 Sc6 3. a3 = 7; Damiano 3… fxe5 = 14,5; Dame auf F4 übersehen = 77.
Rechenzeit für zwei Stellungen am PC: Tiefe 12 ≈ 0,3 s, Tiefe 16 ≈ 1,4 s.

## Wege zwischen den Bildschirmen

`go('play', {moves?})`, `go('openings')`, `go('opening-learn', {id})`, `go('opening-practice', {id, side})`,
`go('analysis', {fen?, moves?})` (`moves`: UCI ab Grundstellung, damit Verlauf und Theorie bekannt sind).
