import { Chess } from 'chess.js';
import { toDisplaySan, lineToDisplay, uciToSan } from '../chess/notation';
import type { Square } from '../core/squares';
import { describeEval, formatEval, toWhite } from '../engine/evalText';
import type { Score } from '../engine/uci';
import type { ExplainLevel } from '../settings';
import { classify, INACCURACY_FROM, MISTAKE_FROM, BLUNDER_FROM, scoreAfter } from './classify';
import { other, sideName } from './german';
import { GLOSSARY } from './glossary';
import { narrateLine } from './narrate';
import { buildContext } from './position';
import { fallbackReason, materialReasons, missedReason } from './rules/material';
import { openingReasons } from './rules/opening';
import { positionalReasons } from './rules/positional';
import { tacticReasons } from './rules/tactics';
import type {
  Category, Explanation, MoveContext, PositionAnalysis, Reason, Side, Special, Suggestion, Term, Verdict,
} from './types';

export interface ExplainInput {
  fen: string;
  uci: string;
  before: PositionAnalysis;
  /** null, wenn die Partie nach dem Zug zu Ende ist. Sonst gleiche Tiefe wie `before`. */
  after: PositionAnalysis | null;
  prev: MoveContext['prev'];
  history: string[] | null;
  level: ExplainLevel;
  /** Name der Eröffnung, wenn der Zug Theorie ist: wird dann nie Fehler genannt. */
  theory?: string | null;
  /** Den besseren Zug nirgends nennen (Üben: er soll ihn selbst finden). `better` ist dann null. */
  hideBetter?: boolean;
}

const RANK: Record<ExplainLevel, number> = { einsteiger: 0, fortgeschritten: 1, stark: 2 };
const MAX_REASONS: Record<ExplainLevel, number> = { einsteiger: 2, fortgeschritten: 3, stark: 4 };
const MAX_PLIES: Record<ExplainLevel, number> = { einsteiger: 4, fortgeschritten: 6, stark: 8 };
const NARRATE_PLIES: Record<ExplainLevel, number> = { einsteiger: 4, fortgeschritten: 4, stark: 6 };
const SHORT_MAX = 200;
/** Warnungen vor hängenden Figuren: Bei guten Zügen und Theorie ist das meist ein bewusstes Angebot. */
const HANG_KINDS = new Set(['hangs-piece', 'ignores-hanging', 'removes-defender', 'stays-hanging']);
/** Ab diesem Verlust lenken kleine Grundsätze (Gewicht unter 50) nur noch ab. */
const ONLY_REAL_FROM = 20;
/** Darunter stand eine Seite schon auf Verlust (etwa −5). */
const LOST_BELOW = 14;
/** Ab diesem Gewicht handelt ein Grund vom Matt selbst. */
const MATE_WEIGHT = 96;
/** Ab hier wird ein Nachteil eines guten Zugs erwähnt. */
const PRICE_FROM = 60;
/** Für Einsteiger nur, wenn mindestens eine Figur verloren geht und es nicht der Zug der KI ist. */
const BIG_PRICE_FROM = 80;
/** Erklärt dieser Grund einen so großen Verlust allein? Sonst kommt zuerst die nüchterne Aussage. */
function explains(r: Reason | undefined, loss: number): boolean {
  if (!r) return false;
  // Ein Bauer (Gewicht 60) ist für einen sehr großen Verlust zu wenig.
  if (loss >= 25 && r.weight <= 60 && r.kind !== 'bad-trade') return false;
  return r.weight >= (loss >= BLUNDER_FROM ? 50 : loss >= MISTAKE_FROM ? 30 : 1);
}

const TITLE: Record<Category, string> = {
  best: 'Bester Zug', good: 'Guter Zug', inaccuracy: 'Ungenau', mistake: 'Fehler', blunder: 'Patzer',
};
const SPECIAL_TITLE: Record<Special, string> = {
  checkmate: 'Schachmatt!', forced: 'Erzwungen', 'only-move': 'Einziger Zug',
  'missed-mate': 'Matt verpasst', 'allowed-mate': 'Lässt Matt zu',
};

