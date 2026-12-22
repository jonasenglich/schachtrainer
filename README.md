# Schachtrainer

Ein Schachtrainer fürs iPhone, der ohne Internet, Konto und Kosten läuft:

- **Gegen die KI** spielen, mit wählbarer Stärke und Erklärung zu jedem Zug
- **Eröffnungen** suchen, lernen und aus dem Gedächtnis üben
- **Analyse**: Züge ausprobieren („Was wenn …?“) und lesen, warum sie gut oder schlecht sind
- **Felder lernen**: großes Brett mit Beschriftung, „Feld finden“ und „Feld benennen“

Die Erklärungen entstehen auf dem Gerät aus festen Regeln und der Analyse der Schach-KI, ohne Online-Dienst.

Geplant: Taktik-Aufgaben und Partien einfügen (PGN).

**App öffnen:** https://jonasenglich.github.io/schachtrainer/

## Zum Home-Bildschirm hinzufügen (iPhone, Safari)

1. Link oben in Safari öffnen.
2. Teilen-Symbol antippen.
3. „Zum Home-Bildschirm“ wählen.

Danach startet die App wie eine normale App. Damit sie auch ohne Internet funktioniert, muss sie einmal vom Home-Bildschirm aus geöffnet werden, solange du online bist (iOS speichert Daten von Home-Bildschirm-Apps getrennt von Safari).

## Entwicklung

```sh
npm install
npm run dev     # Entwicklungsserver
npm test        # Tests
npm run build   # Produktionsbuild nach dist/
```

## Lizenzen

- Der Code steht unter der GPL-3.0-or-later (siehe [LICENSE](LICENSE)).
- Die Schachfiguren (`public/pieces/`, Satz „cburnett“) stammen aus [lichess-org/lila](https://github.com/lichess-org/lila) und stehen unter GPL-2.0-or-later. Details: [public/pieces/README.md](public/pieces/README.md).
- Schach-KI: Stockfish 19 (GPL-3.0), https://stockfishchess.org – als WebAssembly-Build aus dem npm-Paket [stockfish](https://github.com/nmrugg/stockfish.js) (`stockfish@19.0.2`). `npm install`, `npm run dev` und `npm run build` kopieren die Dateien nach `public/engine/` (nicht im Repository).
- Eröffnungsnamen: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).
- Zuglogik: [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause).
