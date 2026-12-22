import type { OpeningText } from '../types';

const s = (moves: string): string[] => moves.split(' ');

/** Königsgambit und zweifelhafte Verteidigungen nach 1. e4 e5. */
export const E4_GAMBITS: OpeningText[] = [
  {
    family: "King's Gambit",
    de: 'Königsgambit',
    side: 'white',
    main: s('e4 e5 f4'),
    idea: 'Weiß bietet im zweiten Zug den Bauern F4 an. Nimmt Schwarz ihn, ist der Bauer E5 weg, und Weiß kann mit D4 die Mitte besetzen. '
      + 'Dazu kommt die F-Linie, auf der später der Turm angreift. Der Preis: Der weiße König steht offener. '
      + 'Die KI sieht Schwarz leicht vorn, aber beide Seiten müssen genau spielen.',
    plansWhite: [
      'SF3 spielen. Das verhindert das lästige Schach auf H4.',
      'Den Läufer nach C4 stellen, rochieren und auf der F-Linie angreifen.',
      'Mit D4 die Mitte besetzen.',
    ],
    plansBlack: [
      'Den Bauern mit exF4 nehmen und ihn eine Weile verteidigen.',
      'Oder mit D5 sofort in der Mitte zurückschlagen.',
      'Oder mit LC5 ablehnen und Weiß an der kurzen Rochade hindern.',
    ],
    traps: [
      {
        title: 'Schach auf H4',
        san: s('e4 e5 f4 exf4 Nc3 Qh4+ g3 fxg3 Nf3 g2+ Nxh4 gxh1=Q'),
        text: 'Nach 3.SC3 kommt die schwarze Dame mit Schach nach H4. Jetzt ist 4.G3 der Fehler. '
          + 'Schwarz schlägt, und nach 5.SF3 rückt der Bauer mit Schach nach G2 vor. Weiß nimmt zwar die Dame, aber der Bauer schlägt den Turm auf H1 und wird selbst zur Dame. '
          + 'Schwarz hat einen Turm mehr. Weiß musste 4.KE2 spielen. Einfacher ist 3.SF3, dann gibt es kein Schach auf H4.',
      },
      {
        title: 'Den falschen Bauern genommen',
        san: s('e4 e5 f4 d5 fxe5 Qh4+ g3 Qxe4+ Qe2 Qxh1'),
        text: 'Schwarz antwortet mit 2…D5, dem Falkbeer-Gegengambit. Nimmt Weiß jetzt auf E5, ist der Weg zum König offen. '
          + 'Nach dem Schach auf H4 holt sich die Dame mit einem zweiten Schach auf E4 den Turm in der Ecke. Richtig ist 3.exD5.',
      },
    ],
  },
  {
    family: "King's Gambit Accepted",
    de: 'Angenommenes Königsgambit',
    side: 'white',
    main: s('e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5'),
    idea: 'Schwarz hat den Bauern genommen und will ihn mit G5 festhalten. Weiß greift diese Bauernkette sofort mit H4 an. '
      + 'Weiß hofft auf schnelle Entwicklung und Angriff gegen F7. Schwarz hat einen Bauern mehr, aber sein Königsflügel ist gelockert.',
    plansWhite: [
      'Mit H4 die Bauern auf G5 und F4 auseinanderreißen.',
      'Mit D4 und LxF4 den Bauern zurückholen.',
      'Den Läufer nach C4 stellen und auf F7 zielen.',
    ],
    plansBlack: [
      'Auf H4 mit G4 weiterziehen und den Springer vertreiben.',
      'Mit SF6 den Bauern E4 angreifen.',
      'Den Mehrbauern lieber zurückgeben, als in der Entwicklung stecken zu bleiben.',
    ],
    traps: [
      {
        title: 'Den Bauern falsch gedeckt',
        san: s('e4 e5 f4 exf4 Nf3 g5 h4 f6 Nxg5 fxg5 Qh5+ Ke7 Qxg5+ Nf6 e5'),
        text: 'Mit 4…F6 deckt Schwarz den Bauern G5, öffnet aber den Weg zum eigenen König. '
          + 'Weiß opfert den Springer auf G5. Nimmt Schwarz ihn, jagt 6.DH5+ den König nach E7. '
          + 'Am Ende greift der Bauer von E5 aus den Springer F6 an, der nicht weg darf, weil hinter ihm König und Dame stehen. Weiß steht auf Gewinn. Richtig ist 4…G4.',
      },
      {
        title: 'Der Turm in der Ecke',
        san: s('e4 e5 f4 exf4 Nf3 g5 h4 h6 hxg5 hxg5 Rxh8'),
        text: 'Auch 4…H6 deckt den Bauern G5 nur scheinbar. Nach 5.hxG5 darf Schwarz nicht zurückschlagen, '
          + 'weil dann die H-Linie offen ist und Weiß den Turm auf H8 nimmt. Mit 5…LG7 verliert Schwarz nur einen Bauern.',
      },
    ],
  },
  {
    family: "King's Gambit Declined",
    de: 'Abgelehntes Königsgambit',
    side: 'black',
    main: s('e4 e5 f4 Bc5 Nf3 d6 c3 Nf6'),
    idea: 'Schwarz nimmt den Bauern nicht, sondern stellt den Läufer nach C5. Von dort schaut er bis G1, und Weiß kann erst einmal nicht kurz rochieren. '
      + 'Den Bauern E5 muss Schwarz noch nicht decken, denn wer ihn schlägt, fällt in eine Falle.',
    plansWhite: [
      'Mit SF3 das Schach auf H4 verhindern. Erst dann droht Weiß wirklich, auf E5 zu nehmen.',
      'Mit C3 und D4 den Läufer vertreiben und die Mitte besetzen.',
    ],
    plansBlack: [
      'E5 mit D6 decken und mit SF6 den Bauern E4 angreifen.',
      'Den Läufer auf der Linie nach G1 behalten, damit Weiß nicht rochieren kann. Auf D4 geht er nach B6.',
      'Selbst schnell rochieren.',
    ],
    traps: [
      {
        title: 'Turm verloren',
        san: s('e4 e5 f4 Bc5 fxe5 Qh4+ g3 Qxe4+ Qe2 Qxh1'),
        text: 'Weiß nimmt mit 3.fxE5 einen Bauern, der nur scheinbar umsonst ist. Nach 3…DH4+ muss sich Weiß mit 4.G3 wehren. '
          + 'Dann schlägt die Dame auf E4 mit Schach und greift gleichzeitig den Turm auf H1 an. Richtig war 3.SF3.',
      },
      {
        title: 'Matt im vierten Zug',
        san: s('e4 e5 f4 Bc5 fxe5 Qh4+ Ke2 Qxe4#'),
        text: 'Dieselbe Falle, aber Weiß weicht mit dem König nach E2 aus. Das ist noch schlimmer: Die Dame schlägt auf E4 und setzt matt. '
          + 'Der Läufer auf C5 nimmt dem König dabei das Feld F2.',
      },
    ],
  },
  {
    family: "King's Pawn Game: Damiano Defense",
    de: 'Damiano-Verteidigung',
    side: 'black',
    main: s('e4 e5 Nf3 f6 Nxe5'),
    dubious: true,
    idea: 'Schwarz deckt den Bauern E5 mit dem Bauern F6. Das sieht logisch aus, ist aber ein schlechter Zug. '
      + 'Er öffnet den Weg zum schwarzen König und nimmt dem Springer sein bestes Feld. '
      + 'Du solltest die Eröffnung nicht selbst spielen, aber wissen, wie Weiß sie bestraft.',
    plansWhite: [
      'Sofort 3.SxE5 spielen. Das Opfer funktioniert, weil DH5+ droht.',
      'Den König mit Dame und Läufer jagen, sobald Schwarz den Springer genommen hat.',
      'Wer es ruhig mag: 3.LC4 oder 3.D4, auch dann steht Weiß besser.',
    ],
    plansBlack: [
      'Den Springer auf E5 nicht nehmen, sondern 3…DE7 spielen.',
      'Den Bauern auf E4 zurückholen und die Entwicklung schnell nachholen.',
    ],
    traps: [
      {
        title: 'Dame gegen Turm',
        san: s('e4 e5 Nf3 f6 Nxe5 fxe5 Qh5+ g6 Qxe5+ Qe7 Qxh8'),
        text: '3…fxE5 ist der entscheidende Fehler. Nach 4.DH5+ G6 schlägt die Dame auf E5 mit Schach und greift zugleich den Turm auf H8 an. '
          + 'Schwarz kann nur ein Problem lösen, und der Turm geht verloren.',
      },
      {
        title: 'Der König auf Wanderschaft',
        san: s('e4 e5 Nf3 f6 Nxe5 fxe5 Qh5+ Ke7 Qxe5+ Kf7 Bc4+ d5 Bxd5+ Kg6 Qg3+'),
        text: 'Weicht der König im vierten Zug nach E7 aus, rettet er den Turm, aber nicht sich selbst. '
          + 'Dame und Läufer jagen ihn mit einem Schach nach dem anderen bis nach G6. '
          + 'Weiß hat für den Springer schon drei Bauern und einen starken Angriff. Die KI sieht Weiß klar auf Gewinn.',
      },
    ],
  },
  {
    family: 'Latvian Gambit',
    de: 'Lettisches Gambit',
    side: 'black',
    main: s('e4 e5 Nf3 f5 Nxe5 Qf6 Nc4 fxe4 Nc3'),
    dubious: true,
    idea: 'Schwarz spielt eine Art Königsgambit mit vertauschten Farben: Er greift mit F5 sofort den Bauern E4 an. '
      + 'Das führt zu wildem Spiel, schwächt aber den eigenen König. Die KI sieht Weiß nach 3.SxE5 klar im Vorteil. '
      + 'Als Überraschung kann es klappen, gegen gute Antworten nicht.',
    plansWhite: [
      'Mit 3.SxE5 den Bauern nehmen. Das ist die beste Antwort.',
      'Den Springer nach C4 zurückziehen, dann mit SC3 und D3 den Bauern E4 angreifen.',
      'Auf das Schach DH5+ achten, solange der Weg zum schwarzen König offen ist.',
    ],
    plansBlack: [
      'Mit DF6 den Springer angreifen und danach auf E4 schlagen.',
      'Die Dame nach G6 stellen, wo sie auf G2 schaut.',
      'Schnell entwickeln, weil der eigene König offen steht.',
    ],
    traps: [
      {
        title: 'Der falsche Angriff auf den Springer',
        san: s('e4 e5 Nf3 f5 Nxe5 d6 Qh5+ g6 Nxg6 hxg6 Qxh8'),
        text: 'Schwarz will den Springer mit 3…D6 vertreiben. Das ist der Fehler, denn der Weg nach H5 ist frei. '
          + 'Nach 4.DH5+ G6 schlägt der Springer auf G6. Nimmt der Bauer ihn, fällt der Turm auf H8. '
          + 'Auch mit 5…SF6 bleibt Schwarz auf Verlust. Üblich ist 3…DF6.',
      },
    ],
  },
];