const isBad = (c: Category): boolean => c === 'inaccuracy' || c === 'mistake' || c === 'blunder';
const inMoves = (n: number): string => (n <= 1 ? 'sofort' : `in ${n} Zügen`);

/** „deckt den Bauern auf E5“ sagen Material- und Eröffnungsregel: Es bleibt der Satz, der mehr erklärt. */
function mergeGuards(all: Reason[]): Reason[] {
  const guard = all.find((r) => r.kind === 'defends-piece');
  const object = guard && /deckt jetzt (.+? auf [A-H][1-8])/.exec(guard.text)?.[1];
  const twin = object && all.find((r) => r !== guard && r.polarity === 'good' && r.text.includes(`deckt ${object}`));
  if (!guard || !twin) return all;
  return all.filter((r) => r !== guard).map((r) => (r === twin ? { ...r, weight: Math.max(r.weight, guard.weight) } : r));
}

/** Gründe aller Regeln: passend zur Stufe, ohne Doppelte, wichtigste zuerst. */
function collect(ctx: MoveContext, level: ExplainLevel, score?: Score, more: Reason[] = []): Reason[] {
  const seen = new Set<string>();
  const all = materialReasons(ctx, score)
    .concat([tacticReasons, openingReasons, positionalReasons].flatMap((rule) => rule(ctx)), more)
    .filter((r) => RANK[r.minLevel ?? 'einsteiger'] <= RANK[level]);
  // „greift den Turm auf A1 an“ entfällt, wenn eine Gabel dasselbe sagt.
  const plain = (r: Reason): string | undefined => /^\S+ \S+ greift (\S+ \S+ auf [A-H][1-8]) an\.$/.exec(r.text)?.[1];
  const known = (r: Reason): boolean => {
    const target = plain(r);
    return !!target && all.some((x) => x !== r && x.polarity === r.polarity && !plain(x) && x.text.includes(target) && /greift/.test(x.text));
  };
  return mergeGuards(all.filter((r) => !known(r)))
    .sort((x, y) => y.weight - x.weight)
    .filter((r) => {
      const keys = [`${r.kind}|${[...r.squares].sort().join()}`, r.text];
      if (keys.some((k) => seen.has(k))) return false;
      keys.forEach((k) => seen.add(k));
      return true;
    });
}

/**
 * Was für den Zug spricht. Ein Gewinn, der schon vorher drohte, steht hinter dem eigenen Grund des Zugs; fehlt der,
 * zählt auch ein bloßer Angriff oder eine Deckung.
 */
function praiseOf(all: Reason[], ctx: MoveContext): Reason[] {
  const good = all.filter((r) => r.polarity === 'good');
  const own = good.filter((r) => r.kind !== 'keeps-winning');
  const first = own[0] ?? fallbackReason(ctx);
  return [...(first ? [first] : []), ...good.filter((r) => r.kind === 'keeps-winning'), ...own.slice(1)];
}

/** `s` aus Sicht Weiß. */
function evalSentence(s: Score): string {
  if (s.kind === 'mate') return `Die KI sieht ein Matt: ${describeEval(s)}.`;
  const words = describeEval(s);
  return `Die KI bewertet die Stellung danach mit ${formatEval(s)}: ${words === 'Ausgeglichen' ? 'ausgeglichen' : words}.`;
}

function lineSentence(fen: string, pv: string[], level: ExplainLevel): string[] {
  const line = lineToDisplay(fen, pv, MAX_PLIES[level]);
  return line ? [`Die KI erwartet danach: ${line}.`] : [];
}

const chanceSentence = (v: Verdict, mover: Side): string =>
  `Die Gewinnchance von ${sideName(mover)} sinkt laut KI von ${Math.round(v.winBefore)} % auf ${Math.round(v.winAfter)} %.`;

function displayOf(fen: string, uci: string): string | null {
  const san = uciToSan(fen, uci);
  return san && toDisplaySan(san);
}

