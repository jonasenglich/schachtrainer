import type { Term } from './types';

/** Fachwörter für Einsteiger, je 1–2 Sätze. */
export const GLOSSARY: Record<Term, { title: string; text: string }> = {
  gabel: {
    title: 'Gabel (Doppelangriff)',
    text: 'Eine Figur greift zwei oder mehr gegnerische Figuren gleichzeitig an. Oft kann der Gegner nur eine davon retten.',
  },
  fesselung: {
    title: 'Fesselung',
    text: 'Eine Figur kann oder sollte nicht wegziehen, weil dahinter auf derselben Linie eine wertvollere Figur steht. Steht dahinter der König, darf sie die Linie nicht verlassen.',
  },
  spiess: {
    title: 'Spieß',
    text: 'Eine wertvolle Figur wird angegriffen und muss wegziehen. Dann kann die Figur geschlagen werden, die auf derselben Linie dahinter steht.',
  },
  abzug: {
    title: 'Abzugsangriff',
    text: 'Eine Figur zieht weg und gibt damit den Angriff einer eigenen Figur frei, die dahinter steht. Wird so der König angegriffen, heißt es Abzugsschach.',
  },
  doppelschach: {
    title: 'Doppelschach',
    text: 'Zwei Figuren geben gleichzeitig Schach. Dagegen hilft nur ein Zug mit dem König.',
  },
  ueberlastung: {
    title: 'Überlastung',
    text: 'Eine Figur hat zwei Aufgaben zugleich, zum Beispiel zwei Figuren zu decken. Muss sie die eine erfüllen, bleibt die andere liegen.',
  },
  grundreihenmatt: {
    title: 'Grundreihenmatt',
    text: 'Ein Turm oder eine Dame setzt den König auf seiner Grundreihe matt (bei Weiß Reihe 1, bei Schwarz Reihe 8). Meist versperren ihm die eigenen Bauern den Fluchtweg.',
  },
  entwicklung: {
    title: 'Entwicklung',
    text: 'Entwickeln heißt, die Figuren aus der Grundstellung auf Felder zu bringen, auf denen sie mitspielen. In der Eröffnung sind meist zuerst Springer und Läufer dran.',
  },
  zentrum: {
    title: 'Zentrum',
    text: 'Das Zentrum sind die vier Felder D4, E4, D5 und E5. Wer sie kontrolliert, hat für seine Figuren meist mehr Platz.',
  },
  rochade: {
    title: 'Rochade',
    text: 'König und Turm ziehen in einem einzigen Zug: Der König geht zwei Felder zur Seite, der Turm springt über ihn auf das Feld daneben. Der König steht danach meist sicherer und der Turm kommt ins Spiel.',
  },
  freibauer: {
    title: 'Freibauer',
    text: 'Kein gegnerischer Bauer steht vor ihm auf derselben Linie oder auf den Linien daneben. Deshalb kann ihn kein Bauer mehr auf dem Weg zur Umwandlung aufhalten.',
  },
  doppelbauer: {
    title: 'Doppelbauer',
    text: 'Zwei Bauern derselben Farbe stehen auf einer Linie hintereinander. Sie können sich nicht gegenseitig decken, und der vordere versperrt dem hinteren den Weg.',
  },
  isolani: {
    title: 'Isolierter Bauer',
    text: 'Auf den Linien direkt neben ihm steht kein eigener Bauer. Deshalb kann ihn kein Bauer decken, das müssen Figuren übernehmen.',
  },
  'offene-linie': {
    title: 'Offene Linie',
    text: 'Eine Linie von oben nach unten, auf der kein Bauer steht. Türme und Dame können dort weit ins gegnerische Lager wirken.',
  },
  ungedeckt: {
    title: 'Ungedeckt',
    text: 'Keine eigene Figur könnte zurückschlagen, wenn diese Figur geschlagen wird. Greift der Gegner sie an, kann er sie umsonst gewinnen.',
  },
};
