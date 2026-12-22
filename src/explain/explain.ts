import { Chess } from 'chess.js';
import { toDisplaySan, lineToDisplay, uciToSan } from '../chess/notation';
import type { Square } from '../core/squares';
import { describeEval, formatEval, toWhite } from '../engine/evalText';
import type { Score } from '../engine/uci';
import type { ExplainLevel } from '../settings';
import { classify, INACCURACY_FROM, BLUNDER_FROM, scoreAfter } from './classify';
import { other, sideName } from './german';
import { GLOSSARY } from './glossary';
import { narrateLine } from './narrate';
import { buildContext } from './position';
import { materialReasons } from './rules/material';
import { openingReasons } from './rules/opening';
import { positionalReasons } from './rules/positional';
import { tacticReasons } from './rules/tactics';
import type {
  Category, Explanation, MoveContext, PositionAnalysis, Reason, Side, Special, Suggestion, Verdict,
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
}

const RANK: Record<ExplainLevel, number> = { einsteiger: 0, fortgeschritten: 1, stark: 2 };
const MAX_REASONS: Record<ExplainLevel, number> = { einsteiger: 2, fortgeschritten: 3, stark: 4 };
const MAX_PLIES: Record<ExplainLevel, number> = { einsteiger: 4, fortgeschritten: 6, stark: 8 };
const NARRATE_PLIES: Record<ExplainLevel, number> = { einsteiger: 4, fortgeschritten: 4, stark: 6 };
const SHORT_MAX = 200;
/** Ab diesem Gewicht handelt ein Grund vom Matt selbst. */
const MATE_WEIGHT = 96;
/** Ab hier wird ein Nachteil eines guten Zugs erwähnt. */
const PRICE_FROM = 60;
/** Leichtere Gründe erklären einen Fehler/Patzer nicht allein; dann kommt zuerst die nüchterne Aussage. */
const EXPLAINS_FROM: Partial<Record<Category, number>> = { mistake: 30, blunder: 50 };

const TITLE: Record<Category, string> = {
  best: 'Bester Zug', good: 'Guter Zug', inaccuracy: 'Ungenau', mistake: 'Fehler', blunder: 'Patzer',
};
const SPECIAL_TITLE: Record<Special, string> = {
  checkmate: 'Schachmatt!', forced: 'Erzwungen', 'only-move': 'Einziger Zug',
  'missed-mate': 'Matt verpasst', 'allowed-mate': 'Lässt Matt zu',
};

const isBad = (c: Category): boolean => c === 'inaccuracy' || c === 'mistake' || c === 'blunder';
const inMoves = (n: number): string => (n <= 1 ? 'sofort' : `in ${n} Zügen`);

/** Gründe aller Regeln: passend zur Stufe, ohne Doppelte, wichtigste zuerst. */
function collect(ctx: MoveContext, level: ExplainLevel): Reason[] {
  const seen = new Set<string>();
  return [materialReasons, tacticReasons, openingReasons, positionalReasons]
    .flatMap((rule) => rule(ctx))
    .filter((r) => RANK[r.minLevel ?? 'einsteiger'] <= RANK[level])
    .sort((x, y) => y.weight - x.weight)
    .filter((r) => {
      const keys = [`${r.kind}|${[...r.squares].sort().join()}`, r.text];
      if (keys.some((k) => seen.has(k))) return false;
      keys.forEach((k) => seen.add(k));
      return true;
    });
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

  const good = collect(ctx, level).filter((r) => r.polarity === 'good' && !skip.has(r.text));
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
    const lost = v.winBefore < INACCURACY_FROM ? [`${me} stand schon vorher auf Verlust.`] : [];
    return mateReason ? lost : [`${foe} kann jetzt ${inMoves(-after!)} mattsetzen.`, ...lost];
  }
  if (v.special === 'missed-mate') {
    const still = !isBad(v.category) || v.winAfter >= 85 ? ` ${me} steht aber weiter auf Gewinn.` : '';
    return [`${me} konnte laut KI ${inMoves(before!)} mattsetzen, nach diesem Zug sieht sie kein Matt mehr.${still}`];
  }
  if (v.category === 'good' && before !== null && after !== null) {
    return before > 0
      ? [`Auch das gewinnt: ${me} setzt laut KI in ${after} ${after === 1 ? 'weiteren Zug' : 'weiteren Zügen'} matt. Es ging aber schneller.`]
      : [`${me} war schon vorher nicht mehr zu retten, so geht das Matt aber schneller: ${foe} setzt ${inMoves(-after)} matt.`];
  }
  return [];
}