/** Bester Zug der KI mit Gründen; `skip`: Sätze, die auch für den gespielten Zug gelten. */
function bestMove(
  before: PositionAnalysis, prev: MoveContext['prev'], history: string[] | null,
  level: ExplainLevel, max: number, skip: Set<string> = new Set(),
): (Suggestion & { used: Reason[] }) | null {
  const line = before.lines[0];
  const uci = line?.pv[0];
  if (!uci) return null;
  const pv = line.pv.slice(1);
  const ctx = buildContext(before.fen, uci, pv, prev, history);
  const display = displayOf(before.fen, uci);
  if (!ctx || !display) return null;

  const good = praiseOf(collect(ctx, level, line.score), ctx).filter((r) => !skip.has(r.text));
  const why: string[] = [];
  let used = good.slice(0, max);
  if (line.score.kind === 'mate' && line.score.value > 0) {
    const mates = new Chess(ctx.fenAfter).isCheckmate();
    used = good.filter((r) => r.weight >= MATE_WEIGHT).slice(0, 1);
    if (!used.length) {
      why.push(mates ? 'Das ist sofort Schachmatt.'
        : `Damit setzt ${sideName(ctx.mover)} laut KI in ${line.score.value} Zügen matt.`);
    }
    if (!mates) used = [...used, ...good.filter((r) => !used.includes(r))].slice(0, max - why.length);
  }
  why.push(...used.map((r) => r.text));
  if (!why.length || max > MAX_REASONS.fortgeschritten) {
    why.push(evalSentence(toWhite(line.score, ctx.mover)), ...lineSentence(ctx.fenAfter, pv, level));
  }
  return { uci, display, why, used };
}

/** Material, das der beste Zug gewonnen hätte. */
function missed(ctx: MoveContext, before: PositionAnalysis): Reason[] {
  const [uci, ...pv] = before.lines[0]?.pv ?? [];
  const best = uci ? buildContext(ctx.fen, uci, pv, ctx.prev, ctx.history) : null;
  const reason = best && missedReason(ctx, best, before.lines[0].score);
  return reason ? [reason] : [];
}

function drawSentence(fenAfter: string): string {
  const c = new Chess(fenAfter);
  if (c.isStalemate()) {
    return `Patt: ${sideName(c.turn())} steht nicht im Schach, hat aber keinen legalen Zug. Die Partie endet remis.`;
  }
  if (c.isInsufficientMaterial()) return 'Es ist zu wenig Material zum Mattsetzen übrig: Die Partie endet remis.';
  return 'Die Partie endet mit diesem Zug remis.';
}

/** Aussagen zu Matt und Sonderfällen, die vor den Regeln stehen. Scores aus Sicht der ziehenden Seite. */
function leads(v: Verdict, mover: Side, first: Score | undefined, then: Score, mateReason: boolean): string[] {
  const me = sideName(mover);
  const foe = sideName(other(mover));
  const before = first?.kind === 'mate' ? first.value : null;
  const after = then.kind === 'mate' ? then.value : null;
  if (v.special === 'forced') return ['Es gibt hier nur diesen einen legalen Zug.'];
  if (v.special === 'only-move') return ['Jeder andere Zug wäre laut KI deutlich schlechter.'];
  if (v.special === 'allowed-mate') {
    const lost = v.winBefore < LOST_BELOW ? [`${me} stand schon vorher auf Verlust.`] : [];
    return mateReason ? lost : [`${foe} kann jetzt ${inMoves(-after!)} mattsetzen.`, ...lost];
  }
  if (v.special === 'missed-mate') {
    const still = !isBad(v.category) || v.winAfter >= 85 ? ` ${me} steht aber weiter auf Gewinn.` : '';
    return [`${me} konnte laut KI ${inMoves(before!)} mattsetzen, nach diesem Zug sieht sie kein Matt mehr.${still}`];
  }
  if (v.category === 'good' && before !== null && after !== null) {
    return before > 0
      ? mateReason ? ['Auch das gewinnt, es ging aber schneller.'] : [`Auch das gewinnt: ${me} setzt laut KI in ${after} ${after === 1 ? 'weiteren Zug' : 'weiteren Zügen'} matt. Es ging aber schneller.`]
      : [`${me} war schon vorher nicht mehr zu retten, so geht das Matt aber schneller: ${foe} setzt ${inMoves(-after)} matt.`];
  }
  return [];
}

