import type { OpeningText } from '../types';

const s = (moves: string): string[] => moves.split(' ');

/** Sizilianisch: 1. e4 c5. */
export const E4_SICILIAN: OpeningText[] = [
  {
    family: 'Sicilian Defense',
    de: 'Sizilianische Verteidigung',
    side: 'black',
    main: s('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3'),
    idea: 'Schwarz kämpft um das Feld D4, stellt seinen Bauern aber nicht in die Mitte, sondern auf C5. '
      + 'Spielt Weiß D4, tauscht Schwarz seinen C-Bauern gegen den wertvolleren D-Bauern in der Mitte. '
      + 'Danach sind die Stellungen ungleich: Weiß hat mehr Platz und Angriff, Schwarz hat die C-Linie und einen Bauern mehr in der Mitte.',
    plansWhite: [
      'Mit D4 die Mitte öffnen und schnell entwickeln.',
      'Oft lang rochieren und mit den Bauern gegen den schwarzen König vorrücken.',
      'Oder mit 2.C3 eine eigene Bauernmitte vorbereiten, wenn man weniger Theorie lernen will.',
    ],
    plansBlack: [
      'Den Turm nach C8 stellen und auf der C-Linie Druck machen.',
      'Mit A6 und B5 auf der Damenseite vorrücken.',
      'Den Vorstoß D5 vorbereiten. Gelingt er ohne Nachteil, steht Schwarz meistens gut.',
    ],
    traps: [
      {
        title: 'Schach auf A4',
        san: s('e4 c5 Nf3 d6 c3 Nf6 Be2 Nxe4 Qa4+ Nc6 Qxe4'),
        text: 'Weiß lässt den Bauern E4 scheinbar ungedeckt. Mit 4…SxE4 tappt Schwarz in die Falle. '
          + '5.DA4+ gibt Schach und greift auf derselben Reihe den Springer auf E4 an. Schwarz muss das Schach abwehren, und der Springer ist weg. '
          + 'Besser ist ein ruhiger Zug wie 4…G6.',
      },
      {
        title: 'Die Dame verliert ihren Beschützer',
        san: s('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bc4 g6 Nxc6 bxc6 e5 dxe5 Bxf7+ Kxf7 Qxd8'),
        text: 'Nach 6…G6 tauscht Weiß auf C6 und greift mit 8.E5 den Springer an. Nimmt Schwarz den Bauern, öffnet er die D-Linie zu seiner Dame. '
          + 'Jetzt lockt 9.LxF7+ den König weg, der die Dame gedeckt hat, und Weiß schlägt sie auf D8. '
          + 'Schwarz musste 8…SG4 spielen.',
      },
    ],
  },
  {
    family: 'Sicilian Defense: Najdorf Variation',
    de: 'Sizilianische Verteidigung: Najdorf-Variante',
    side: 'black',
    main: s('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3'),
    idea: 'Der kleine Zug A6 nimmt den weißen Figuren das Feld B5. Dadurch kann Schwarz später gefahrlos E5 spielen und mit B5 vorrücken. '
      + 'Schwarz verliert etwas Zeit, bekommt aber eine sehr bewegliche Stellung. '
      + 'Die Najdorf-Variante ist beliebt, verlangt aber viel Wissen.',
    plansWhite: [
      'Mit LE3, F3, DD2 und langer Rochade aufbauen und mit G4 am Königsflügel angreifen.',
      'Oder mit 6.LG5 und F4 schnell Druck auf den Springer F6 machen.',
      'Das Feld D5 mit einem Springer besetzen, wenn Schwarz E5 gespielt hat.',
    ],
    plansBlack: [
      'Mit E5 den Springer von D4 vertreiben.',
      'Mit B5 und LB7 oder LE6 auf der Damenseite Raum gewinnen.',
      'Den Turm nach C8 stellen und den Springer von B8 über D7 ins Spiel bringen.',
    ],
    traps: [
      {
        title: 'Der vergiftete Bauer',
        san: s('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Qb6 a3 Qxb2 Na4'),
        text: 'Weiß lässt den Bauern B2 mit 8.A3 absichtlich stehen. Nach 8…DxB2 greift 9.SA4 die Dame an, und sie findet kein sicheres Feld mehr. '
          + 'Nach A3 kann sie nicht, weil dort jetzt der Turm zurückschlägt. Schwarz verliert die Dame für wenig Ersatz. '
          + 'Nach 8…SC6 ist dagegen alles in Ordnung.',
      },
      {
        title: 'Die übersehene Fesselung',
        san: s('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 h6 Bh4 Nxe4 Bxd8'),
        text: 'Der Springer auf F6 steht vor der eigenen Dame. Schwarz schlägt trotzdem mit 8…SxE4 und hofft auf 9.SxE4 DxH4+. '
          + 'Weiß nimmt aber einfach die Dame. Was Schwarz danach zurückholen kann, ist viel weniger wert.',
      },
    ],
  },
  {
    family: 'Sicilian Defense: Dragon Variation',
    de: 'Sizilianische Verteidigung: Drachenvariante',
    side: 'black',
    main: s('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6'),
    idea: 'Schwarz stellt den Läufer nach G7. Von dort wirkt er über die lange Schräge bis zur weißen Damenseite. '
      + 'Rochiert Weiß lang, greifen beide Seiten den gegnerischen König an, und jeder Zug zählt. '
      + 'Die KI sieht Weiß etwas vorn, in der Praxis ist es für beide gefährlich.',
    plansWhite: [
      'LE3, F3, DD2 und lange Rochade spielen.',
      'Mit LH6 den starken Läufer auf G7 abtauschen.',
      'Mit H4 und H5 die H-Linie gegen den König öffnen.',
    ],
    plansBlack: [
      'Den Läufer auf G7 behalten, er ist Angreifer und Beschützer zugleich.',
      'Den Turm nach C8 stellen und den Springer über E5 nach C4 bringen.',
      'Wenn möglich mit D5 die Mitte öffnen.',
    ],
    traps: [
      {
        title: 'Der Springerausflug nach G4',
        san: s('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Ng4 Bb5+ Bd7 Qxg4'),
        text: 'Mit 6…SG4 will Schwarz den Läufer auf E3 angreifen. Der Springer ist aber nur vom Läufer auf C8 gedeckt. '
          + 'Weiß gibt 7.LB5+ Schach. Stellt Schwarz den Läufer nach D7, darf dieser G4 nicht mehr decken, weil er den König schützt. Der Springer ist verloren. '
          + 'Auch 7…SC6 hilft nicht, dann schlägt Weiß zweimal auf C6. Erst 6…LG7 spielen.',
      },
      {
        title: 'Der Angriff mit F4 und E5',
        san: s('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 f4 Bg7 e5 dxe5 fxe5 Ng4 Bb5+ Kf8 Ne6+'),
        text: 'Weiß stößt schnell mit E5 vor. Nach 8…SG4 gerät Schwarz in Schwierigkeiten, weil wieder das Schach auf B5 kommt. '
          + 'Weicht der König nach F8 aus, greift 10.SE6+ König und Dame zugleich an. Schlägt Schwarz den Springer, nimmt Weiß die Dame auf D8. '
          + 'Richtig ist 8…SfD7.',
      },
    ],
  },
  {
    family: 'Sicilian Defense: Smith-Morra Gambit',
    de: 'Sizilianische Verteidigung: Smith-Morra-Gambit',
    side: 'white',
    main: s('e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4 e6 O-O'),
    idea: 'Weiß opfert einen Bauern, damit alle Figuren schnell herauskommen. Die C-Linie und die D-Linie sind offen, und dort stehen bald die Türme. '
      + 'Schwarz hat einen Bauern mehr, muss aber lange aufpassen. '
      + 'Laut KI ist das ungefähr ausgeglichen, für Anfänger ist es mit Schwarz unangenehm.',
    plansWhite: [
      'SF3, LC4, Rochade und DE2 spielen.',
      'Die Türme nach D1 und C1 stellen, gegenüber der schwarzen Dame.',
      'Den Vorstoß E5 vorbereiten, solange der schwarze König noch in der Mitte steht.',
    ],
    plansBlack: [
      'Mit D6 und E6 einen festen Aufbau wählen.',
      'Mit A6 das Feld B5 sichern.',
      'SF6, LE7 und Rochade spielen. Mit jedem Abtausch wird der Mehrbauer wertvoller.',
    ],
    traps: [
      {
        title: 'Angriff auf F7 mit Abzug',
        san: s('e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4 Nf6 e5 Nxe5 Nxe5 dxe5 Bxf7+ Kxf7 Qxd8'),
        text: 'Auf 7.E5 nimmt Schwarz mit dem Springer, und das ist der Fehler. Nach dem Tausch auf E5 ist die D-Linie offen. '
          + 'Das Läuferopfer 9.LxF7+ lockt den König von der Dame weg, und Weiß schlägt sie auf D8. '
          + 'Besser ist 7…SG4.',
      },
      {
        title: 'Die sibirische Falle',
        san: s('e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 e6 Bc4 Qc7 O-O Nf6 Qe2 Ng4 h3 Nd4'),
        text: 'Hier fällt Weiß herein. Die schwarze Dame auf C7 und der Springer auf G4 zielen beide auf H2. '
          + 'Weiß will mit 9.H3 den Springer vertreiben, aber 9…SD4 greift die Dame an. '
          + 'Schlägt der Springer von F3 auf D4, ist H2 ungedeckt und Schwarz setzt mit DH2 matt. Weiß verliert die Dame. Besser ist 9.TD1.',
      },
    ],
  },
];