/** Hängt Sätze in Reihenfolge aneinander; `must` ist immer dabei, der Rest nur, solange Platz ist. */
function compose(sentences: string[], must: string[]): string {
  const chosen = new Set(must);
  const text = (): string => sentences.filter((s) => chosen.has(s)).join(' ');
  for (const s of sentences) {
    if (chosen.has(s)) continue;
    chosen.add(s);
    if (text().length > SHORT_MAX) chosen.delete(s);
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
      glossary: glossaryFor(mate ? [mate] : [], level), threat: null, squares: mate?.squares ?? [],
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
  const all = after ? collect(ctx, level) : [];
  const pros = all.filter((r) => r.polarity === 'good');
  const cons = all.filter((r) => r.polarity === 'bad');
  const max = MAX_REASONS[level];
  const top = before.lines[0].pv[0] === uci;
  const whiteAfter = toWhite(then, mover);
  const lead = after
    ? leads(raw, mover, before.lines[0].score, then, bad && cons.some((r) => r.weight >= MATE_WEIGHT))
    : [drawSentence(fenAfter)];
  if (!after && bad) {
    const first = before.lines[0].score;
    lead.push(raw.special === 'missed-mate'
      ? `${sideName(mover)} konnte vorher laut KI ${inMoves(first.value)} mattsetzen.` : chanceSentence(raw, mover));
  }
  const lostAnyway = raw.category === 'good' && raw.special === null && raw.winBefore < 3;
  const mated = then.kind === 'mate' && then.value <= 0;

  const main = (bad ? cons : pros).slice(0, max);
  const texts = main.map((r) => r.text);
  const sober: string[] = [];
  const extra: string[] = [];
  const shown = [...main];

  if (bad) {
    const tooLight = (main[0]?.weight ?? 0) < (EXPLAINS_FROM[raw.category] ?? 1);
    if (after && !lead.length && tooLight) {
      sober.push(chanceSentence(raw, mover), ...lineSentence(fenAfter, pv, level));
      if (main.length) texts[0] = `Dazu kommt: ${texts[0]}`;
    }
    const plus = pros.find((r) => r.weight >= 30);
    if (plus && main.length < max) {
      extra.push(`Immerhin: ${plus.text} Das wiegt den Nachteil aber nicht auf.`);
      shown.push(plus);
    }
  } else {
    if (after && !main.length) {
      if (!lead.length && !disputed) {
        sober.push(raw.category !== 'best' ? 'Der Zug kostet laut KI kaum etwas.'
          : top ? 'Die KI findet hier keinen besseren Zug.' : 'Die KI findet hier keinen Zug, der merklich besser ist.');
      }
      if (!lead.length || then.kind !== 'mate') sober.push(evalSentence(whiteAfter));
      sober.push(...lineSentence(fenAfter, pv, level));
    }
    const price = mated || lostAnyway ? undefined : cons.find((r) => disputed || (level !== 'einsteiger' && r.weight >= PRICE_FROM));
    if (price) {
      const but = disputed ? '' : raw.category === 'best'
        ? ' Etwas Besseres sieht die KI hier aber nicht.' : ' Die KI hält den Zug trotzdem für gut.';
      extra.push(`Das hat aber seinen Preis. ${price.text}${but}`);
      shown.push(price);
    }
  }

  const better = raw.category === 'best' ? null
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
    [...opening, ...lead, ...sober.slice(0, 2), ...texts.slice(0, 2), ...note, ...hint],
    [key, ...note].filter((s) => s !== undefined),
  );

  let refutation: string[] | null = null;
  if (bad && pv.length) {
    const told = narrateLine(fenAfter, pv, NARRATE_PLIES[level]);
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
    glossary: glossaryFor([...shown, ...(better?.used ?? [])], level),
    threat: reply ? { from: reply.slice(0, 2) as Square, to: reply.slice(2, 4) as Square } : null,
    squares: [...new Set(main.flatMap((r) => r.squares))],
  };
}

function glossaryFor(reasons: Reason[], level: ExplainLevel): Explanation['glossary'] {
  if (level !== 'einsteiger') return [];
  const terms = new Set(reasons.flatMap((r) => (r.term ? [r.term] : [])));
  return [...terms].map((term) => ({ term, ...GLOSSARY[term] }));
}

/** Begründeter bester Zug für die Seite am Zug. */
export function suggestMove(
  before: PositionAnalysis, prev: MoveContext['prev'], history: string[] | null, level: ExplainLevel,
): Suggestion | null {
  const best = bestMove(before, prev, history, level, 2);
  return best && { uci: best.uci, display: best.display, why: best.why };
}
