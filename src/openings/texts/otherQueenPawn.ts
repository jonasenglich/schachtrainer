import type { OpeningText } from '../types';

const line = (s: string): string[] => s.split(' ');

/** Damengambit und verwandte Eröffnungen mit 1. d4 d5, dazu die Systeme mit frühem Läuferzug. */
export const QUEEN_PAWN_TEXTS: OpeningText[] = [
  {
    family: "Queen's Gambit Declined",
    de: 'Abgelehntes Damengambit',
    side: 'black',
    main: line('d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3'),
    idea: 'Weiß greift mit dem C-Bauern den Bauern auf D5 an. Schwarz schlägt nicht, sondern stützt D5 mit dem Bauern auf E6. '
      + 'So behält Schwarz einen festen Halt in der Mitte und kann bald rochieren. Der Preis: Der Läufer auf C8 ist hinter dem Bauern E6 erst einmal eingesperrt.',
    plansWhite: [
      'Figuren herausbringen: Springer nach C3 und F3, Läufer nach G5 und D3, dann rochieren.',
      'Einen Turm nach C1 stellen und auf der C-Linie Druck machen.',
      'Auf D5 tauschen und danach den B-Bauern bis B5 vorrücken, um die schwarzen Bauern auf C6 und B7 zu schwächen.',
    ],
    plansBlack: [
      'Schnell rochieren: Springer nach F6, Läufer nach E7, kurze Rochade.',
      'Im richtigen Moment mit dem C-Bauern nach C5 vorstoßen und das weiße Zentrum angreifen.',
      'Den eingesperrten Läufer befreien: mit B6 und Läufer nach B7, oder nach einem Tausch auf D5 über die geöffnete Diagonale C8–H3.',
    ],
    traps: [
      {
        title: 'Die Elefantenfalle',
        san: line('d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8'),
        text: 'Weiß glaubt, der Springer auf F6 dürfe sich nicht bewegen, weil sonst die Dame auf D8 fällt, und nimmt den Bauern mit 6. SxD5. Das ist der Fehler. '
          + 'Schwarz schlägt trotzdem zurück und gibt die Dame her. Nach dem Schach auf B4 kann Weiß nur die eigene Dame dazwischenstellen. '
          + 'Schwarz holt sich die Dame zurück und hat am Ende einen Springer mehr für einen Bauern.',
      },
      {
        title: 'Die Dame ohne Fluchtfeld',
        san: line('d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 e3 Be7 Nf3 O-O Rc1 Re8 Qc2 a6 cxd5 exd5 Bd3 c6 O-O Ne4 Bf4 f5 Nxd5 cxd5 Bc7'),
        text: 'Mit 12... F5 will Schwarz den Springer auf E4 stützen. Das verliert, denn Weiß schlägt mit dem Springer auf D5. '
          + 'Nimmt Schwarz zurück, ist die C-Linie offen und der Läufer zieht nach C7. Dort schützt ihn die Dame auf C2, und die schwarze Dame auf D8 hat kein sicheres Feld mehr: Weiß gewinnt sie.',
      },
    ],
  },
  {
    family: "Queen's Gambit Accepted",
    de: 'Angenommenes Damengambit',
    side: 'black',
    main: line('d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6'),
    idea: 'Schwarz nimmt den Bauern auf C4, will ihn aber nicht behalten. Während Weiß ihn zurückholt, entwickelt Schwarz die Figuren und greift mit C5 das weiße Zentrum an. '
      + 'Dafür hat Weiß in der Mitte zunächst mehr Platz.',
    plansWhite: [
      'Den Bauern in Ruhe zurückholen: E3 spielen, dann mit dem Läufer auf C4 schlagen.',
      'Rochieren und den Vorstoß E4 vorbereiten, um die ganze Mitte zu besetzen.',
      'Mit A4 verhindern, dass Schwarz am Damenflügel mit B5 Raum gewinnt.',
    ],
    plansBlack: [
      'Mit C5 den Bauern auf D4 angreifen.',
      'Mit A6 und B5 den Läufer auf C4 vertreiben und dabei Platz gewinnen.',
      'Den Läufer nach B7 stellen, wo er auf die Mitte zielt, und kurz rochieren.',
    ],
    traps: [
      {
        title: 'Den Bauern auf C4 festhalten',
        san: line('d4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5 Qf3 Nc6 Qxc6+'),
        text: 'Schwarz verteidigt den Mehrbauern mit 3... B5 und dann mit 4... C6. Vor allem der zweite Zug ist der Fehler, denn nach dem Tausch auf B5 ist die lange Diagonale leer. '
          + 'Die Dame auf F3 greift den Turm auf A8 an. Schwarz kann ihn nur retten, indem eine andere Figur geopfert wird. Hier verliert Schwarz den Springer auf C6.',
      },
    ],
  },
  {
    family: 'Slav Defense',
    de: 'Slawische Verteidigung',
    side: 'black',
    main: line('d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4'),
    idea: 'Schwarz stützt D5 mit dem Bauern auf C6. Anders als bei E6 bleibt der Weg für den Läufer auf C8 offen. '
      + 'Oft nimmt Schwarz später auf C4 und bringt den Läufer nach F5, bevor E6 gespielt wird.',
    plansWhite: [
      'Mit A4 verhindern, dass Schwarz den Bauern auf C4 mit B5 verteidigt.',
      'Den Bauern mit E3 und Läufer schlägt C4 zurückholen, danach rochieren.',
      'Den Vorstoß E4 vorbereiten und so den Läufer auf F5 zurückdrängen.',
    ],
    plansBlack: [
      'Den Läufer von C8 nach F5 oder G4 bringen und erst danach E6 spielen.',
      'Den anderen Läufer nach B4 stellen, um den Springer auf C3 zu bedrängen und E4 zu erschweren.',
      'Nach der Rochade das weiße Zentrum mit C5 oder E5 angreifen.',
    ],
    traps: [
      {
        title: 'Der gefesselte A-Bauer',
        san: line('d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 e3 b5 a4 a6 axb5 cxb5 Nxb5 axb5 Rxa8'),
        text: 'Schwarz stützt B5 mit 6... A6, aber dieser Bauer kann nicht helfen. Hinter ihm steht der ungeschützte Turm auf A8, und auf der A-Linie wartet der weiße Turm. '
          + 'Weiß gewinnt deshalb auf B5 einen Bauern. Schlägt Schwarz trotzdem den Springer, geht sogar der Turm verloren. Richtig ist 6... B4, der Bauer greift dann den Springer an.',
      },
      {
        title: 'Zwei Ziele für die Dame',
        san: line('d4 d5 c4 c6 Nc3 Nf6 e3 Bf5 cxd5 cxd5 Qb3 Qb6 Nxd5 Nxd5 Qxd5'),
        text: 'Sobald der Läufer C8 verlassen hat, ist der Bauer auf B7 ohne Schutz. Die Dame auf B3 greift B7 und zugleich D5 an. '
          + 'Mit 6... DB6 deckt Schwarz nur B7, und Weiß gewinnt den Bauern auf D5. Besser ist es, B7 herzugeben und mit 6... SC6 schnell Figuren zu entwickeln.',
      },
    ],
  },
  {
    family: 'Semi-Slav Defense',
    de: 'Halbslawische Verteidigung',
    side: 'black',
    main: line('d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5 Bd3'),
    idea: 'Schwarz stützt D5 gleich doppelt, mit C6 und E6. Das ist sehr stabil, sperrt aber den Läufer auf C8 ein. '
      + 'Später nimmt Schwarz oft auf C4 und spielt B5. Das gewinnt Zeit gegen den weißen Läufer und schafft Platz für den eigenen auf B7.',
    plansWhite: [
      'Mit Läufer nach D3 und Rochade den Vorstoß E4 vorbereiten.',
      'Oder den Läufer früh nach G5 stellen und Druck auf den Springer F6 machen. Das wird meist sehr scharf.',
      'Mit A4 die schwarzen Bauern am Damenflügel angreifen, wenn sie weit vorgerückt sind.',
    ],
    plansBlack: [
      'Auf C4 schlagen, sobald der weiße Läufer schon gezogen hat, und ihn dann mit B5 angreifen.',
      'Den Läufer nach B7 bringen und mit C5 seine Diagonale öffnen.',
      'Gegen E4 bereit sein: rechtzeitig in der Mitte tauschen, damit der Bauer nicht mit Angriff nach E5 läuft.',
    ],
    traps: [
      {
        title: 'Die Dame blickt über die ganze Reihe',
        san: line('d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 Bg5 Nbd7 e3 Qa5 Bd3 Ne4 Qc2 Nxg5 Nxg5 dxc4 Bxc4 Qxg5'),
        text: 'Der Springer auf E4 greift C3 und G5 zugleich an. Weiß deckt mit 8. DC2 nur C3, das ist der Fehler. Richtig ist 8. LxE4. '
          + 'Schwarz tauscht auf G5 und schlägt dann mit dem D-Bauern auf C4. Dadurch wird die fünfte Reihe frei: Der Bauer greift den Läufer auf D3 an, die Dame den Springer auf G5. Beides kann Weiß nicht retten, Schwarz gewinnt eine Figur.',
      },
      {
        title: 'Die Bauerngabel auf E5',
        san: line('d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Bd6 Bd3 O-O O-O Nbd7 e4 b6 e5 Be7 exf6 Nxf6'),
        text: 'Weiß droht nach 8. E4, den Bauern weiter nach E5 zu schieben. Schwarz übersieht das mit 8... B6. '
          + 'Der Bauer auf E5 greift dann Läufer und Springer gleichzeitig an, das nennt man Gabel. Eine der beiden Figuren geht verloren. Schwarz musste vorher in der Mitte tauschen, zum Beispiel mit 8... dxC4.',
      },
    ],
  },
  {
    family: 'Tarrasch Defense',
    de: 'Tarrasch-Verteidigung',
    side: 'black',
    main: line('d4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6 g3 Nf6 Bg2 Be7 O-O O-O'),
    idea: 'Schwarz greift sofort mit C5 die Mitte an. Oft bleibt danach ein einzelner Bauer auf D5 übrig, den kein anderer Bauer mehr decken kann. '
      + 'Diese Schwäche nimmt Schwarz bewusst in Kauf, denn dafür haben alle schwarzen Figuren freie Bahn.',
    plansWhite: [
      'Den Läufer nach G2 stellen, von dort zielt er direkt auf D5.',
      'Auf C5 tauschen, damit der Bauer D5 allein steht, und dann einen Springer auf das Feld D4 davor setzen.',
      'Figuren tauschen: Je weniger Figuren auf dem Brett sind, desto schwerer lässt sich der einzelne Bauer verteidigen.',
    ],
    plansBlack: [
      'Figuren schnell und aktiv aufstellen: Springer nach C6 und F6, rochieren, Turm nach E8.',
      'Den Läufer von C8 nach G4 oder E6 bringen.',
      'Den Bauern bei guter Gelegenheit nach D4 vorschieben und so die Schwäche in eine Stärke verwandeln.',
    ],
    traps: [
      {
        title: 'Der Bauer schützt die Dame',
        san: line('d4 d5 c4 e6 Nc3 c5 cxd5 cxd4 Qxd4 Nc6 dxc6 Qxd4 cxb7 Bxb7'),
        text: 'Schwarz opfert mit 4... cxD4 einen Bauern und greift die Dame mit dem Springer an. Weiß nimmt ihn mit 6. dxC6 und verliert die Dame, '
          + 'denn der Bauer auf D5 stand zwischen den beiden Damen. Weiß bekommt nur einen Springer und einen Bauern mehr zurück. Richtig ist es, mit der Dame wegzugehen, etwa nach D1.',
      },
      {
        title: 'Der Springer am Rand',
        san: line('d4 d5 c4 e6 Nc3 c5 cxd5 exd5 dxc5 d4 Na4 b5 cxb6 axb6 Nf3 b5 Nc3 dxc3'),
        text: 'Weiß sammelt Bauern ein, aber der Springer auf A4 steht schlecht. Nach 8. SF3 greift ihn der Bauer auf B5 an, und er hat kein sicheres Feld: '
          + 'Auf C3 schlägt ihn der D-Bauer, auf C5 der Läufer, auf B6 die Dame. Schwarz gewinnt den Springer. Weiß musste zuerst mit 8. B3 das Feld B2 für ihn frei machen.',
      },
    ],
  },
  {
    family: "Queen's Pawn Game: London System",
    de: 'Londoner System',
    side: 'white',
    main: line('d4 d5 Nf3 Nf6 Bf4 c5 e3 Nc6 Nbd2 e6 c3 Bd6 Bg3 O-O Bd3'),
    idea: 'Weiß stellt den Läufer früh nach F4 und spielt erst danach E3. So wird er nicht hinter den eigenen Bauern eingesperrt. '
      + 'Der Aufbau ist fast immer derselbe, egal was Schwarz macht. Deshalb ist er leicht zu lernen und sehr stabil.',
    plansWhite: [
      'Die Bauern auf C3, D4 und E3 aufstellen, sie stützen sich gegenseitig.',
      'Läufer nach D3 und Springer nach D2 bringen, dann rochieren.',
      'Einen Springer nach E5 setzen und von dort aus am Königsflügel angreifen.',
      'Oder in der Mitte mit E4 vorstoßen, wenn alle Figuren bereitstehen.',
    ],
    plansBlack: [
      'Mit C5 die weiße Mitte angreifen.',
      'Die Dame nach B6 stellen: Der Bauer auf B2 hat keinen Schutz mehr, seit der Läufer C1 verlassen hat.',
      'Den starken Läufer auf F4 zum Tausch zwingen, zum Beispiel mit dem eigenen Läufer auf D6.',
    ],
    traps: [
      {
        title: 'Der vergiftete Bauer auf B2',
        san: line('d4 d5 Nf3 Nf6 Bf4 c5 e3 Qb6 Nc3 Qxb2 Nb5 e6 Nc7+ Kd8 Nxa8'),
        text: 'Schwarz nimmt mit der Dame den Bauern auf B2. Schon das ist riskant, denn der Springer springt nach B5 und droht das Schach auf C7. '
          + 'Deckt Schwarz C7 nicht und spielt 6... E6, greift der Springer dort König und Turm gleichzeitig an und Weiß gewinnt den Turm auf A8. Nötig war 6... SA6, aber auch dann steht Weiß besser.',
      },
    ],
  },
  {
    family: "Queen's Pawn Game: Colle System",
    de: 'Colle-System',
    side: 'white',
    main: line('d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3 Nc6 Nbd2 Bd6 O-O O-O'),
    idea: 'Weiß baut sich ruhig mit Bauern auf C3, D4 und E3 auf und bereitet einen einzigen großen Zug vor: E4. '
      + 'Danach öffnet sich die Stellung, und der Läufer auf D3 zielt auf den schwarzen König. Bis dahin ist der Läufer auf C1 allerdings eingesperrt.',
    plansWhite: [
      'Läufer nach D3, Springer von B1 nach D2, rochieren.',
      'Auf C5 tauschen und dann E4 spielen. Droht der Bauer weiter nach E5, wird der Springer von F6 vertrieben.',
      'Danach Dame nach E2 und mit den Figuren am Königsflügel angreifen.',
    ],
    plansBlack: [
      'Mit C5 und Springer nach C6 Druck auf D4 machen.',
      'Selbst den Vorstoß E5 anstreben. Danach droht oft E4 mit Angriff auf zwei Figuren.',
      'Oder den Läufer von C8 schon im dritten Zug nach F5 bringen, wo er dem Läufer auf D3 entgegentritt.',
    ],
    traps: [
      {
        title: 'E4 und dann E5',
        san: line('d4 d5 Nf3 Nf6 e3 e6 Bd3 Bd6 Nbd2 O-O O-O b6 e4 Bb7 e5 Be7 exf6 Bxf6'),
        text: 'Schwarz entwickelt sich mit 7... LB7 scheinbar normal, übersieht aber die Drohung. Der Bauer zieht nach E5 und greift Läufer D6 und Springer F6 gleichzeitig an. '
          + 'Nur eine Figur kann sich retten, Weiß gewinnt den Springer für einen Bauern. Schwarz musste vorher auf E4 tauschen.',
      },
      {
        title: 'Dieselbe Gabel gegen Weiß',
        san: line('d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3 Nc6 Nbd2 Bd6 O-O O-O b3 e5 Bb2 e4 Bc2 exf3 Nxf3'),
        text: 'Lässt Weiß den Zug E5 zu und spielt dann sorglos 9. LB2, dreht Schwarz den Spieß um. Der Bauer auf E4 greift den Läufer D3 und den Springer F3 an. '
          + 'Weiß verliert eine Figur für einen Bauern. Richtig war es, zuerst mit 9. dxE5 zu tauschen.',
      },
    ],
  },
  {
    family: 'Trompowsky Attack',
    de: 'Trompowsky-Angriff',
    side: 'white',
    main: line('d4 Nf6 Bg5 Ne4 Bf4 d5 e3 c5 Bd3'),
    idea: 'Weiß stellt den Läufer schon im zweiten Zug nach G5 und will oft auf F6 tauschen. Schlägt Schwarz dann mit einem Bauern zurück, stehen zwei Bauern auf derselben Linie hintereinander, und das ist eine kleine Schwäche. '
      + 'Außerdem kommt Schwarz so nicht zu den gewohnten Aufstellungen.',
    plansWhite: [
      'Nach Springer E4 den Läufer nach F4 zurückziehen und den Springer später mit F3 oder Läufer D3 befragen.',
      'Nach 2... E6 mit 3. E4 gleich die Mitte besetzen.',
      'Auf F6 tauschen, wenn Schwarz danach Doppelbauern bekommt.',
    ],
    plansBlack: [
      'Mit 2... SE4 den Läufer sofort angreifen, damit er noch einmal ziehen muss.',
      'Mit C5 und Dame nach B6 den Bauern auf B2 angreifen, den der Läufer nicht mehr schützt.',
      'Oder ruhig mit D5 und E6 spielen und die Mitte festhalten.',
    ],
    traps: [
      {
        title: 'Schach auf A5',
        san: line('d4 Nf6 Bg5 c6 e3 Qa5+ Nc3 Qxg5'),
        text: '2... C6 sieht harmlos aus, macht aber der Dame den Weg nach A5 frei. Nach dem normalen Zug 3. E3 gibt sie dort Schach und greift gleichzeitig den ungeschützten Läufer auf G5 an. '
          + 'Weiß muss das Schach abwehren und verliert den Läufer. Einfach und gut ist stattdessen 3. LxF6.',
      },
      {
        title: 'Matt in sechs Zügen',
        san: line('d4 Nf6 Bg5 Ne4 Bf4 g5 Be5 f6 e3 fxe5 Qh5#'),
        text: 'Schwarz jagt den Läufer mit Bauernzügen vor dem eigenen König. Weiß lässt ihn mit 5. E3 einfach stehen und öffnet der Dame den Weg. '
          + 'Schlägt Schwarz mit 5... fxE5 zu, folgt Dame H5 matt: Die Diagonale H5–E8 ist offen, und nichts kann sich dazwischenstellen.',
      },
    ],
  },
];
