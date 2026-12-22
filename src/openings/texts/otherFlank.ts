import type { OpeningText } from '../types';

const line = (s: string): string[] => s.split(' ');

/** Holländisch, Englund-Gambit und die Eröffnungen, bei denen Weiß die Mitte von der Seite angreift. */
export const FLANK_TEXTS: OpeningText[] = [
  {
    family: 'Dutch Defense',
    de: 'Holländische Verteidigung',
    side: 'black',
    main: line('d4 f5 g3 Nf6 Bg2 g6 Nf3 Bg7 O-O O-O c4 d6'),
    idea: 'Schwarz kontrolliert mit dem F-Bauern das Feld E4 und will am Königsflügel angreifen. Die Stellung ist von Anfang an ungleich, es wird selten langweilig. '
      + 'Der Nachteil: F5 bringt keine Figur ins Spiel und macht den eigenen König etwas luftiger.',
    plansWhite: [
      'Den Läufer nach G2 stellen und kurz rochieren, dort steht der König sicher.',
      'Mit C4 und Springer C3 die Mitte besetzen und dann E4 durchsetzen.',
      'Die geschwächte Diagonale H5–E8 im Auge behalten, solange Schwarz nicht rochiert hat.',
    ],
    plansBlack: [
      'Schnell rochieren, damit der König nicht in der Mitte bleibt.',
      'Mit D6 den Vorstoß E5 vorbereiten.',
      'Die Dame über E8 zum Königsflügel bringen und dort angreifen.',
    ],
    traps: [
      {
        title: 'Den Läufer gefangen, den König vergessen',
        san: line('d4 f5 Bg5 h6 Bh4 g5 Bg3 f4 e3 fxg3 Qh5#'),
        text: 'Schwarz jagt den Läufer mit H6, G5 und F4 und scheint ihn zu gewinnen. Weiß spielt aber 5. E3 und öffnet der Dame den Weg. '
          + 'Schlägt Schwarz den Läufer mit 5... fxG3, folgt Dame H5 matt, denn alle Bauern, die den König schützen könnten, sind weggezogen. Schon 4... F4 war schlecht, besser ist 4... LG7.',
      },
    ],
  },
  {
    family: 'Englund Gambit',
    de: 'Englund-Gambit',
    side: 'black',
    main: line('d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Nc3'),
    idea: 'Schwarz opfert sofort einen Bauern und hofft auf schnelle Fallen. Die Dame greift erst E5 an, gibt dann auf B4 Schach und holt sich den Bauern auf B2. '
      + 'Spielt Weiß richtig, steht Schwarz klar schlechter: Die Dame ist weit weg, und die anderen Figuren stehen noch zu Hause. Du solltest es vor allem kennen, um es zu bestrafen.',
    plansWhite: [
      'Den Bauern nehmen und mit Springer F3 und Läufer F4 decken.',
      'Nach Dame schlägt B2 unbedingt 6. SC3 spielen, nicht 6. LC3.',
      'Danach die schwarze Dame mit Turm B1 und Springer D5 jagen und dabei Figuren entwickeln.',
    ],
    plansBlack: [
      'Mit Springer C6 und Dame E7 den Bauern auf E5 angreifen.',
      'Mit der Dame auf B4 zugleich Schach geben, den Läufer auf F4 und den Bauern auf B2 angreifen.',
      'Auf einen Fehler hoffen. Gegen gute Antworten hat Schwarz keinen Ersatz für die schlechte Stellung.',
    ],
    traps: [
      {
        title: 'Matt auf C1',
        san: line('d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3 Bb4 Qd2 Bxc3 Qxc3 Qc1#'),
        text: 'Weiß greift mit 6. LC3 die Dame an, das ist der entscheidende Fehler. Schwarz stellt den Läufer nach B4, und der weiße Läufer darf die Dame nicht schlagen, weil er vor dem eigenen König steht. '
          + 'Nach 7. DD2 LxC3 darf Weiß nicht mit der Dame zurücknehmen, sonst ist es auf C1 matt. Nimmt der Springer, verliert Weiß den Turm auf A1. Richtig war 6. SC3.',
      },
      {
        title: 'So wird das Gambit bestraft',
        san: line('d4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Nc3 Bb4 Rb1 Qa3 Nd5 Bxd2+ Qxd2'),
        text: 'Weiß spielt 6. SC3 und greift die Dame dann mit dem Turm an. Der Springer auf D5 bedroht den Bauern auf C7. '
          + 'Dort würde er König und Turm gleichzeitig angreifen. Am besten deckt der König C7 von D8 aus, aber dann darf Schwarz nicht mehr rochieren. Weiß hat mehr Figuren im Spiel und steht klar besser.',
      },
    ],
    dubious: true,
  },
  {
    family: 'English Opening',
    de: 'Englische Eröffnung',
    side: 'white',
    main: line('c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7'),
    idea: 'Weiß greift das Feld D5 von der Seite an, statt gleich einen Bauern in die Mitte zu stellen. Der Läufer auf G2 verstärkt diesen Druck. '
      + 'Nach 1... E5 entsteht eine Sizilianische Verteidigung mit vertauschten Farben, und Weiß hat dabei einen Zug mehr.',
    plansWhite: [
      'Mit G3 und Läufer G2 die lange Diagonale besetzen.',
      'Am Damenflügel mit A3 und B4 Platz gewinnen.',
      'Den Vorstoß D4 vorbereiten, wenn alle Figuren bereitstehen.',
    ],
    plansBlack: [
      'Mit E5 und D5 selbst die Mitte besetzen.',
      'Den Springer von D5 rechtzeitig nach B6 zurückziehen, bevor er angegriffen verloren geht.',
      'Den Läufer nach E6 stellen, rochieren und den Vorstoß D4 bremsen.',
    ],
    traps: [
      {
        title: 'Zwei gegen einen auf D5',
        san: line('c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2 Nc6 Bxd5'),
        text: 'Der Springer auf D5 wird vom Springer C3 und vom Läufer G2 angegriffen, geschützt ist er nur von der Dame. '
          + '5... SC6 entwickelt zwar eine Figur, deckt D5 aber nicht. Weiß gewinnt einen Springer. Richtig ist 5... SB6 oder die Deckung mit 5... LE6.',
      },
      {
        title: 'Das Matt auf F2',
        san: line('c4 c5 Nf3 Nf6 d4 cxd4 Nxd4 e5 Nb5 d5 cxd5 Bc5 d6 Ne4 Nc7+ Qxc7 dxc7 Bxf2#'),
        text: 'Schwarz hat einen Bauern geopfert und zielt mit Läufer C5 und Springer E4 auf F2. Weiß sieht nur die Gabel und gibt mit 8. SC7+ Schach. '
          + 'Die Dame schlägt den Springer. Nimmt Weiß sie, setzt der Läufer auf F2 matt. Nötig war 8. E3, dann ist der Läufer auf C5 ausgesperrt.',
      },
    ],
  },
  {
    family: 'Réti Opening',
    de: 'Réti-Eröffnung',
    side: 'white',
    main: line('Nf3 d5 c4 e6 g3 Nf6 Bg2 Be7 O-O O-O b3 c5 Bb2'),
    idea: 'Weiß entwickelt zuerst den Springer und greift D5 dann mit dem C-Bauern von der Seite an. Eigene Bauern in der Mitte kommen erst später. '
      + 'Die Läufer auf G2 und B2 zielen von weitem auf die Mitte. Oft geht es durch andere Zugfolgen in das Damengambit oder die Katalanische Eröffnung über.',
    plansWhite: [
      'Beide Läufer auf die langen Diagonalen stellen: nach G2 und B2.',
      'Rochieren und dann entscheiden, ob D4 oder D3 mit E4 besser passt.',
      'Schlägt Schwarz auf C4, den Bauern mit Dame A4 oder Springer A3 zurückholen.',
    ],
    plansBlack: [
      'Den Bauern auf D5 mit E6 oder C6 fest stützen.',
      'Mit D4 vorrücken und Platz gewinnen, wenn Weiß die Mitte leer lässt.',
      'Mit C5 und Springer C6 die eigene Mitte ausbauen.',
    ],
    traps: [
      {
        title: 'Der Läufer lässt B7 allein',
        san: line('Nf3 d5 c4 Bg4 Qb3 dxc4 Qxb7 Nd7 Na3 e5 Nxc4'),
        text: '2... LG4 sieht natürlich aus, aber damit ist der Bauer auf B7 ohne Schutz. Weiß stellt die Dame nach B3 und greift ihn an. '
          + 'Weiß gewinnt den Bauern auf B7 und holt sich danach auch den auf C4 zurück. Besser ist es, D5 im zweiten Zug mit E6 oder C6 zu stützen.',
      },
    ],
  },
  {
    family: 'Bird Opening',
    de: 'Bird-Eröffnung',
    side: 'white',
    main: line('f4 d5 Nf3 Nf6 e3 g6 Be2 Bg7 O-O O-O d3 c5'),
    idea: 'Weiß kontrolliert mit dem F-Bauern das Feld E5. Das ist die Holländische Verteidigung mit vertauschten Farben, und Weiß hat einen Zug mehr. '
      + 'Die Eröffnung ist selten und überrascht viele Gegner. Dafür wird der eigene König früh etwas schwächer, und die KI sieht Schwarz schon leicht vorn.',
    plansWhite: [
      'Springer F3, E3, Läufer E2 und schnell rochieren.',
      'Den Springer nach E5 stellen, wo ihn der F-Bauer deckt.',
      'Die Dame über E1 zum Königsflügel bringen und dort angreifen.',
    ],
    plansBlack: [
      'Mit D5 und C5 die Mitte besetzen.',
      'Den Läufer nach G7 stellen, damit er E5 mitkontrolliert.',
      'Oder sofort 1... E5 spielen: Schwarz opfert einen Bauern und greift den geschwächten König an.',
    ],
    traps: [
      {
        title: 'Schach auf H4',
        san: line('f4 e5 fxe5 d6 exd6 Bxd6 Nc3 Qh4+ g3 Qxg3+ hxg3 Bxg3#'),
        text: 'Schwarz hat einen Bauern geopfert und droht Dame H4 mit Schach. Mit 4. SC3 übersieht Weiß das und wird mattgesetzt. '
          + 'Schwarz opfert die Dame auf G3, und der Läufer gibt dort Matt: Der König auf E1 hat kein freies Feld. Weiß muss 4. SF3 spielen, dann ist H4 gedeckt.',
      },
      {
        title: 'Ein Bauernzug zu viel',
        san: line('f4 e5 fxe5 d6 exd6 Bxd6 Nf3 g5 h3 Bg3#'),
        text: 'Schwarz will mit G4 den Springer auf F3 vertreiben. Weiß verhindert das mit 5. H3, aber dieser Zug nimmt dem Feld G3 den Schutz: '
          + 'Der H-Bauer steht nicht mehr auf H2. Der Läufer setzt auf G3 sofort matt. Richtig ist 5. D4 oder 5. G3.',
      },
    ],
  },
];
