import type { OpeningText } from '../types';

const s = (moves: string): string[] => moves.split(' ');

/** 1. e4 e5 2. Sf3 Sc6 mit Lc4 oder Lb5. */
export const E4_ITALIAN_SPANISH: OpeningText[] = [
  {
    family: 'Italian Game',
    de: 'Italienische Partie',
    side: 'white',
    main: s('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O'),
    idea: 'Weiß bringt schnell Springer und Läufer heraus und kann schon im vierten Zug rochieren. '
      + 'Der Läufer auf C4 schaut auf F7. Dieser Bauer ist am Anfang der schwächste Punkt von Schwarz, weil ihn nur der König deckt. '
      + 'Mit C3 bereitet Weiß außerdem vor, später mit D4 die Mitte zu besetzen.',
    plansWhite: [
      'Früh rochieren und dann den Turm nach E1 stellen, damit E4 sicher steht.',
      'Mit C3 den Vorstoß D4 vorbereiten.',
      'Den Springer von B1 über D2 und F1 nach G3 bringen, näher an den schwarzen König.',
    ],
    plansBlack: [
      'Genauso schnell entwickeln: SF6, LC5, D6 und Rochade.',
      'Den Läufer mit A6 und LA7 in Sicherheit bringen, bevor Weiß ihn mit B4 oder D4 angreift.',
      'Im passenden Moment selbst D5 spielen und die Mitte öffnen.',
    ],
    traps: [
      {
        title: 'Der scheinbar vergessene Bauer',
        san: s('e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#'),
        text: 'Mit 3…SD4 lässt Schwarz den Bauern E5 absichtlich stehen. Nach 4.SxE5 DG5 greift die Dame den Springer und den Bauern G2 zugleich an. '
          + '5.SxF7 ist der entscheidende Fehler: Weiß greift zwar Dame und Turm an, wird aber selbst matt. '
          + 'Der Läufer auf E2 kann den Springer auf F3 nicht schlagen, weil er den König vor der Dame schützen muss. '
          + 'Einfach und gut ist stattdessen 4.SxD4.',
      },
      {
        title: 'Die Dame als Köder',
        san: s('e4 e5 Nf3 Nc6 Bc4 d6 Nc3 Bg4 h3 Bh5 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#'),
        text: 'Der Rückzug 5…LH5 ist der Fehler, denn der Läufer steht dort ungedeckt. Weiß schlägt mit 6.SxE5 und lässt sogar die Dame stehen. '
          + 'Nimmt Schwarz sie, setzen Läufer und zwei Springer matt. '
          + 'Auch nach 6…SxE5 7.DxH5 SxC4 8.DB5+ holt Weiß die Figur zurück und hat einen Bauern mehr. Besser ist 5…LxF3.',
      },
    ],
  },
  {
    family: 'Italian Game: Two Knights Defense',
    de: 'Italienische Partie: Zweispringerspiel',
    side: 'black',
    main: s('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6'),
    idea: 'Schwarz stellt sofort den zweiten Springer heraus und greift den Bauern E4 an. '
      + 'Weiß kann mit 4.SG5 gleich zweimal auf F7 zielen. Schwarz antwortet mit D5 und gibt oft einen Bauern her. '
      + 'Dafür kommen seine Figuren schneller ins Spiel, während Weiß mehrere Züge mit denselben Figuren macht.',
    plansWhite: [
      'Mit 4.SG5 den Punkt F7 angreifen und einen Bauern gewinnen.',
      'Danach den Mehrbauern behalten und die Entwicklung in Ruhe nachholen.',
      'Wer es ruhiger mag: 4.D3, Rochade und langsamer Aufbau.',
    ],
    plansBlack: [
      'Auf 4.SG5 mit D5 den Läufer aussperren und nach 5.exD5 mit SA5 den Läufer angreifen.',
      'Den Springer auf G5 mit H6 vertreiben und mit E4 nachsetzen.',
      'Schnell rochieren und den Vorsprung bei der Entwicklung für einen Angriff nutzen.',
    ],
    traps: [
      {
        title: 'Der Leberangriff (Fried Liver)',
        san: s('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3'),
        text: 'Das natürliche 5…SxD5 ist ein Fehler. Weiß opfert mit 6.SxF7 einen Springer und zieht den König heraus. '
          + 'Nach 7.DF3+ muss der König nach E6, sonst geht der Springer auf D5 verloren. '
          + 'Schwarz hat zwar eine Figur mehr, aber der König steht mitten im Feuer. Die KI sieht Weiß im Vorteil, und am Brett ist das sehr schwer zu verteidigen. '
          + 'Richtig ist 5…SA5.',
      },
      {
        title: 'Zu früh auf F7 geschlagen',
        san: s('e4 e5 Nf3 Nc6 Bc4 Nf6 Nc3 Nxe4 Bxf7+ Kxf7 Nxe4 d5'),
        text: 'Nach 4.SC3 darf Schwarz auf E4 schlagen, denn auf 5.SxE4 folgt D5 mit Angriff auf Läufer und Springer. '
          + 'Viele Spieler geben deshalb schnell noch den Läufer mit 5.LxF7+ ab. Das ist der Fehler: '
          + 'Schwarz kann zwar nicht mehr rochieren, hat aber zwei starke Bauern in der Mitte und noch beide Läufer. '
          + 'Schwarz steht klar besser. Mit 5.SxE4 D5 6.LD3 bleibt das Spiel dagegen ausgeglichen.',
      },
    ],
  },
  {
    family: 'Italian Game: Evans Gambit',
    de: 'Italienische Partie: Evans-Gambit',
    side: 'white',
    main: s('e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 d6'),
    idea: 'Ein Gambit ist ein Bauernopfer in der Eröffnung. Weiß gibt den Bauern B4 her, um den schwarzen Läufer wegzulocken und dann mit C3 anzugreifen. '
      + 'So gewinnt Weiß Zeit, um mit D4 die Mitte zu besetzen und schnell anzugreifen. '
      + 'Genau gespielt hält Schwarz das Gleichgewicht, aber ein falscher Zug wird oft hart bestraft.',
    plansWhite: [
      'Mit C3 und D4 die Mitte öffnen, bevor Schwarz rochiert hat.',
      'Mit DB3 zusammen mit dem Läufer auf den Bauern F7 zielen.',
      'Mit LA3 die schwarze Rochade stören.',
      'Rochieren und die Türme auf die offenen Linien stellen.',
    ],
    plansBlack: [
      'Den Mehrbauern im richtigen Moment zurückgeben, um in Ruhe zu entwickeln.',
      'Mit D6 die Mitte festigen und den Läufer nach B6 zurückziehen.',
      'Möglichst bald rochieren.',
      'Wer kein Risiko will, lehnt mit 4…LB6 ab.',
    ],
    traps: [
      {
        title: 'Ein Bauer zu viel',
        san: s('e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O dxc3 Qb3 Qf6 e5 Nxe5 Re1 d6 Qa4+ Bd7 Qxa5'),
        text: 'Schwarz hat schon drei Bauern genommen und greift mit 9…SxE5 nach dem vierten. Das ist der Fehler. '
          + 'Nach 10.TE1 steht der Springer auf der gleichen Linie wie der eigene König und darf nicht wegziehen. '
          + 'Schwarz deckt ihn mit D6, aber 11.DA4+ gibt Schach und greift gleichzeitig den Läufer auf A5 an. '
          + 'Weiß gewinnt diesen Läufer. Besser war 9…DG6.',
      },
      {
        title: 'Schach auf D5',
        san: s('e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Bc5 d4 exd4 O-O dxc3 Bxf7+ Kxf7 Qd5+ Kf8 Qxc5+'),
        text: 'Mit 7…dxC3 nimmt Schwarz einen Bauern zu viel. Weiß opfert auf F7 und gibt dann mit 9.DD5+ Schach. '
          + 'Die Dame greift dabei auch den ungedeckten Läufer auf C5 an und holt die Figur zurück. '
          + 'Schwarz darf nicht mehr rochieren, und sein König steht unsicher. Besser war 7…LB6 oder 7…D6.',
      },
    ],
  },
  {
    family: 'Ruy Lopez',
    de: 'Spanische Partie',
    side: 'white',
    main: s('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O'),
    idea: 'Der Läufer greift den Springer auf C6 an, und dieser Springer deckt den Bauern E5. So übt Weiß von Anfang an Druck auf die Mitte aus. '
      + 'Weiß will nichts sofort gewinnen. Er rochiert, baut mit C3 und D4 eine starke Mitte auf und behält lange einen kleinen Vorteil.',
    plansWhite: [
      'Rochieren, TE1 und C3 spielen, danach D4 vorstoßen.',
      'Den Läufer über A4 und B3 behalten; später steht er oft gut auf C2.',
      'Den Springer von B1 über D2 und F1 zum Königsflügel bringen, also auf die Seite des schwarzen Königs.',
    ],
    plansBlack: [
      'Mit A6 und B5 den Läufer zurückdrängen.',
      'E5 mit D6 festhalten und rochieren.',
      'Mit SA5 und C5 Platz auf der Damenseite gewinnen.',
    ],
    traps: [
      {
        title: 'Der gefangene Läufer (Arche Noah)',
        san: s('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4 Qxd4 c5 Qd5 Be6 Qc6+ Bd7 Qd5 c4'),
        text: 'Weiß holt sich mit 8.DxD4 den Bauern zurück. Genau das ist der Fehler. '
          + 'Schwarz greift die Dame mit C5 an, und auch die Schachs helfen Weiß nicht. '
          + 'Am Ende sperrt C4 den Läufer auf B3 ein, und er geht für zwei Bauern verloren. Besser ist 8.C3.',
      },
      {
        title: 'Den Läufer genommen, den König vergessen',
        san: s('e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 Re1 Nd6 Nxe5 Nxe5 Rxe5+ Be7 Nc3 Nxb5 Nd5 O-O Nxe7+ Kh8 Qh5 d6 Qxh7+ Kxh7 Rh5#'),
        text: 'Schwarz nimmt mit 8…SxB5 den Läufer, aber Weiß greift mit 9.SD5 sofort wieder an. '
          + 'Die Rochade 9…O-O verliert dann: Nach 10.SxE7+ KH8 11.DH5 droht das Damenopfer auf H7. '
          + 'Sieht Schwarz das nicht, folgt 12.DxH7+ und Matt durch den Turm auf H5. Sicher ist 8…O-O statt 8…SxB5.',
      },
    ],
  },
];
