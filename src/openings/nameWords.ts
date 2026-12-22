/** Wortlisten für deutsche Eröffnungsnamen (benutzt von names.ts). */
export type Gender = 'f' | 'm' | 'n';

/** Familien, deren deutscher Name sich nicht aus den Wörtern ergibt. Texte aus `texts/` gehen vor. */
export const FAMILIES: Record<string, string> = {
  'Ruy Lopez': 'Spanische Partie',
  'Italian Game': 'Italienische Partie',
  'Scotch Game': 'Schottische Partie',
  'Vienna Game': 'Wiener Partie',
  'Four Knights Game': 'Vierspringerspiel',
  'Three Knights Opening': 'Dreispringerspiel',
  "Bishop's Opening": 'Läuferspiel',
  "King's Pawn Game": 'Königsbauernspiel',
  "King's Knight Opening": 'Königsspringerspiel',
  "Queen's Pawn Game": 'Damenbauernspiel',
  'Center Game': 'Mittelgambit',
  'Center Game Accepted': 'Angenommenes Mittelgambit',
  "Petrov's Defense": 'Russische Verteidigung',
  'Semi-Slav Defense': 'Halbslawische Verteidigung',
  'Semi-Slav Defense Accepted': 'Angenommene Halbslawische Verteidigung',
  'Slav Indian': 'Slawisch-Indisch',
  'Nimzo-Indian Defense': 'Nimzowitsch-Indische Verteidigung',
  'Bogo-Indian Defense': 'Bogoljubow-Indische Verteidigung',
  'Grünfeld Defense': 'Grünfeld-Indische Verteidigung',
  'Nimzo-Larsen Attack': 'Nimzowitsch-Larsen-Angriff',
  'Old Indian Defense': 'Altindische Verteidigung',
  'East Indian Defense': 'Ostindische Verteidigung',
  'Benko Gambit': 'Wolga-Gambit',
  'Benko Gambit Accepted': 'Angenommenes Wolga-Gambit',
  'Benko Gambit Declined': 'Abgelehntes Wolga-Gambit',
  'Danish Gambit': 'Nordisches Gambit',
  'Danish Gambit Accepted': 'Angenommenes Nordisches Gambit',
  'Danish Gambit Declined': 'Abgelehntes Nordisches Gambit',
  'Elephant Gambit': 'Elefantengambit',
  'Polish Opening': 'Sokolski-Eröffnung',
  'Grob Opening': 'Grobs Angriff',
  "Van't Kruijs Opening": 'Van’t-Kruijs-Eröffnung',
};

/** Zusätzliche Suchwörter für alle Namen, die den englischen Teil enthalten. */
export const SEARCH_ALIASES: [part: string, alias: string][] = [
  ["Petrov's Defense", 'Petrow Petroff'],
  ['Nimzo-Indian', 'Nimzoindische Verteidigung'],
  ['Bogo-Indian', 'Bogoindische Verteidigung'],
  ['Danish Gambit', 'Dänisches Gambit'],
  ['Benko Gambit', 'Benkö-Gambit'],
  ['Marshall Attack', 'Marshall-Gambit'],
  ['Polish Opening', 'Polnische Eröffnung Orang-Utan'],
  ['Grob Opening', 'Grob-Eröffnung'],
  ['Nimzo-Larsen Attack', 'Larsen-Eröffnung'],
  ['English', 'Engländer'],
];

export const NOUNS: Record<string, [string, Gender]> = {
  Variation: ['Variante', 'f'], Line: ['Variante', 'f'], Defense: ['Verteidigung', 'f'], Opening: ['Eröffnung', 'f'],
  Trap: ['Falle', 'f'], Attack: ['Angriff', 'm'], Counterattack: ['Gegenangriff', 'm'], Gambit: ['Gambit', 'n'],
  Countergambit: ['Gegengambit', 'n'], System: ['System', 'n'],
};