/** Der erste Satz eines Texts („2. SF3“ beendet keinen Satz). */
function firstSentence(text: string): string {
  const words = text.split(' ');
  const end = words.findIndex((w, i) => w.endsWith('.') && !/^\d+\.$/.test(w) && /^[A-ZÄÖÜ]/.test(words[i + 1] ?? ''));
  return end < 0 ? text : words.slice(0, end + 1).join(' ');
}

/**
 * Hängt Sätze in Reihenfolge aneinander. `must` kommt zuerst zum Zug (Wichtigstes vorn), der Rest nur, solange
 * Platz ist; was ganz nicht passt, darf mit seinem ersten Satz hinein.
 */
function compose(sentences: string[], must: string[]): string {
  const chosen = new Map<string, string>();
  const text = (): string => sentences.flatMap((s) => chosen.get(s) ?? []).join(' ');
  for (const s of new Set([...must, ...sentences])) {
    chosen.set(s, s);
    if (text().length > SHORT_MAX) chosen.set(s, firstSentence(s));
    if (text().length > SHORT_MAX && chosen.size > 1) chosen.delete(s);
  }
  return text();
}

export function explainMove(input: ExplainInput): Explanation | null {
  const { fen, uci, before, after, prev, history, level } = input;
  const played = after?.lines[0] ?? null;
  const known = before.lines.find((l) => l.pv[0] === uci);
  const pv = after ? played?.pv ?? known?.pv.slice(1) ?? [] : [];
  const ctx = buildContext(fen, uci, pv, prev, history);
  if (!ctx) return null;
  const { mover, fenAfter } = ctx;
  const raw = classify({ ...before, fen }, uci, after);
  const theory = input.theory ?? null;

  if (raw.special === 'checkmate') {
    const mate = collect(ctx, level).find((r) => r.polarity === 'good' && r.weight >= MATE_WEIGHT);
    const text = mate?.text ?? `Schachmatt: ${sideName(mover)} gewinnt die Partie.`;
    return {
      verdict: raw, title: SPECIAL_TITLE.checkmate, short: text, why: [text], refutation: null, better: null,
      glossary: glossaryFor([text], level), threat: null, squares: mate?.squares ?? [],
    };
  }

  // Ohne Bewertung vor oder nach dem Zug gibt es nichts Belegbares zu sagen.
  const then: Score | null = after ? scoreAfter(before, uci, after) : { kind: 'cp', value: 0 };
  if (!before.lines[0] || !then) return null;

  const isTheory = theory !== null;
  const bad = !isTheory && isBad(raw.category);
  const disputed = isTheory && raw.loss >= INACCURACY_FROM;
  const verdict: Verdict = isTheory
    ? { ...raw, category: isBad(raw.category) ? 'good' : raw.category,
      special: raw.special === 'missed-mate' || raw.special === 'allowed-mate' ? null : raw.special }
    : raw;

  // Nach dem Partieende (remis) spielen Stellungsgründe keine Rolle mehr.
  const all = after ? collect(ctx, level, then, bad && !input.hideBetter ? missed(ctx, before) : []) : [];
  const bare = !all.some((r) => r.polarity === 'good');
  const pros = after ? praiseOf(all, ctx) : [];
  const cons = all.filter((r) => r.polarity === 'bad'
    && (bad ? raw.loss < ONLY_REAL_FROM || r.weight >= 50 : !HANG_KINDS.has(r.kind)));
  const max = MAX_REASONS[level];
  const top = before.lines[0].pv[0] === uci;
  const whiteAfter = toWhite(then, mover);
  const lead = after
    ? leads(raw, mover, before.lines[0].score, then, (bad ? cons : pros).some((r) => r.weight >= MATE_WEIGHT))
    : [drawSentence(fenAfter)];
  if (!after && bad) {
    const first = before.lines[0].score;
    lead.push(raw.special === 'missed-mate'
      ? `${sideName(mover)} konnte vorher laut KI ${inMoves(first.value)} mattsetzen.` : chanceSentence(raw, mover));
  }
  const lostAnyway = (raw.category === 'good' || (raw.category === 'best' && !top)) && raw.special === null && raw.winBefore < 3;
  const mated = then.kind === 'mate' && then.value <= 0;

  const extra: string[] = [];
  // Führt der Zug ins Matt, erklärt nur das den Fehler.
  const intoMate = bad && (cons[0]?.weight ?? 0) >= MATE_WEIGHT;
  // Das Matt selbst ist wichtiger als der Hinweis, dass die Partie schon verloren war.
  if (intoMate) extra.push(...lead.splice(0));
  const main = intoMate ? cons.slice(0, 1) : (bad ? cons : pros).slice(0, max);
  const texts = main.map((r) => r.text);
  const sober: string[] = [];
  /** Nachteil eines guten Zugs, für den sonst (fast) nichts spricht: gehört auch in den kurzen Text. */
  let drawback: string | null = null;

  if (bad) {
    if (after && !lead.length && !explains(main[0], raw.loss)) {
      sober.push(chanceSentence(raw, mover), ...lineSentence(fenAfter, pv, level));
      if (main.length) texts[0] = `Dazu kommt: ${texts[0]}`;
    }
    const plus = pros.find((r) => r.weight >= 30);
    if (plus && raw.category !== 'blunder' && main.length < max && !mated) {
      extra.push(`Immerhin: ${plus.text} Das wiegt den Nachteil aber nicht auf.`);
    }
  } else {
    const price = mated || lostAnyway || raw.special === 'forced' ? undefined : cons.find((r) => disputed || (bare && (!top || r.weight >= 50))
      || r.weight >= (level !== 'einsteiger' ? PRICE_FROM : top ? Infinity : BIG_PRICE_FROM));
    if (price) {
      const but = disputed ? '' : top
        ? ' Etwas Besseres sieht die KI hier aber nicht.' : ' Laut KI kostet der Zug trotzdem kaum etwas.';
      // Ohne Vorzug davor wäre „Einen Nachteil gibt es“ ein seltsamer Anfang.
      const text = `${main.length ? 'Einen Nachteil gibt es: ' : ''}${price.text}${but}`;
      if (bare) drawback = text;
      (main.length ? extra : sober).push(text);
    }
    if (after && !main.length) {
      if (!lead.length && !disputed && !price) {
        sober.push(raw.category !== 'best' ? 'Der Zug kostet laut KI kaum etwas.'
          : top ? 'Die KI findet hier keinen besseren Zug.' : 'Die KI findet hier keinen Zug, der merklich besser ist.');
      }
      if (!lead.length || then.kind !== 'mate') sober.push(evalSentence(whiteAfter));
      sober.push(...lineSentence(fenAfter, pv, level));
    }
  }

  const better = raw.category === 'best' || input.hideBetter ? null
    : bestMove({ ...before, fen }, prev, history, level, max, new Set(pros.map((r) => r.text)));

  const opening: string[] = [];
  const note: string[] = [];
  if (isTheory) opening.push(theory ? `Das ist Eröffnungstheorie: ${theory}.` : 'Das ist Eröffnungstheorie.');
  if (disputed) {
    const risky = raw.loss >= BLUNDER_FROM ? 'Der Zug ist aber riskant: ' : '';
    note.push(better ? `${risky}Die KI zieht hier ${better.display} vor.` : `${risky}Die KI zieht hier einen anderen Zug vor.`);
  }

  const why = [...opening, ...lead, ...sober, ...texts, ...extra, ...note];
  if (disputed) why.push(chanceSentence(raw, mover));
  if (level === 'stark' && after) {
    why.push(`Bewertung aus Sicht von Weiß: vorher ${formatEval(toWhite(before.lines[0].score, mover))}, danach ${formatEval(whiteAfter)}.`);
    if (!sober.length) why.push(...lineSentence(fenAfter, pv, level));
  }

  // Wichtigste Aussage: beim Sonderfall Matt/Remis die Einleitung, sonst der stärkste Grund.
  const key = !after || (bad && lead.length) ? lead[0] : sober[0] ?? texts[0] ?? lead[0];
  const hint = bad && better ? [`Besser war ${better.display}.`] : [];
  const short = compose(
    [...opening, ...lead, ...sober.slice(0, 2), ...texts.slice(0, 2), ...(intoMate || drawback ? extra : []), ...note, ...hint],
    [key, drawback, ...note, ...hint].filter((s) => s !== undefined && s !== null),
  );

  let refutation: string[] | null = null;
  if (bad && pv.length) {
    const told = narrateLine(fenAfter, pv, NARRATE_PLIES[level], ctx);
    // Ein Materialplus für den, der gerade gepatzt hat, würde hier nur verwirren: Dann zählt die Bewertung.
    const plus = told.length > 1 && /^Am Ende dieser Folge(?:,.+?,)? hat (Weiß|Schwarz)/.exec(told[told.length - 1])?.[1] === sideName(mover);
    if (plus) told[told.length - 1] = evalSentence(whiteAfter);
    const plain = told.length ? told : lineSentence(fenAfter, pv, level);
    refutation = plain.length ? plain : null;
  }
  const reply = bad ? pv[0] : undefined;
  return {
    verdict,
    title: isTheory ? 'Theoriezug' : raw.special ? SPECIAL_TITLE[raw.special]
      : lostAnyway ? 'Schon verloren' : TITLE[raw.category],
    short,
    why,
    refutation,
    better: better && { uci: better.uci, display: better.display, why: better.why },
    glossary: glossaryFor([...why, ...(refutation ?? []), ...(better?.why ?? [])], level),
    threat: reply ? { from: reply.slice(0, 2) as Square, to: reply.slice(2, 4) as Square } : null,
    squares: [...new Set(main.flatMap((r) => r.squares))],
  };
}

