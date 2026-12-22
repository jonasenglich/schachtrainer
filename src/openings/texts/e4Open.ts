import type { OpeningText } from '../types';

const s = (moves: string): string[] => moves.split(' ');

/** Übrige offene Spiele nach 1. e4 e5. */
export const E4_OPEN: OpeningText[] = [
  {
    family: 'Scotch Game',
    de: 'Schottische Partie',
    side: 'white',
    main: s('e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5'),
    idea: 'Weiß öffnet mit 3.D4 sofort die Mitte, statt sie langsam vorzubereiten. '
      + 'Nach dem Abtausch hat Weiß viel Platz, und beide Läufer kommen leicht heraus. '
      + 'Dafür darf Schwarz den Springer auf D4 angreifen und bekommt ebenfalls freies Spiel.',
    plansWhite: [
      'Den Platz in der Mitte nutzen und beide Läufer schnell entwickeln.',
      'Mit E5 den Springer auf F6 vertreiben.',
      'Nach SD5 mit C4 noch einmal Druck auf den Springer machen.',
    ],
    plansBlack: [
      'Den Springer auf D4 mit LC5 oder den Bauern E4 mit SF6 angreifen.',
      'Auf E5 mit DE7 antworten und den vorgerückten Bauern unter Druck setzen.',
      'Wenn möglich D5 spielen und die Mitte auflösen.',
    ],
    traps: [
      {
        title: 'Der Läufer hinter dem Springer',
        san: s('e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Nf6 Nxc6 bxc6 Bxc5'),
        text: 'Schwarz entwickelt mit 5…SF6 ganz normal und verliert eine Figur. '
          + 'Zieht der weiße Springer von D4 weg, greift der Läufer von E3 plötzlich den Läufer auf C5 an. '
          + 'Mit 6.SxC6 greift Weiß zugleich die Dame an. Schwarz muss zurückschlagen, und Weiß nimmt auf C5. Richtig ist 5…DF6.',
      },
      {
        title: 'Die verstellte Dame',
        san: s('e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4 Bd3 Nxd4'),
        text: '6.LD3 deckt zwar E4, stellt aber den Läufer zwischen Dame und Springer. Der Springer auf D4 ist jetzt ungedeckt, und Schwarz nimmt ihn einfach. '
          + 'Die Reihenfolge ist wichtig: erst 6.SxC6 bxC6, dann 7.LD3.',
      },
    ],
  },
  {
    family: 'Four Knights Game',
    de: 'Vierspringerspiel',
    side: 'white',
    main: s('e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6'),
    idea: 'Beide Seiten stellen zuerst alle vier Springer heraus. Jeder Zug entwickelt eine Figur und schützt die Mitte. '
      + 'Das ist solide und leicht zu merken, führt aber oft zu ausgeglichenen Stellungen. Deshalb eignet es sich gut zum Einstieg.',
    plansWhite: [
      'Mit LB5 Druck auf den Springer C6 machen und rochieren.',
      'Mit LG5 den Springer auf F6 fesseln: Er kann nicht gut wegziehen, weil dahinter die Dame steht.',
      'Statt 4.LB5 geht auch 4.D4, dann öffnet sich die Mitte sofort.',
    ],
    plansBlack: [
      'Mit LB4 und Rochade solide mitspielen.',
      'Statt 4…LB4 mit 4…SD4 den Läufer auf B5 angreifen.',
      'Nicht endlos nachmachen, sondern rechtzeitig auf F6 oder D5 reagieren.',
    ],
    traps: [
      {
        title: 'Nachmachen bis zum Matt',
        san: s('e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6 Bg5 Bg4 Nd5 Nd4 Nxb4 Nxb5 Nd5 Nd4 Qd2 Qd7 '
          + 'Bxf6 Bxf3 Ne7+ Kh8 Bxg7+ Kxg7 Qg5+ Kh8 Qf6#'),
        text: 'Schwarz macht jeden Zug von Weiß nach. Mit 11…DD7 geht das schief. '
          + 'Weiß schlägt zuerst auf F6 und gibt dann mit 13.SE7+ Schach, bevor Schwarz weiter kopieren kann. '
          + 'Danach reißt 14.LxG7+ die Königsstellung auf, und die Dame setzt auf F6 matt. '
          + 'Nimmt Schwarz den Springer auf E7, verliert er die Dame. Besser war 11…SxF3+ oder schon früher ein eigener Plan.',
      },
      {
        title: 'Das Halloween-Gambit',
        san: s('e4 e5 Nf3 Nc6 Nc3 Nf6 Nxe5 Nxe5 d4 Ng6 e5 Ng8'),
        text: 'Weiß opfert mit 4.SxE5 einen ganzen Springer für einen Bauern und jagt danach die schwarzen Springer. Das sieht gefährlich aus. '
          + 'Bleibt Schwarz ruhig und zieht die Springer nach G6 und G8 zurück, hat Weiß zu wenig dafür. '
          + 'Schwarz steht mit der Mehrfigur klar besser.',
      },
    ],
  },
  {
    family: 'Vienna Game',
    de: 'Wiener Partie',
    side: 'white',
    main: s('e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3'),
    idea: 'Weiß deckt zuerst mit dem Springer den Bauern E4. Der F-Bauer bleibt frei und kann nach F4 vorrücken. '
      + 'Das ist ein ähnlicher Angriff wie im Königsgambit, nur besser vorbereitet. '
      + 'Schwarz gleicht aus, wenn er mit D5 in der Mitte zurückschlägt.',
    plansWhite: [
      'Mit F4 den Bauern E5 angreifen und die F-Linie für den Turm öffnen.',
      'Den Läufer nach C4 stellen und auf F7 zielen.',
      'SF3 spielen, rochieren und am Königsflügel angreifen.',
    ],
    plansBlack: [
      'Auf F4 sofort D5 spielen. Das ist die beste Antwort.',
      'Den Springer auf E4 festsetzen und mit LE7 und Rochade den König sichern.',
      'Danach mit C5 die weiße Mitte angreifen.',
    ],
    traps: [
      {
        title: 'Matt im fünften Zug',
        san: s('e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nxc3 Qxf7#'),
        text: 'Schwarz darf auf E4 schlagen. Weiß antwortet 4.DH5 und droht Matt auf F7. '
          + 'Wer jetzt gierig 4…SxC3 spielt, ist nach 5.DxF7 matt, weil der Läufer auf C4 die Dame deckt. '
          + 'Richtig ist 4…SD6: Der Springer deckt F7 und greift den Läufer an.',
      },
      {
        title: 'Der Springer muss nach Hause',
        san: s('e4 e5 Nc3 Nf6 f4 exf4 e5 Ng8 Nf3'),
        text: 'Im Königsgambit darf Schwarz auf F4 nehmen, hier ist es ein Fehler. Nach 4.E5 findet der Springer kein gutes Feld und muss zurück nach G8. '
          + 'Weiß hat mehr Platz und mehr Figuren im Spiel und steht besser. Richtig ist 3…D5.',
      },
    ],
  },
  {
    family: "Bishop's Opening",
    de: 'Läuferspiel',
    side: 'white',
    main: s('e4 e5 Bc4 Nf6 d3 c6 Nf3 d5 Bb3'),
    idea: 'Weiß stellt den Läufer schon im zweiten Zug nach C4, wo er auf F7 zielt. Der Springer von G1 kommt erst danach. '
      + 'So vermeidet Weiß manche Verteidigung, die Schwarz nach 2.SF3 hätte, etwa die Russische. Oft geht es in eine ruhige Italienische Partie über.',
    plansWhite: [
      'E4 mit D3 decken und in Ruhe entwickeln.',
      'SF3 und Rochade spielen, danach TE1.',
      'Den Läufer nach B3 zurückziehen, wenn Schwarz ihn mit D5 angreift.',
    ],
    plansBlack: [
      'Mit SF6 sofort den Bauern E4 angreifen.',
      'Mit C6 und D5 die Mitte besetzen und den Läufer zurückdrängen.',
      'Alternativ mit SC6 und LC5 ruhig entwickeln.',
    ],
    traps: [
      {
        title: 'Das Schäfermatt',
        san: s('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'),
        text: 'Dame und Läufer zielen gemeinsam auf F7. Mit 3…SF6 greift Schwarz zwar die Dame an, übersieht aber das Matt. '
          + 'Die Dame auf F7 ist vom Läufer gedeckt, der König kann sie nicht schlagen. '
          + 'Richtig ist 3…G6. Nach 4.DF3 deckt dann 4…SF6 den Punkt F7, und die weiße Dame steht zu früh draußen.',
      },
      {
        title: 'Zwei Schläge auf F7 und D5',
        san: s('e4 e5 Bc4 Nf6 d4 Nxe4 dxe5 Bc5 Bxf7+ Kxf7 Qd5+ Ke8 Qxe4'),
        text: 'Schwarz stellt mit 4…LC5 den Läufer heraus und übersieht, dass der Springer auf E4 ungedeckt ist. '
          + 'Weiß opfert den Läufer auf F7 und gibt mit 6.DD5+ Schach. Die Dame greift dabei auch den Springer an und schlägt ihn im nächsten Zug. '
          + 'Weiß hat einen Bauern mehr, und Schwarz darf nicht mehr rochieren. Besser ist 4…C6.',
      },
    ],
  },
  {
    family: 'Philidor Defense',
    de: 'Philidor-Verteidigung',
    side: 'black',
    main: s('e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3 Be7'),
    idea: 'Schwarz deckt den Bauern E5 mit dem Bauern D6. Das ist stabil, aber der Läufer von F8 steht dann etwas eingesperrt. '
      + 'Weiß bekommt mehr Platz. Schwarz steht etwas enger, hat aber eine feste Stellung ohne große Schwächen.',
    plansWhite: [
      'Mit D4 sofort die Mitte angreifen.',
      'Den Läufer nach C4 oder F4 entwickeln und den größeren Raum nutzen.',
      'Oft gut: DD2, lange Rochade und Angriff am Königsflügel.',
    ],
    plansBlack: [
      'Mit SF6 und LE7 schnell zur Rochade kommen.',
      'Nach der Rochade mit TE8 den Bauern E4 angreifen.',
      'Den Befreiungszug D5 spielen, sobald er möglich ist.',
    ],
    traps: [
      {
        title: 'Das Seekadettenmatt',
        san: s('e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#'),
        text: 'Schwarz glaubt, der Springer auf F3 könne nicht wegziehen, weil dahinter die Dame steht. Nach dem langsamen 4…G6 zieht er trotzdem: 5.SxE5. '
          + 'Schlägt Schwarz die Dame, ist er in zwei Zügen matt. Schlägt er stattdessen den Springer, nimmt Weiß den Läufer auf G4 und hat einen Bauern mehr. '
          + 'Besser ist 4…SC6 oder 4…SF6.',
      },
      {
        title: 'Zwei Bauern auf einmal',
        san: s('e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3'),
        text: 'Mit 3…LG4 fesselt Schwarz den Springer zu früh. Nach dem Tausch auf F3 hat Weiß Dame und Läufer schon im Spiel. '
          + 'Auf 6…SF6 greift 7.DB3 die Bauern F7 und B7 gleichzeitig an, und Schwarz kann nicht beide gut decken. '
          + 'Weiß steht klar besser. Statt 3…LG4 ist 3…exD4 oder 3…SF6 richtig.',
      },
    ],
  },
  {
    family: "Petrov's Defense",
    de: 'Russische Verteidigung',
    side: 'black',
    main: s('e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3'),
    idea: 'Schwarz deckt E5 nicht, sondern greift selbst den Bauern E4 an. Oft verschwinden beide Bauern, und die Stellung wird offen und ausgeglichen. '
      + 'Die Eröffnung gilt als sehr sicher. Man muss aber die richtige Reihenfolge kennen: erst D6, dann auf E4 schlagen.',
    plansWhite: [
      'Mit D4 und LD3 den Springer auf E4 angreifen.',
      'Rochieren und den Turm nach E1 stellen, weil die E-Linie offen ist.',
      'Mit C4 den Bauern D5 unter Druck setzen.',
    ],
    plansBlack: [
      'Den Springer auf E4 mit D5 stützen.',
      'Mit LD6 oder LE7 entwickeln und rochieren.',
      'Mit SC6 und LG4 Druck auf D4 machen.',
    ],
    traps: [
      {
        title: 'Schach und Dame weg',
        san: s('e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qe2 Nf6 Nc6+'),
        text: 'Schwarz schlägt zu früh auf E4 zurück. Nach 4.DE2 zieht er den angegriffenen Springer nach F6, und das kostet die Dame. '
          + 'Der weiße Springer springt mit Schach weg, denn hinter ihm steht die Dame auf der E-Linie. Von C6 aus greift er zugleich die Dame auf D8 an. '
          + 'Mit 4…DE7 verliert Schwarz nur einen Bauern. Am besten spielt er gleich 3…D6.',
      },
      {
        title: 'Das Stafford-Gambit',
        san: s('e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6 e5 Ne4 d3 Bc5 dxe4 Bxf2+ Ke2 Bg4+ Kxf2 Qxd1'),
        text: 'Mit 3…SC6 opfert Schwarz einen Bauern und hofft auf Fehler. Laut KI steht Weiß danach klar besser, aber 6.D3 ist ein solcher Fehler. '
          + 'Schwarz lässt den Springer stehen und spielt 6…LC5. Nimmt Weiß ihn, folgt 7…LxF2+, und der König muss die Dame im Stich lassen. '
          + 'Richtig ist 6.D4, dann behält Weiß seinen Vorteil.',
      },
    ],
  },
];