/** Stamm; die Endung richtet sich nach dem Hauptwort. */
export const ADJECTIVES: Record<string, string> = {
  Accelerated: 'Beschleunigt', Hyperaccelerated: 'Hyperbeschleunigt', Delayed: 'Verzögert', Improved: 'Verbessert',
  Classical: 'Klassisch', 'Neo-Classical': 'Neoklassisch', 'Semi-Classical': 'Halbklassisch', Modern: 'Modern',
  Closed: 'Geschlossen', Open: 'Offen', Old: 'Alt', Orthodox: 'Orthodox', 'Neo-Orthodox': 'Neoorthodox',
  Traditional: 'Traditionell', Quiet: 'Ruhig', Positional: 'Positionell', Symmetrical: 'Symmetrisch',
  Symmetric: 'Symmetrisch', Dynamic: 'Dynamisch',
  American: 'Amerikanisch', Argentine: 'Argentinisch', Argentinian: 'Argentinisch', Armenian: 'Armenisch',
  Australian: 'Australisch', Austrian: 'Österreichisch', Baltic: 'Baltisch', Basque: 'Baskisch',
  Bavarian: 'Bayerisch', Bulgarian: 'Bulgarisch', Catalan: 'Katalanisch', 'Neo-Catalan': 'Neokatalanisch',
  Chinese: 'Chinesisch', Czech: 'Tschechisch', Danish: 'Dänisch', Dutch: 'Holländisch', English: 'Englisch',
  Finnish: 'Finnisch', French: 'Französisch', German: 'Deutsch', Hungarian: 'Ungarisch', Icelandic: 'Isländisch',
  Indian: 'Indisch', Irish: 'Irisch', Italian: 'Italienisch', Kazakh: 'Kasachisch', Latvian: 'Lettisch',
  Lithuanian: 'Litauisch', Mexican: 'Mexikanisch', Norwegian: 'Norwegisch', Polish: 'Polnisch',
  Portuguese: 'Portugiesisch', Romanian: 'Rumänisch', Russian: 'Russisch', Scandinavian: 'Skandinavisch',
  Scotch: 'Schottisch', Siberian: 'Sibirisch', Sicilian: 'Sizilianisch', Slav: 'Slawisch', 'Semi-Slav': 'Halbslawisch',
  Spanish: 'Spanisch', Swedish: 'Schwedisch', Ukrainian: 'Ukrainisch', Westphalian: 'Westfälisch',
  Yugoslav: 'Jugoslawisch', 'Anglo-Indian': 'Anglo-Indisch', 'Anglo-Slav': 'Anglo-Slawisch',
  'Anglo-Dutch': 'Anglo-Holländisch', 'Anglo-Scandinavian': 'Anglo-Skandinavisch',
};

/** Städtenamen und Ähnliches: „Wiener Variante“, „Wiener Gambit“. */
export const INVARIANT: Record<string, string> = {
  Aachen: 'Aachener', Amsterdam: 'Amsterdamer', Arkhangelsk: 'Archangelsker', Barmen: 'Barmer', Bayreuth: 'Bayreuther',
  Belgrade: 'Belgrader', Berlin: 'Berliner', Bielefelder: 'Bielefelder', Breslau: 'Breslauer', Brussels: 'Brüsseler',
  Budapest: 'Budapester', Cannstatter: 'Cannstatter', Carlsbad: 'Karlsbader', Cologne: 'Kölner',
  Copenhagen: 'Kopenhagener', Cracow: 'Krakauer', Dresden: 'Dresdner', 'Düsseldorf': 'Düsseldorfer',
  Edinburgh: 'Edinburgher', Frankfurt: 'Frankfurter', Gladbacher: 'Gladbacher', Graz: 'Grazer', Kiel: 'Kieler',
  Leningrad: 'Leningrader', Lisbon: 'Lissabonner', London: 'Londoner', Mannheim: 'Mannheimer',
  Marienbad: 'Marienbader', Meran: 'Meraner', Moscow: 'Moskauer', 'Nürnberg': 'Nürnberger', Paris: 'Pariser',
  Prague: 'Prager', Riga: 'Rigaer', Scheveningen: 'Scheveninger', Semmering: 'Semmeringer', Siegener: 'Siegener',
  Stockholm: 'Stockholmer', Swiss: 'Schweizer', Tashkent: 'Taschkenter', 'Tübingen': 'Tübinger', Vienna: 'Wiener',
  Viennese: 'Wiener', Warsaw: 'Warschauer', Wiesbaden: 'Wiesbadener', Zagreb: 'Zagreber', Zurich: 'Zürcher',
};

