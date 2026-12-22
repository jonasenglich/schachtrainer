import type { OpeningText } from '../types';

const line = (s: string): string[] => s.split(' ');

/** Eröffnungen nach 1. d4 Sf6: Schwarz lässt die Bauern in der Mitte vorerst stehen. */
export const INDIAN_TEXTS: OpeningText[] = [
  {
    family: "King's Indian Defense",
    de: 'Königsindische Verteidigung',
    side: 'black',
    main: line('d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7'),
    idea: 'Schwarz überlässt Weiß zuerst die ganze Mitte und bringt den König in Sicherheit. Der Läufer auf G7 zielt auf die lange Diagonale. '
      + 'Dann greift Schwarz die Mitte mit E5 oder C5 an. Oft entsteht ein Wettrennen: Weiß greift am Damenflügel an, Schwarz am Königsflügel beim weißen König.',
    plansWhite: [
      'Den Raumvorteil nutzen und mit D5 die Mitte schließen.',
      'Am Damenflügel mit B4 und C5 vorrücken, um dort Linien zu öffnen.',
      'Den eigenen König im Auge behalten und mit F3 die Bauern in der Mitte stützen.',
    ],
    plansBlack: [
      'Den Springer von F6 wegziehen und dann mit dem F-Bauern nach F5 vorstoßen.',
      'Weiter mit F4 und G5 die Bauern gegen den weißen König schieben.',
      'Den Läufer auf G7 möglichst behalten, er schützt den eigenen König.',
    ],
    traps: [
      {
        title: 'E5 im falschen Moment',
        san: line('d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 e5 dxe5 dxe5 Qxd8 Rxd8 Nd5 Nxe4 Bxd8'),
        text: 'Steht der weiße Läufer schon auf G5, ist 6... E5 verfrüht. Weiß tauscht die Damen, und der Springer springt nach D5. '
          + 'Der Springer auf F6 darf jetzt nicht weg, weil hinter ihm der Turm auf D8 steht. Nach 9... SxE4 gewinnt Weiß diesen Turm. Besser ist im sechsten Zug zum Beispiel C5.',
      },
      {
        title: 'Der schwache Bauer auf E4',
        san: line('d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O exd4 Nxd4 Re8 Be3 Nxe4 Nxe4 Rxe4'),
        text: 'Der Turm auf E8 und der Springer auf F6 greifen beide den Bauern auf E4 an, gedeckt ist er aber nur vom Springer auf C3. '
          + 'Mit 9. LE3 übersieht Weiß das und verliert einen Bauern. Richtig ist 9. F3, dann ist E4 ein zweites Mal gedeckt.',
      },
    ],
  },
  {
    family: 'Grünfeld Defense',
    de: 'Grünfeld-Indische Verteidigung',
    side: 'black',
    main: line('d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5'),
    idea: 'Schwarz lässt Weiß absichtlich ein großes Bauernzentrum aufbauen und greift es dann an. '
      + 'Der Läufer auf G7 und der Bauer auf C5 richten sich beide gegen D4. Hält das Zentrum, steht Weiß gut. Bricht es zusammen, hat Schwarz das bessere Spiel.',
    plansWhite: [
      'Die Bauern auf D4 und E4 gut decken, zum Beispiel mit Läufer nach E3.',
      'Einen Turm nach B1 stellen, wo er auf den Bauern B7 drückt.',
      'Den D-Bauern nach D5 vorrücken, wenn er dort sicher steht.',
    ],
    plansBlack: [
      'D4 mit allen Kräften angreifen: Läufer G7, Bauer C5, Springer C6.',
      'Den Springer auf F3 mit dem Läufer auf G4 bedrängen, denn er deckt D4.',
      'Die Dame nach A5 stellen und Druck auf den Bauern C3 machen.',
    ],
    traps: [
      {
        title: 'Der hängende Läufer auf G5',
        san: line('d4 Nf6 c4 g6 Nc3 d5 Bg5 Ne4 Nxd5 Nxg5 h4 Ne4'),
        text: 'Der Springer auf E4 greift den Läufer auf G5 an. Weiß nimmt trotzdem mit 5. SxD5 einen Bauern mit, und das kostet eine Figur. '
          + 'Schwarz schlägt den Läufer, und nach 6. H4 zieht der Springer einfach nach E4 zurück. Weiß hat nur einen Bauern für den Läufer. Richtig war es, zuerst den Läufer zu retten, etwa mit 5. LH4, oder ihn mit 5. H4 zu decken.',
      },
    ],
  },
  {
    family: 'Nimzo-Indian Defense',
    de: 'Nimzowitsch-Indische Verteidigung',
    side: 'black',
    main: line('d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O'),
    idea: 'Der Läufer auf B4 fesselt den Springer auf C3: Zieht der Springer weg, steht der weiße König im Schach. Dadurch kommt Weiß nicht so leicht zu E4. '
      + 'Schwarz ist bereit, den Läufer gegen den Springer zu tauschen. Dafür bekommt Weiß oft zwei Bauern hintereinander auf der C-Linie, die schwer zu verteidigen sind.',
    plansWhite: [
      'Mit E3, Läufer D3, Springer F3 und Rochade ruhig entwickeln.',
      'Mit A3 den Läufer befragen. Nach dem Tausch hat Weiß beide Läufer, die in offenen Stellungen stark sind.',
      'Später den Vorstoß E4 durchsetzen.',
    ],
    plansBlack: [
      'Schnell rochieren und mit D5 und C5 die Mitte angreifen.',
      'Auf C3 tauschen, wenn Weiß danach Doppelbauern bekommt.',
      'Den Bauern auf C4 belagern, zum Beispiel mit B6 und Läufer nach A6.',
    ],
    traps: [
      {
        title: 'Der gefangene Läufer',
        san: line('d4 Nf6 c4 e6 Nc3 Bb4 a3 Ba5 b4 Bb6 c5'),
        text: 'Weiß greift den Läufer mit 4. A3 an, und Schwarz zieht ihn nach A5 zurück. Das ist ein schwerer Fehler. '
          + 'Die weißen Bauern jagen ihn mit B4 und C5, und auf B6 ist er von den eigenen Bauern eingeschlossen. Schwarz bekommt für ihn nur ein paar Bauern. Richtig ist 4... LxC3+.',
      },
      {
        title: 'Zwei Angreifer auf C3',
        san: line('d4 Nf6 c4 e6 Nc3 Bb4 Bg5 h6 Bh4 g5 Bg3 Ne4 e3 Nxc3 bxc3 Bxc3+ Ke2 Bxa1 Qxa1'),
        text: 'Springer und Läufer greifen C3 gemeinsam an. Mit 7. E3 lässt Weiß das zu. Schwarz schlägt auf C3 erst mit dem Springer, dann mit dem Läufer. '
          + 'Das Schach trifft den König, und gleichzeitig hängt der Turm auf A1. Schwarz bekommt einen Turm und einen Bauern für den Läufer. Weiß musste C3 mit 7. DC2 decken.',
      },
    ],
  },
  {
    family: "Queen's Indian Defense",
    de: 'Damenindische Verteidigung',
    side: 'black',
    main: line('d4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7 O-O O-O Nc3 Ne4'),
    idea: 'Schwarz stellt den Läufer nach B7. Von dort kontrolliert er die Felder D5 und E4, ohne dass schwarze Bauern in die Mitte ziehen müssen. '
      + 'Es ist eine ruhige und sichere Eröffnung: Schwarz verhindert vor allem, dass Weiß mit E4 die ganze Mitte besetzt.',
    plansWhite: [
      'Den eigenen Läufer nach G2 stellen, damit er dem Läufer auf B7 gegenübersteht.',
      'Rochieren und dann E4 vorbereiten, etwa mit Springer C3 und Dame C2.',
      'Mit D5 die Diagonale des Läufers auf B7 verstellen, wenn der Bauer dort gedeckt ist.',
    ],
    plansBlack: [
      'Das Feld E4 kontrollieren und dort bei Gelegenheit einen Springer hinstellen.',
      'Kurz rochieren und danach mit D5 oder C5 in der Mitte mitreden.',
      'Statt nach B7 den Läufer nach A6 stellen, um den Bauern auf C4 anzugreifen.',
    ],
    traps: [
      {
        title: 'Die Mattdrohung, die nicht funktioniert',
        san: line('d4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7 O-O O-O Nc3 Ne4 Qc2 Nxc3 Ng5 Nxe2+ Qxe2 Bxg2 Kxg2 Bxg5 Bxg5 Qxg5'),
        text: 'Statt auf C3 zurückzuschlagen, droht Weiß mit 9. SG5 matt auf H7 und greift zugleich den Läufer auf B7 an. '
          + 'Doch Schwarz nimmt mit Schach auf E2, und Weiß hat keine Zeit für das Matt. Nach allen Tauschzügen hat Schwarz einen Springer und einen Bauern mehr. Richtig ist einfach 9. DxC3.',
      },
      {
        title: 'Der ungedeckte Läufer auf B7',
        san: line('d4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 d5 Ne5 dxc4 Bxb7'),
        text: 'Mit 6. SE5 hat Weiß die Diagonale für den Läufer auf G2 geöffnet. Nur der Bauer auf D5 steht noch dazwischen. '
          + 'Schlägt er auf C4, nimmt Weiß den ungedeckten Läufer auf B7 und greift auch noch den Turm auf A8 an. Schwarz muss D5 stehen lassen und sich zum Beispiel mit 6... LE7 entwickeln.',
      },
    ],
  },
  {
    family: 'Catalan Opening',
    de: 'Katalanische Eröffnung',
    side: 'white',
    main: line('d4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 a6'),
    idea: 'Weiß verbindet das Damengambit mit einem Läufer auf G2. Er zielt über die lange Diagonale auf D5, B7 und A8. '
      + 'Schlägt Schwarz auf C4, wird diese Diagonale noch offener. Weiß holt sich den Bauern meist in Ruhe zurück und behält Druck auf den Damenflügel.',
    plansWhite: [
      'Rochieren und den Bauern auf C4 mit Dame C2 oder Dame A4 zurückholen.',
      'Den Springer nach E5 stellen und so dem Läufer auf G2 den Weg öffnen.',
      'Mit A4 verhindern, dass Schwarz den Mehrbauern mit B5 festhält.',
    ],
    plansBlack: [
      'Auf C4 schlagen und die Zeit nutzen, die Weiß für das Zurückholen braucht.',
      'Mit A6 und B5 Platz am Damenflügel gewinnen und den Läufer nach B7 stellen, dem Läufer auf G2 gegenüber.',
      'Mit C5 das weiße Zentrum angreifen.',
    ],
    traps: [
      {
        title: 'Die geöffnete Diagonale',
        san: line('d4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3 b5 a4 c6 axb5 cxb5 Ne5 Bd6 Bxa8'),
        text: 'Schwarz will den Bauern auf C4 behalten und spielt B5 und C6. Nach dem Tausch auf B5 steht zwischen dem Läufer G2 und dem Turm A8 nur noch der weiße Springer. '
          + 'Mit 8. SE5 geht er aus dem Weg. Wer jetzt nur auf den Springer schaut und 8... LD6 spielt, verliert den Turm. Schwarz muss die Diagonale mit 8... SD5 schließen.',
      },
    ],
  },
  {
    family: 'Benoni Defense',
    de: 'Benoni-Verteidigung',
    side: 'black',
    main: line('d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7 Be2 O-O O-O'),
    idea: 'Schwarz greift D4 mit C5 an, und Weiß rückt nach D5 vor. Danach hat Weiß mehr Platz in der Mitte, Schwarz dafür einen Bauern mehr am Damenflügel und einen starken Läufer auf G7. '
      + 'Das Spiel wird scharf und ungleich. Die KI sieht Weiß etwas vorn, deshalb braucht Schwarz aktives Spiel.',
    plansWhite: [
      'Den Vorstoß E5 vorbereiten, er ist die größte Gefahr für Schwarz.',
      'Den Springer von F3 über D2 nach C4 bringen und den Bauern auf D6 angreifen.',
      'Mit A4 das schwarze B5 bremsen.',
    ],
    plansBlack: [
      'Mit A6 und B5 die Bauern am Damenflügel in Bewegung setzen.',
      'Den Turm nach E8 stellen und Druck auf E4 machen.',
      'Die lange Diagonale für den Läufer auf G7 offen halten.',
    ],
    traps: [
      {
        title: 'Die Fesselung, die nichts bringt',
        san: line('d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 Nxe4 Nxe4 Qe7 Qe2 f5 Nc3 Qxe2+ Bxe2'),
        text: 'Schwarz nimmt mit 6... SxE4 den Bauern und hofft, den Springer mit 7... DE7 zurückzugewinnen, weil hinter ihm der weiße König steht. '
          + 'Weiß stellt aber einfach die Dame nach E2. Nach 8... F5 zieht der Springer ruhig weg, denn der König ist jetzt durch die Dame geschützt. Weiß behält einen Springer für einen Bauern.',
      },
    ],
  },
  {
    family: 'Benko Gambit',
    de: 'Wolga-Gambit (Benkö-Gambit)',
    side: 'black',
    main: line('d4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 g6 Nc3 Bxa6 e4 Bxf1 Kxf1 d6 Nf3 Bg7'),
    idea: 'Schwarz opfert am Damenflügel einen Bauern. Dafür werden die A-Linie und die B-Linie frei, und die schwarzen Türme drücken dort lange auf die weißen Bauern A2 und B2. '
      + 'Der Läufer auf G7 hilft auf der langen Diagonale mit. Die KI sieht Weiß im Vorteil, aber die schwarzen Pläne sind einfach zu spielen.',
    plansWhite: [
      'Den König mit G3 und König G2 in Sicherheit bringen, wenn die Rochade nicht mehr geht.',
      'Den Mehrbauern behalten und mit A4 und Springer B5 die Linien am Damenflügel verstopfen.',
      'In der Mitte den Vorstoß E5 vorbereiten.',
    ],
    plansBlack: [
      'Läufer nach G7, rochieren und die Türme auf die A- und B-Linie stellen.',
      'Die Dame nach A5 oder B6 bringen, um den Druck zu verstärken.',
      'Geduldig bleiben: Der Druck hält oft auch nach dem Tausch der Damen an.',
    ],
    traps: [
      {
        title: 'Ersticktes Matt auf D6',
        san: line('d4 Nf6 c4 c5 d5 b5 cxb5 a6 Nc3 axb5 e4 b4 Nb5 Nxe4 Qe2 Nf6 Nd6#'),
        text: 'Schwarz nimmt mit 7... SxE4 einen Bauern. Weiß antwortet mit Dame E2 und greift den Springer an. Zieht er zurück nach F6, setzt Weiß auf D6 matt. '
          + 'Der Bauer auf E7 darf den Springer nicht schlagen, weil sonst die Dame auf E2 den König trifft, und alle Fluchtfelder sind von eigenen Figuren besetzt. Besser ist vorher 7... D6.',
      },
    ],
  },
  {
    family: 'Indian Defense: Budapest Gambit',
    de: 'Budapester Gambit',
    side: 'black',
    main: line('d4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7 e3 Ngxe5'),
    idea: 'Schwarz opfert im zweiten Zug den E-Bauern und greift ihn danach mit Springer, Springer und Dame wieder an. Meistens bekommt Schwarz ihn zurück. '
      + 'Dabei kommen die schwarzen Figuren schnell ins Spiel, und es gibt einige Fallen. Mit ruhigem Spiel behält Weiß einen kleinen Vorteil.',
    plansWhite: [
      'Den Bauern auf E5 mit Läufer F4 und Springer F3 decken, damit Schwarz Zeit für das Zurückholen braucht.',
      'Den Bauern dann in Ruhe zurückgeben und mit E3, Läufer E2 und Rochade entwickeln.',
      'Mit A3 den Läufer auf B4 zum Tausch zwingen, dann hat Weiß beide Läufer.',
    ],
    plansBlack: [
      'Den Bauern auf E5 mit Springer C6 und Dame E7 zurückgewinnen.',
      'Den Läufer mit Schach nach B4 entwickeln.',
      'Nach der Rochade mit D6 den Läufer auf C8 befreien.',
    ],
    traps: [
      {
        title: 'Matt durch den Springer auf D3',
        san: line('d4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7 a3 Ngxe5 axb4 Nd3#'),
        text: 'Weiß greift mit A3 den Läufer an, Schwarz lässt ihn stehen und nimmt auf E5. Schlägt Weiß jetzt gierig mit 8. axB4, ist es matt auf D3. '
          + 'Der Bauer auf E2 darf den Springer nicht schlagen, denn hinter ihm steht der König und auf E7 die schwarze Dame. Richtig ist 8. SxE5 und danach E3.',
      },
    ],
  },
];
