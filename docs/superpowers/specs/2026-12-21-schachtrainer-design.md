# Schachtrainer fürs iPhone – Design

Stand: 21.12.2026

## Absicht und Warum

Ein persönlicher Schachtrainer, den Jonas auf dem iPhone benutzt. Er soll
Schach *verstehen* lernen, nicht nur Züge sehen: Die App **muss bei jedem
Zug sagen, warum er gut oder schlecht ist**. Er will **alle Eröffnungen**
lernen und dabei nachfragen können: „Aber was, wenn der Gegner jetzt XYZ
spielt?“ Außerdem will er die **Feldnamen** lernen. Dafür trägt jedes Feld
eine große Beschriftung (z. B. „H1“), und es gibt Übungen zu den Koordinaten.

Feste Vorgabe: Die KI läuft **ohne API-Tokens**, also ohne laufende Kosten
und ohne Online-KI-Dienst.

Sein Wunsch: „Es soll alles können.“

## Ziele

1. **Feldnamen**
   - Große Beschriftung auf jedem Feld in Großbuchstaben (A1 … H8), gut
     lesbar auf dem iPhone. Standard: an. In den Einstellungen abschaltbar.
   - Übungen: „Tippe auf F6“ (Feld finden), „Wie heißt dieses Feld?“
     (Feld benennen, Auswahl oder Eingabe), beide wahlweise auf Zeit, mit
     und ohne Beschriftung, aus weißer und schwarzer Sicht. Bestwerte und
     Fehlerstatistik je Feld werden gespeichert.
2. **Erklärungen (das Herzstück)**: Zu jedem Zug eine Bewertung (Bester
   Zug / Gut / Ungenau / Fehler / Patzer) und eine Begründung in ganzen
   deutschen Sätzen. Bei schlechten Zügen zusätzlich: was der Gegner jetzt
   spielen kann (Widerlegung in Worten) und welcher Zug besser gewesen
   wäre und warum.
3. **„Was wenn …?“**: In jeder Stellung kann er einen Zug für eine der
   beiden Seiten ausprobieren, durch Ziehen auf dem Brett oder Eintippen
   (z. B. „Sg5“). Die App zeigt die beste Antwort darauf und begründet sie.
   Ausprobierte Züge sind Nebenvarianten, zurück zur Hauptlinie mit einem Tipp.
4. **Eröffnungen**: alle ~3.500 benannten Eröffnungen und Varianten
   durchsuchbar (Name, ECO-Code, Zugfolge).
   - *Lernen*: Zug für Zug durchgehen, jeder Zug erklärt.
   - *Üben*: Er spielt seine Seite aus dem Gedächtnis, die App spielt die
     Gegenseite, auch verschiedene Abweichungen. Falsche Züge werden erklärt.
   - Weicht der Gegner von der Theorie ab, greift „Was wenn …?“.
   - Für die ~40 wichtigsten Eröffnungen gibt es handgeschriebene Texte zu
     Idee, typischen Plänen und Fallen. Für alle übrigen kommen die
     Erklärungen aus der Erklär-Logik.
   - Lernfortschritt pro Eröffnung (Wiederholung nach Lernkurve).
5. **Gegen die KI spielen**: Spielstärke einstellbar (Anfänger bis stark),
   Farbe wählbar, auf Wunsch aus einer bestimmten Eröffnung heraus.
   Erklärungen live nach jedem Zug oder erst nach der Partie (umschaltbar).
   Zug zurücknehmen und Tipp holen erlaubt.
6. **Taktik-Aufgaben**: eine Auswahl aus der freien Lichess-Aufgabensammlung
   (einige tausend, nach Schwierigkeit und Motiv sortiert), mit Erklärung
   der Lösung.
7. **Partie analysieren**: Eine Partie (PGN, z. B. von chess.com/Lichess
   kopiert) einfügen und Zug für Zug mit Erklärungen durchgehen.

## Nicht-Ziele

- Online gegen andere Menschen spielen, Konten, Ranglisten.
- Native iOS-App aus dem App Store.
- Freie Fragen in Sätzen („Warum ist mein Läufer schlecht?“). Mit dieser
  Lösung geht das nicht, Fragen laufen über Züge auf dem Brett. Ein lokales
  Sprachmodell wäre eine spätere, getrennte Erweiterung.

## Anti-Ziele (wäre ein Fehlschlag, selbst wenn es technisch läuft)

- Erklärungen, die **selbstbewusst falsch** sind. Lieber eine nüchterne,
  korrekte Aussage („Nach Lxf7+ Kxf7 Sg5+ gewinnt Weiß die Dame zurück, die
  KI bewertet das mit +2,3“) als eine erfundene schöne Begründung.