/** Werden mit dem Hauptwort zusammengeschrieben: „Abtauschvariante“. */
export const COMPOUNDS: Record<string, string> = {
  Advance: 'Vorstoß', "Bishop's": 'Läufer', Bishop: 'Läufer', Dragon: 'Drachen', Exchange: 'Abtausch', Main: 'Haupt',
  "King's": 'Königs', "King's Knight": 'Königsspringer', "King's Knight's": 'Königsspringer',
  "King's Bishop": 'Königsläufer', "King's Pawn": 'Königsbauern', "Queen's": 'Damen', "Queen's Knight": 'Damenspringer',
  "Queen's Pawn": 'Damenbauern', Knight: 'Springer', Normal: 'Normal', Standard: 'Standard', Wing: 'Flügel',
  Pawn: 'Bauern', Center: 'Zentrums', Endgame: 'Endspiel', Bayonet: 'Bajonett',
  'Two Knights': 'Zweispringer', 'Three Knights': 'Dreispringer', 'Four Knights': 'Vierspringer',
  'Two Pawns': 'Zweibauern', 'Three Pawns': 'Dreibauern', 'Three Pawn': 'Dreibauern', 'Four Pawns': 'Vierbauern',
  'Six Pawns': 'Sechsbauern',
};

/** Feste Wendungen. */
export const PHRASES: Record<string, string> = {
  "King's Indian Defense": 'Königsindische Verteidigung', "King's Indian Attack": 'Königsindischer Angriff',
  "King's Indian Variation": 'Königsindische Variante', "King's Indian System": 'Königsindisches System',
  "Queen's Indian Defense": 'Damenindische Verteidigung', "Queen's Indian Variation": 'Damenindische Variante',
  "Pseudo Queen's Indian Defense": 'Pseudo-Damenindische Verteidigung',
  'Old Indian Attack': 'Altindischer Angriff', "Modern Bishop's Opening": 'Modernes Läuferspiel',
  'Kangaroo Defense': 'Känguru-Verteidigung', 'Panno Main Line': 'Panno-Hauptvariante',
  'Neo-Grünfeld Defense': 'Neo-Grünfeld-Indische Verteidigung',
  'Two Knights Defense': 'Zweispringerspiel im Nachzug', 'Giuoco Piano': 'Giuoco Piano',
  'Fried Liver Attack': 'Fegatello-Angriff', "Noah's Ark Trap": 'Arche-Noah-Falle', "Fool's Mate": 'Narrenmatt',
  'Sea-Cadet Mate': 'Seekadettenmatt', 'Berlin Wall': 'Berliner Mauer', 'Berlin Wall Defense': 'Berliner Mauer', 'Maróczy Bind': 'Maróczy-Aufbau',
  'Poisoned Pawn Variation': 'Variante mit dem vergifteten Bauern',
  'Accelerated Dragon': 'Beschleunigter Drache', 'Hyperaccelerated Dragon': 'Hyperbeschleunigter Drache',
  'Chinese Dragon': 'Chinesischer Drache', 'Hungarian Dragon': 'Ungarischer Drache',
  'Reversed Dragon': 'Drache im Anzug', 'Reversed Sicilian': 'Sizilianisch im Anzug',
  'Reversed Closed Sicilian': 'Geschlossenes Sizilianisch im Anzug', "King's Gambit Reversed": 'Königsgambit im Nachzug',
  'Symmetrical Variation': 'Symmetrievariante', 'Modern Variations': 'Moderne Varianten',
  'Three Knights Game': 'Dreispringerspiel', 'St. Petersburg Variation': 'Sankt Petersburger Variante',
  'New York System': 'New Yorker System', 'New York Variation': 'New Yorker Variante',
  'Neo-Catalan Declined': 'Neokatalanisch abgelehnt', 'Smith-Morra Declined': 'Abgelehntes Smith-Morra-Gambit',
  'Réti Accepted': 'Angenommene Réti-Eröffnung', 'Poisoned Pawn Accepted': 'Vergifteter Bauer angenommen',
  'Poisoned Pawn Variation Declined': 'Vergifteter Bauer abgelehnt', 'Double Gambit': 'Doppelgambit',
  'Double Gambit Accepted': 'Angenommenes Doppelgambit',
  Accepted: 'angenommen', Declined: 'abgelehnt', Deferred: 'verzögert',
  Classical: 'Klassisch', Closed: 'Geschlossen', Open: 'Offen', Exchange: 'Abtausch', Advance: 'Vorstoß',
  Symmetrical: 'Symmetrisch', Traditional: 'Traditionell', Sicilian: 'Sizilianisch', 'Semi-Slav': 'Halbslawisch',
};