/** Woran man im Text erkennt, dass ein Fachwort vorkommt. */
const TERM_WORDS: Record<Term, RegExp> = {
  gabel: /Gabel|Doppelangriff/, fesselung: /Fesselung|gefesselt/, spiess: /Spieß/, abzug: /Abzugs/, doppelschach: /Doppelschach/,
  ueberlastung: /[Üü]berlast/, grundreihenmatt: /Grundreihe/, entwicklung: /[Ee]ntwick/, zentrum: /Zentrum/,
  rochade: /Rochade|rochier/, freibauer: /Freibauer/, doppelbauer: /Doppelbauer/, isolani: /isoliert/,
  'offene-linie': /\boffene.? [A-H]-Linie/, ungedeckt: /ungedeckt/,
};

/** Nur Fachwörter, die im gezeigten Text wirklich stehen, in der Reihenfolge ihres Auftretens. */
function glossaryFor(shown: string[], level: ExplainLevel): Explanation['glossary'] {
  if (level !== 'einsteiger') return [];
  const text = shown.join(' ');
  return (Object.keys(TERM_WORDS) as Term[])
    .map((term) => ({ term, at: text.search(TERM_WORDS[term]) }))
    .filter(({ at }) => at >= 0)
    .sort((x, y) => x.at - y.at)
    .map(({ term }) => ({ term, ...GLOSSARY[term] }));
}

/** Begründeter bester Zug für die Seite am Zug. */
export function suggestMove(
  before: PositionAnalysis, prev: MoveContext['prev'], history: string[] | null, level: ExplainLevel,
): Suggestion | null {
  const best = bestMove(before, prev, history, level, 2);
  return best && { uci: best.uci, display: best.display, why: best.why };
}