- Laufende Kosten, Abhängigkeit von Internet oder API-Schlüsseln beim
  Benutzen.
- Winzige, schwer lesbare Bedienung auf dem iPhone.

## Rahmenbedingungen

- Gerät: **iPhone 13** (A15, aktuelles iOS), Safari. Stockfish NNUE
  Single-Thread läuft darauf flüssig.
- Spielstärke von Jonas: nicht angegeben. **Meine Festlegung:** Die
  Erklärungen fangen bei den Grundlagen an (Prinzipien, ungedeckte Figuren,
  einfache Taktik) und werden mit wachsender Stärke tiefer. Einstellbar sind
  die Stufen „Einsteiger / Fortgeschritten / Stark“. Sie bestimmen, wie
  ausführlich erklärt wird und welche Motive genannt werden.
- Hosting: Jonas hat ein **GitHub-Konto**. Öffentliches Repo + GitHub Pages. Die App wird als Web-App auf den
  Home-Bildschirm gelegt und muss nach dem ersten Laden **offline** laufen.
- Keine API-Tokens. Alle Rechenarbeit passiert auf dem Gerät.
- Sprache der Oberfläche und der Erklärungen: Deutsch. Figurenkürzel
  deutsch (K, D, T, L, S).
- Die Startseite muss über HTTPS erreichbar sein (sonst kein Offline-Modus
  und kein sauberes „Zum Home-Bildschirm“).

## Lösungswege (betrachtet)

| Weg | Kurz | Abwägung |
|---|---|---|
| **A – Schach-KI + Erklär-Logik** (gewählt) | Stockfish rechnet auf dem Handy, eine eigene regelbasierte Erklär-Logik macht daraus Sätze. | Offline, kostenlos, schnell, die Schachaussagen stimmen. Sätze klingen etwas schablonenhaft, keine freien Textfragen. |
| B – A + lokales Sprachmodell | Zusätzlich ein kleines Sprachmodell im Browser (WebGPU). | Freie Fragen möglich, aber 1–2 GB Download, langsam, auf dem iPhone unzuverlässig. Kleine Modelle erfinden beim Schach oft Unsinn, und genau das ist das Anti-Ziel. |
| C – Online-Sprachmodell | Erklärungen von einem Online-Dienst. | Braucht API-Schlüssel und Tokens, verletzt die feste Vorgabe. |

**Gewählt: A.** Jonas hat das bestätigt. B bleibt als spätere Erweiterung
denkbar, sobald A steht.

## Entscheidungen zum Wie

Von Jonas entschieden:
- Weg A; iPhone; große Feldbeschriftung; Erklärung ist Pflicht;
  „Was wenn“ per Zug auf dem Brett; Umfang: alle Bereiche oben.

Meine Festlegungen (korrigierbar):
- **Web-App (PWA)**, statische Dateien, kein Server-Code. Ein Service
  Worker hält alles offline vor.
- **Schach-KI: Stockfish als WebAssembly, Single-Thread-„lite“-Build**
  (NNUE, einige MB). Grund: Die Multithread-Variante braucht spezielle
  Server-Header (Cross-Origin-Isolation), die kostenlose Hoster wie GitHub
  Pages nicht setzen können. Auf dem iPhone ist Single-Thread schnell genug.
  Stockfish läuft in einem Web Worker, damit die Oberfläche nicht hängt.
- **Regeln, Zuggenerierung, PGN/FEN: chess.js.**
- **Brett: selbst gebaut (SVG/DOM)** statt einer Brett-Bibliothek, weil die
  großen Beschriftungen auf *jedem* Feld, die Übungsmodi und Pfeile sowie
  Markierungen für Erklärungen frei gestaltbar sein müssen. Bedienung: Tippen
  (Figur, dann Zielfeld) und Ziehen.
- **Eröffnungsdaten: lichess-org/chess-openings** (CC0, ~3.500 Einträge mit
  Name, ECO, Zügen). Die deutschen Namen der ~40 Haupteröffnungen werden
  ergänzt, sonst bleiben die englischen Namen.
- **Aufgaben: Auszug aus der Lichess-Puzzle-Datenbank** (CC0), einige tausend
  Stück, wenige MB, mitgeliefert.
- **Speicher: IndexedDB/localStorage** für Fortschritt, Statistiken,
  Einstellungen. Alles bleibt auf dem Gerät.
- **Hosting: GitHub Pages** (kostenlos, HTTPS). Lizenzhinweis: Stockfish ist
  GPL-3. Für eine private, öffentlich gehostete App ist das unproblematisch,
  solange der Quellcode mit veröffentlicht ist, was GitHub Pages ohnehin tut.

### Erklär-Logik (Kernstück, genauer)