/** Übliche deutsche Umschrift bekannter Namen. */
export const SPELLING: Record<string, string> = {
  Alekhine: 'Aljechin', Averbakh: 'Awerbach', Belyavsky: 'Beljawski', Boleslavsky: 'Boleslawski', Botvinnik: 'Botwinnik',
  Chebanenko: 'Tschebanenko', Chekhover: 'Tschechower', Chigorin: 'Tschigorin', Chistyakov: 'Tschistjakow',
  Karpov: 'Karpow', Kasparov: 'Kasparow', Kholmov: 'Cholmow', Korchnoi: 'Kortschnoi', Levenfish: 'Löwenfisch',
  Makogonov: 'Makogonow', Nyezhmetdinov: 'Neschmetdinow', Panov: 'Panow', Petrosian: 'Petrosjan',
  Polugaevsky: 'Polugajewski', Ragozin: 'Ragosin', Shirov: 'Schirow', Smyslov: 'Smyslow', Sozin: 'Sosin',
  Spassky: 'Spasski', Sveshnikov: 'Sweschnikow', Taimanov: 'Taimanow', Tolush: 'Tolusch', Veresov: 'Weressow',
  Yudovich: 'Judowitsch', Zaitsev: 'Saizew',
};

/** Englische Wörter, die nicht als Eigenname durchgehen: Damit bleibt der Name englisch. */
export const ENGLISH = new Set(`
  Aged Alien Amazon Apocalypse Arctic Banker Battery Beach Beefeater Beginner Big Bishop Black Blockade Boor Borg Bouncing Break
  Brick Castling Cavalry Cave Celadon Center Central Chameleon Check Clam Clamp Claw Cobra Compromised Cormorant Corkscrew
  Correspondence Counterthrust Crab Creepy Crawly Crocodile Deferred Declined Accepted Defensive Development Dog Doll Double
  Dragon Dream Drill Drunken Duck Early Eastern Edge Elbow Endgame Exchange Extended Fianchettoed Fingerslip First Fishing Flank
  Flexible Florentine Fluid Folly Forcing Forgotten Four Fox Fried Full Fully Gaga Giraffe Gibbon Goblin Good Grab Great Hammer Hawk Head
  Hedgehog Hillbilly Holding Horny Horsefly Hunt Immediate Improved Inner Inverted Invitation Kangaroo Kiddie King Kingfisher
  Kingside Knight Knights Lamb Lemming Lesser Lion Liver Lizard Lobster Long Mad Martian Mongoose Monkey Monster Mosquito Move
  Mustang Netherlands New Nightingale Offer Old Oldtimer Order Original Outflank Paleface Pass Pawn Pawns Penguin Picklepuss
  Pickler Pin Plasma Poisoned Pole Porcupine Pounds Prickly Primitive Push Queen Queenside Raptor Rare Rat Refutation Retreat
  Return Reversed Rooks Sacrifice Scorpion Second Sharp Shuffle Shy Slow Small Snagglepuss Snail Snake Sodium Spike Storm
  Storming Swap Swiss Cheese Thunderbunny Toilet Tortoise Tour Transpositional Two Three Six Ultra Unicorn Valencian Venice Vulture
  Walk Wasp Wayward West Western Whip Wild Wimpy Wind Wing Woodchuck Wuss Young with and the of
  Anglo Anti Defense Gambit Attack Variation System Line Opening Frappe Mediterranean Netherlands Simul Special
  King's Queen's Bishop's Knight's Lion's
`.split(/\s+/).filter(Boolean));
