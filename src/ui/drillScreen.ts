import { createBoard, type Board, type Orientation } from '../board/board';
import { squareLabel, type Square } from '../core/squares';
import { loadSettings } from '../settings';
import {
  answer, bestKey, finish, loadBest, loadDrillStats, next, saveBestIfHigher, saveDrillStats, startDrill,
  TIMED_SECONDS, type DrillMode, type DrillState,
} from '../drills/coordDrill';
import { h, toggle, topbar } from './dom';
import type { Go, Screen } from './router';

const FILE_KEYS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const RANK_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8'];

export function drillScreen(go: Go, params: { mode: DrillMode }): Screen {
  const mode = params.mode;
  let el: HTMLElement | null = null;
  let board: Board | null = null;
  let timers: ReturnType<typeof setTimeout>[] = [];
  let ticker: ReturnType<typeof setInterval> | null = null;

  const clearTimers = (): void => {
    timers.forEach(clearTimeout);
    timers = [];
    if (ticker !== null) clearInterval(ticker);
    ticker = null;
  };

  function later(ms: number, fn: () => void): void {
    timers.push(setTimeout(fn, ms));
  }

  function showSetup(root: HTMLElement): void {
    clearTimers();
    board?.destroy();
    board = null;
    const s = loadSettings();
    // Beschriftungen verraten die Antwort: beim Finden immer aus, beim Benennen nur auf Wunsch an.
    let labels = false;
    let orientation: Orientation = s.orientation;
    const startBtn = (action: string, text: string, timed: boolean) => {
      const b = h('button', { class: 'tile', type: 'button', 'data-action': action }, h('strong', {}, text));
      b.addEventListener('click', () => play(root, { mode, timed, orientation, showLabels: labels }));
      return b;
    };
    const orient = h('button', { class: 'toggle', type: 'button', 'data-action': 'toggle-orientation' });
    const renderOrient = () => { orient.textContent = orientation === 'white' ? 'Weiß unten' : 'Schwarz unten'; };
    renderOrient();
    orient.addEventListener('click', () => { orientation = orientation === 'white' ? 'black' : 'white'; renderOrient(); });
    setScreen(root, 'setup',
      h('p', { class: 'intro' }, mode === 'find' ? 'Du siehst einen Feldnamen und tippst das Feld.' : 'Ein Feld leuchtet, du gibst seinen Namen ein.'),
      mode === 'name' ? toggle('Beschriftung', 'toggle-labels', labels, (v) => { labels = v; }) : '',
      orient,
      h('div', { class: 'tiles' }, startBtn('start-untimed', 'Üben (ohne Zeit)', false), startBtn('start-timed', `${TIMED_SECONDS} Sekunden`, true)),
    );
  }

  /** Ersetzt den Inhalt des Bildschirms; behält Wurzel-Element, damit data-target erhalten bleibt. */
  function setScreen(root: HTMLElement, phase: string, ...content: (Node | string)[]): void {
    if (!el) {
      el = h('div', { class: 'screen drill', 'data-mode': mode });
      root.append(el);
    }
    el.dataset.phase = phase;
    delete el.dataset.target;
    el.replaceChildren(topbar(go, mode === 'find' ? 'Feld finden' : 'Feld benennen'), ...content);
  }

  function play(root: HTMLElement, cfg: DrillState['cfg']): void {
    const state = startDrill(cfg, loadDrillStats(mode));
    const missesBefore = Object.fromEntries(Object.entries(state.stats).map(([sq, st]) => [sq, st?.misses ?? 0]));
    let remaining = TIMED_SECONDS;
    let file: string | null = null;
    let rank: string | null = null;

    const target = h('span', { class: 'target', 'data-testid': 'target' });
    const score = h('span', { class: 'score', 'data-testid': 'score' });
    const clock = h('span', { class: 'clock', 'data-testid': 'time' });
    const feedback = h('div', { class: 'feedback', 'data-testid': 'feedback' });
    const cont = h('button', { class: 'btn', type: 'button', 'data-action': 'continue' }, 'Weiter');
    const input = h('span', { class: 'input', 'data-testid': 'input' });
    const holder = h('div', { class: 'board-holder' });
    const head = h('div', { class: 'task' },
      mode === 'find' ? h('span', { class: 'task-label' }, 'Tippe auf ', target) : target, score, cfg.timed ? clock : '');
    setScreen(root, 'play', head, holder, feedback);
    cont.hidden = true;

    board = createBoard(holder, {
      orientation: cfg.orientation, showLabels: cfg.showLabels,
      onSquareTap: mode === 'find' ? (sq) => submit(sq) : undefined,
    });

    const renderInput = () => { input.textContent = `${file ?? '_'}${rank ?? '_'}`; };
    if (mode === 'name') {
      const key = (k: string, isFile: boolean) => {
        const b = h('button', { class: 'key', type: 'button', 'data-key': k }, k);
        b.addEventListener('click', () => {
          if (state.locked || state.finished) return;
          if (isFile) file = k; else rank = k;
          renderInput();
          if (file && rank) submit(`${file}${rank}`.toLowerCase() as Square);
        });
        return b;
      };
      const clear = h('button', { class: 'btn', type: 'button', 'data-action': 'clear' }, 'Löschen');
      clear.addEventListener('click', () => { file = rank = null; renderInput(); });
      renderInput();
      el!.append(h('div', { class: 'keypad' },
        h('div', { class: 'keyrow' }, input, clear),
        h('div', { class: 'keyrow' }, ...FILE_KEYS.map((k) => key(k, true))),
        h('div', { class: 'keyrow' }, ...RANK_KEYS.map((k) => key(k, false)))));
    }
    const end = h('button', { class: 'btn', type: 'button', 'data-action': 'end' }, 'Beenden');
    end.addEventListener('click', () => showResult(root, state, missesBefore));
    el!.append(h('div', { class: 'controls' }, cont, end));

    const refresh = () => {
      score.textContent = `Punkte: ${state.score}`;
      clock.textContent = `${remaining} s`;
    };
    const show = () => {
      board!.clearHighlights();
      feedback.textContent = '';
      cont.hidden = true;
      file = rank = null;
      el!.dataset.target = state.target;
      if (mode === 'find') target.textContent = squareLabel(state.target);
      else { target.textContent = 'Welches Feld?'; board!.highlight(state.target, 'target'); renderInput(); }
      refresh();
    };
    const advance = () => { next(state); show(); };

    function submit(given: Square): void {
      const r = answer(state, given);
      if (r.ignored) return;
      saveDrillStats(mode, state.stats);
      if (mode === 'name') board!.clearHighlights();
      board!.highlight(r.expected, 'correct');
      if (r.correct) {
        feedback.textContent = 'Richtig!';
        refresh();
        later(400, advance);
      } else {
        if (mode === 'find') board!.highlight(given, 'wrong');
        feedback.textContent = `Falsch – das Feld heißt ${squareLabel(r.expected)}`;
        refresh();
        if (cfg.timed) later(900, advance);
        else { cont.hidden = false; }
      }
    }
    cont.addEventListener('click', advance);

    if (cfg.timed) {
      ticker = setInterval(() => {
        remaining--;
        refresh();
        if (remaining <= 0) showResult(root, state, missesBefore);
      }, 1000);
    }
    show();
  }

  function showResult(root: HTMLElement, state: DrillState, before: Record<string, number>): void {
    clearTimers();
    finish(state);
    saveDrillStats(mode, state.stats);
    board?.destroy();
    board = null;
    const key = bestKey(state.cfg);
    const record = state.cfg.timed ? saveBestIfHigher(key, state.score) : false;
    const weak = Object.entries(state.stats)
      .map(([sq, st]) => [sq, (st?.misses ?? 0) - (before[sq] ?? 0)] as const)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([sq]) => squareLabel(sq as Square));
    const again = h('button', { class: 'btn', type: 'button', 'data-action': 'again' }, 'Nochmal');
    again.addEventListener('click', () => showSetup(root));
    const menu = h('button', { class: 'btn', type: 'button', 'data-action': 'menu-result' }, 'Menü');
    menu.addEventListener('click', () => go('home'));
    setScreen(root, 'result', h('div', { class: 'result', 'data-testid': 'result' },
      state.cfg.timed
        ? h('h2', {}, `Ergebnis: ${state.score} von ${state.attempts}`)
        : h('h2', {}, `${state.score} von ${state.attempts} richtig`),
      state.cfg.timed ? h('p', {}, `Bestwert: ${loadBest(key)}`) : '',
      record ? h('p', { class: 'record' }, 'Neuer Rekord!') : '',
      weak.length ? h('p', {}, `Übe noch: ${weak.join(', ')}`) : '',
      h('div', { class: 'controls' }, again, menu)));
  }

  return {
    mount(root) { showSetup(root); },
    unmount() { clearTimers(); board?.destroy(); el?.remove(); el = null; },
  };
}