Eingabe: Stellung vor dem Zug, gespielter Zug, Stockfish-Analyse
(MultiPV ≥ 3, Bewertung und Hauptvariante für den besten und den
gespielten Zug).

1. **Einstufung** über den Bewertungsverlust (Gewinnwahrscheinlichkeit statt
   reiner Bauerneinheiten, damit +8 → +6 nicht als Patzer zählt):
   Bester / Gut / Ungenau / Fehler / Patzer. „Einziger Zug“ und „Matt
   verpasst“ als Sonderfälle.
2. **Gründe sammeln** durch Erkennungsregeln, jede erzeugt einen Satzbaustein:
   - *Material*: Was ändert sich am Ende der Hauptvariante (Figur gewonnen
     oder verloren, Qualität).
   - *Hängende Figuren* (ungedeckt bzw. Abtauschbilanz negativ).
   - *Taktik*: Gabel, Fesselung, Spieß, Abzugsangriff, Doppelangriff,
     Grundreihenmatt, Mattdrohung, Überlastung.
   - *Eröffnungsprinzipien*: Figurenentwicklung, Zentrumskontrolle, Rochade,
     Dame zu früh, dieselbe Figur doppelt gezogen.
   - *Stellung*: Königssicherheit, offene Linien, Figurenaktivität
     (Beweglichkeit), Bauernstruktur (Doppel-, isolierte, Freibauern).
3. **Widerlegung in Worten**: Die Hauptvariante des Gegners nach einem
   schlechten Zug wird Zug für Zug in Sätze übersetzt („Danach spielt Schwarz
   Dxd2+, und weil der König nach E1 muss, fällt der Turm auf A1“).
4. **Besserer Zug**: dieselben Regeln auf den besten Zug angewendet.
5. **Ehrlicher Rückfall**: Greift keine Regel, sagt die App nüchtern, was die
   KI sieht (Bewertung und Hauptvariante in Worten), statt etwas zu erfinden.
6. Die Sätze werden auf dem Brett mit Pfeilen und Feldmarkierungen gezeigt.

Feldnamen erscheinen auch im Erklärtext groß (z. B. „Springer nach F3“),
damit sie zur Brettbeschriftung passen.

### Theorie vs. KI (meine Festlegung)

In den Eröffnungsmodi gilt ein Zug aus der Datenbank als **„Theoriezug“**
und wird nie als Fehler gebrandmarkt. Sieht die KI ihn deutlich schlechter
als die Alternativen, gibt es einen ehrlichen Zusatz („Theoriezug, aber
riskant: Nach … steht Schwarz besser. Gespielt wird er wegen …“).
Eröffnungen, die die KI insgesamt klar widerlegt (z. B. Englund-Gambit),
tragen in der Liste die Marke **„zweifelhaft“**. Sie bleiben aber lernbar,
weil man sie kennen sollte, um sie zu bestrafen.

### Lerneinheit Eröffnungen (meine Festlegung)

Er wählt eine Eröffnung und eine Seite. Die Gegner-Abweichungen kommen aus dem
zusammengeführten Eröffnungsbaum aller Varianten dieser Eröffnung.
Wiederholung nach Lernkurve läuft pro Stellung (Stellung → erwarteter Zug),
damit gemeinsame Zugfolgen nicht doppelt geübt werden. Zusätzlich kann
er sich ein **eigenes Repertoire** zusammenstellen (je Farbe eine Auswahl).

### Testen

Jede Stufe wird nach Fertigstellung veröffentlicht, damit Jonas sie direkt
auf dem iPhone ausprobieren kann (Lesbarkeit, Touch, Tempo, Offline).

## Reihenfolge (Vorschlag)

1. Brett + Feldbeschriftung + Koordinaten-Übungen (sofort nutzbar)
2. Stockfish im Browser + Analysebrett mit „Was wenn“
3. Erklär-Logik (größter Brocken, iterativ verbessert)
4. Gegen die KI spielen
5. Eröffnungen (Datenbank, Lernen/Üben, Texte der Top-40)
6. Taktik-Aufgaben + Partie analysieren
7. Offline/PWA-Feinschliff, Hosting

## Dem Entwickler überlassen

- Exakte Schwellenwerte der Einstufung, Formulierungen der Satzbausteine.
- Welche ~40 Eröffnungen die handgeschriebenen Texte bekommen.
- Rechenzeit pro Zug (Ziel: Erklärung in unter ~2 s auf einem aktuellen iPhone).
- Wie die Spielstärke-Stufen auf Stockfish-Einstellungen abgebildet werden.
- Visuelles Design im Rahmen von „groß, klar, einhändig bedienbar“.
- Test-Strategie (Erklär-Logik mit festen Teststellungen absichern).
