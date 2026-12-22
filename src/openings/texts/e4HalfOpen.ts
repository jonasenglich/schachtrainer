import type { OpeningText } from '../types';

const s = (moves: string): string[] => moves.split(' ');

/** Halboffene Spiele: Schwarz antwortet nicht mit 1… e5 oder 1… c5. */
export const E4_HALF_OPEN: OpeningText[] = [
  {
    family: 'French Defense',
    de: 'Französische Verteidigung',
    side: 'black',
    main: s('e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6'),
    idea: 'Schwarz bereitet mit E6 den Zug D5 vor und greift dann den Bauern E4 an. Die Stellung ist fest, und F7 ist kein leichtes Ziel. '
      + 'Der Nachteil: Der Läufer auf C8 ist hinter den eigenen Bauern eingesperrt. '
      + 'Rückt Weiß nach E5 vor, greift Schwarz die weißen Bauern von der Seite an.',
    plansWhite: [
      'Mit E5 Platz gewinnen und die Bauern D4 und E5 gut decken.',
      'Am Königsflügel angreifen, denn dorthin zeigen die weißen Bauern.',
      'Oder mit 3.SC3 die Spannung in der Mitte halten.',
    ],
    plansBlack: [
      'Mit C5 sofort den Bauern D4 angreifen.',
      'Mit SC6 und DB6 den Druck auf D4 und B2 erhöhen.',
      'Den Läufer von C8 über D7 ins Spiel bringen oder abtauschen.',
      'Später mit F6 auch den Bauern E5 angreifen.',
    ],
    traps: [
      {
        title: 'Der verbotene Bauer D4',
        san: s('e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Nxd4 Nxd4 Qxd4 Bb5+'),
        text: 'Der Bauer D4 sieht nach 6.LD3 ungedeckt aus, weil der Läufer vor der weißen Dame steht. '
          + 'Nimmt Schwarz ihn trotzdem, zieht der Läufer mit Schach nach B5. Plötzlich steht die weiße Dame der schwarzen gegenüber, und Schwarz muss erst das Schach abwehren. '
          + 'Er verliert die Dame. Richtig ist erst 7…LD7, dann droht das Schlagen wirklich.',
      },
      {
        title: 'B2 vergessen',
        san: s('e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Be3 Qxb2'),
        text: 'Mit 6.LE3 will Weiß den Bauern D4 decken, lässt aber B2 allein. Die schwarze Dame nimmt den Bauern und greift auch noch den Turm auf A1 und den Bauern C3 an. '
          + 'Schwarz steht besser. Gut sind stattdessen 6.LE2 oder 6.A3.',
      },
    ],
  },
  {
    family: 'Caro-Kann Defense',
    de: 'Caro-Kann-Verteidigung',
    side: 'black',
    main: s('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6'),
    idea: 'Schwarz stützt D5 mit dem Bauern C6. Anders als in der Französischen Verteidigung bleibt der Weg für den Läufer von C8 frei. '
      + 'Schwarz bekommt eine sehr feste Stellung mit wenigen Schwächen. Dafür hat Weiß etwas mehr Platz.',
    plansWhite: [
      'Den Raumvorteil nutzen und schnell entwickeln.',
      'Mit H4 und H5 den Läufer auf G6 belästigen.',
      'Den Springer von F3 aus nach E5 stellen.',
    ],
    plansBlack: [
      'Den Läufer nach F5 bringen, bevor E6 gespielt wird.',
      'Mit E6, SD7 und SF6 solide entwickeln.',
      'Später mit C5 die weiße Mitte angreifen.',
    ],
    traps: [
      {
        title: 'Ersticktes Matt im sechsten Zug',
        san: s('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2 Ngf6 Nd6#'),
        text: 'Schwarz spielt 5…SgF6 fast automatisch, und das ist sofort Matt. Der Springer auf D6 gibt Schach, und der Bauer E7 darf ihn nicht schlagen, '
          + 'weil sonst die Dame auf E2 den König angreift. Alle Fluchtfelder sind von eigenen Figuren besetzt. '
          + 'Auf 5.DE2 hilft zum Beispiel 5…SdF6 mit dem anderen Springer.',
      },
      {
        title: 'Gierig auf E5',
        san: s('e4 c6 d4 d5 f3 dxe4 fxe4 e5 dxe5 Qh4+ g3 Qxe4+ Qe2 Qxh1'),
        text: 'Weiß hat mit 3.F3 seinen König gelockert. Nimmt er jetzt noch auf E5, kommt das Schach auf H4. '
          + 'Mit 6.G3 verliert Weiß den Turm, denn die Dame schlägt auf E4 mit Schach und holt sich danach H1. '
          + 'Besser war schon 5.SF3, dann gibt es kein Schach auf H4.',
      },
    ],
  },
  {
    family: 'Scandinavian Defense',
    de: 'Skandinavische Verteidigung',
    side: 'black',
    main: s('e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6'),
    idea: 'Schwarz greift den Bauern E4 sofort mit D5 an. Nach dem Tausch kommt die schwarze Dame früh heraus und muss einmal ausweichen. '
      + 'Weiß gewinnt dadurch etwas Zeit. Dafür ist die Eröffnung leicht zu lernen, und Schwarz bekommt fast immer die gleiche feste Stellung.',
    plansWhite: [
      'Mit SC3 die Dame angreifen und dabei entwickeln.',
      'D4 und SF3 spielen und den Vorsprung in der Entwicklung nutzen.',
      'Die schwarze Dame weiter belästigen, zum Beispiel mit LD2.',
    ],
    plansBlack: [
      'Mit C6 der Dame einen Rückweg nach C7 oder D8 öffnen.',
      'Den Läufer nach F5 oder G4 bringen, erst danach E6 spielen.',
      'SF6 und SD7 spielen und den König sichern.',
    ],
    traps: [
      {
        title: 'Falsches Feld für die Dame',
        san: s('e4 d5 exd5 Qxd5 Nc3 Qc6 Bb5 Qxb5 Nxb5'),
        text: 'Nach 3…DC6 stellt Weiß den Läufer nach B5. Die Dame steht vor dem eigenen König und kann die Linie nicht verlassen. '
          + 'Sie kann höchstens den Läufer schlagen, und dann nimmt der Springer sie. Schwarz verliert die Dame für einen Läufer. '
          + 'Gute Felder sind A5, D6 und D8.',
      },
      {
        title: 'Matt mit zwei Läufern',
        san: s('e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Nf3 Bg4 Bf4 e6 h3 Bxf3 Qxf3 Bb4 Be2 Nd7 a3 O-O-O '
          + 'axb4 Qxa1+ Kd2 Qxh1 Qxc6+ bxc6 Ba6#'),
        text: 'Schwarz rochiert mit 10…O-O-O lang und hofft auf die Türme in den Ecken. Das ist gefährlich, denn der Läufer auf F4 schaut schon auf B8 und C7. '
          + 'Nimmt Schwarz nach 11.axB4 beide Türme, opfert Weiß die Dame auf C6 und setzt mit dem Läufer auf A6 matt. '
          + 'Sicher ist 10…SgF6.',
      },
    ],
  },
  {
    family: 'Pirc Defense',
    de: 'Pirc-Verteidigung',
    side: 'black',
    main: s('e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O'),
    idea: 'Schwarz überlässt Weiß erst einmal die Mitte und entwickelt den Läufer nach G7. '
      + 'Später greift er die weißen Bauern mit E5 oder C5 an. '
      + 'Schwarz rochiert schnell, steht aber anfangs etwas enger und muss den richtigen Moment für den Gegenschlag finden.',
    plansWhite: [
      'Mit Bauern auf D4 und E4 viel Platz nehmen, oft auch mit F4.',
      'Den Vorstoß E5 vorbereiten, aber nicht überstürzen.',
      'Mit LE3, DD2 und LH6 den Läufer auf G7 abtauschen.',
    ],
    plansBlack: [
      'Schnell LG7 und Rochade spielen.',
      'Die weiße Mitte mit C5 oder E5 angreifen.',
      'Mit LG4 den Springer auf F3 unter Druck setzen, der D4 deckt.',
    ],
    traps: [
      {
        title: 'Der Vorstoß kommt zu früh',
        san: s('e4 d6 d4 Nf6 e5 dxe5 dxe5 Qxd1+ Kxd1 Ng4 Ke1 Nxe5'),
        text: 'Weiß rückt mit 3.E5 zu früh vor. Schwarz tauscht die Bauern und die Damen, danach darf Weiß nicht mehr rochieren. '
          + 'Mit 5…SG4 greift der Springer die Bauern E5 und F2 gleichzeitig an, und einer davon fällt. Richtig ist 3.SC3.',
      },
      {
        title: 'Die eingesperrte Dame',
        san: s('e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Bc4 Nbd7 Bxf7+ Kxf7 Ng5+ Ke8 Ne6'),
        text: 'Mit 5…SbD7 nimmt Schwarz seinem Läufer auf C8 die Sicht auf E6. Weiß opfert auf F7, und der Springer kommt über G5 nach E6. '
          + 'Dort greift er die Dame an, die von eigenen Figuren eingesperrt ist. '
          + 'Nach 7…KG8 8.SE6 DE8 9.SxC7 gewinnt Weiß immerhin einen Turm. Richtig ist 5…O-O.',
      },
    ],
  },
  {
    family: 'Modern Defense',
    de: 'Moderne Verteidigung',
    side: 'black',
    main: s('e4 g6 d4 Bg7 Nc3 d6 Be3 a6'),
    idea: 'Schwarz stellt zuerst den Läufer nach G7 und wartet ab, wie Weiß sich aufbaut. '
      + 'Der Springer von G8 bleibt noch zu Hause, dadurch kann Weiß ihn nicht mit E5 vertreiben. '
      + 'Weiß bekommt eine große Mitte, die Schwarz später angreift. Das ist flexibel, verlangt aber Geduld.',
    plansWhite: [
      'Die Mitte mit D4 und E4 besetzen und normal entwickeln.',
      'Mit LE3 und DD2 aufbauen und den Läufer auf G7 mit LH6 abtauschen.',
      'Den Läufer nach C4 stellen und auf F7 schauen.',
    ],
    plansBlack: [
      'Mit D6 das Feld E5 kontrollieren.',
      'Mit A6 und B5 auf der Damenseite vorrücken.',
      'Die weiße Mitte mit C5 oder E5 angreifen.',
    ],
    traps: [
      {
        title: 'Der König läuft ins Matt',
        san: s('e4 g6 d4 Bg7 Nf3 d6 Bc4 Nd7 Bxf7+ Kxf7 Ng5+ Kf6 Qf3#'),
        text: 'Der Zug 4…SD7 ist der Fehler, weil der Springer dem Läufer auf C8 die Sicht auf E6 nimmt. '
          + 'Weiß opfert auf F7 und gibt mit dem Springer Schach. Läuft der König nach F6, setzt die Dame auf F3 matt.',
      },
      {
        title: 'Dame ohne Ausweg',
        san: s('e4 g6 d4 Bg7 Nf3 d6 Bc4 Nd7 Bxf7+ Kxf7 Ng5+ Ke8 Ne6'),
        text: 'Das gleiche Opfer, aber der König geht zurück nach E8. Jetzt springt der Springer nach E6 und greift die Dame auf D8 an. '
          + 'Sie ist von eigenen Figuren umstellt und geht verloren. Richtig war 4…SF6.',
      },
    ],
  },
  {
    family: 'Alekhine Defense',
    de: 'Aljechin-Verteidigung',
    side: 'black',
    main: s('e4 Nf6 e5 Nd5 d4 d6 Nf3 g6 Bc4 Nb6'),
    idea: 'Schwarz greift mit dem Springer sofort den Bauern E4 an und lockt die weißen Bauern nach vorn. '
      + 'Weiß bekommt viel Platz und gewinnt Zeit, wenn er den Springer angreift. '
      + 'Schwarz hofft, dass die weit vorgerückten Bauern später schwach werden.',
    plansWhite: [
      'Mit E5 und D4 Platz gewinnen.',
      'Mit C4 den Springer noch einmal vertreiben, aber die Bauern nicht zu weit vorrücken.',
      'SF3 und LE2 oder LC4 spielen und rochieren.',
    ],
    plansBlack: [
      'Mit D6 sofort den Bauern E5 angreifen.',
      'Mit LG4 den Springer auf F3 unter Druck setzen oder mit G6 und LG7 aufbauen.',
      'Die weißen Bauern so lange angreifen, bis sie Hilfe brauchen.',
    ],
    traps: [
      {
        title: 'Der verirrte Springer',
        san: s('e4 Nf6 e5 Ne4 d4 d6 Qe2 d5 f3 Ng5 Bxg5'),
        text: 'Auf 2.E5 springt Schwarz nach E4 statt nach D5. Dort fehlt ihm bald ein Rückweg. '
          + '3…D6 ist der entscheidende Fehler: Weiß greift den Springer mit 4.DE2 an und vertreibt ihn dann mit F3. '
          + 'Jedes Feld, auf das er ausweichen kann, wird von Weiß kontrolliert. Auf G5 schlägt ihn der Läufer.',
      },
      {
        title: 'Opfer auf F7',
        san: s('e4 Nf6 e5 Nd5 d4 d6 Nf3 dxe5 Nxe5 Nd7 Nxf7 Kxf7 Qh5+ Ke6'),
        text: 'Mit 5…SD7 will Schwarz den Springer auf E5 abtauschen. Weiß opfert ihn mit 6.SxF7. '
          + 'Nach 7.DH5+ muss der König nach E6, wenn Schwarz den Springer auf D5 behalten will. '
          + 'Weiß hat eine Figur weniger, aber einen gefährlichen Angriff, und die KI sieht ihn im Vorteil. Sicherer ist 5…G6.',
      },
    ],
  },
];
