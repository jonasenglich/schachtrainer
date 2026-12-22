import { parseBestMove, parseInfo, type EngineLine } from './uci';

export type { EngineLine, Score } from './uci';

/** Verbindung zu einer UCI-Engine (Web Worker im Browser, Stockfish-Modul in Node). */
export interface EngineTransport {
  post(cmd: string): void;
  onLine(cb: (line: string) => void): void;
  terminate(): void;
  /** Optional: meldet einen fatalen Fehler der Engine (z. B. Worker-`error`). */
  onError?(cb: (err: Error) => void): void;
}

const INIT_TIMEOUT_MS = 15_000;
const MULTI_PV = 3;
const FULL_SKILL = 20;

/** Grenzen und Einstellungen einer einzelnen Suche. Ohne Angabe gilt volle Stärke mit 3 Linien. */
export interface SearchLimits {
  depth?: number;
  /** Höchste Rechenzeit in Millisekunden. */
  movetime?: number;
  /** Anzahl Linien, höchstens 256 (dann werden alle legalen Züge bewertet). */
  multiPv?: number;
  /** Stockfish „Skill Level“ 0…20. */
  skillLevel?: number;
  /** Stockfish „UCI_Elo“ 1320…3190 (schaltet UCI_LimitStrength ein). */
  elo?: number;
}

export interface SearchResult {
  /** `bestmove` der Engine; bei begrenzter Stärke oft nicht der Zug der ersten Linie. null: kein Zug möglich. */
  best: string | null;
  lines: EngineLine[];
  /** Durch `stop()` vorzeitig beendet. */
  stopped: boolean;
}

interface Search {
  fen: string;
  limits: SearchLimits;
  onUpdate: (lines: EngineLine[]) => void;
  /** Neueste Fassung jeder `multipv`-Linie. */
  lines: Map<number, EngineLine>;
  /** Abgeschlossen (Ergebnis geliefert, abgelöst oder Fehler): keine Meldungen mehr. */
  done: boolean;
  resolve: (result: SearchResult | null) => void;
  reject: (err: Error) => void;
}

interface InitState {
  waitingFor: 'uciok' | 'readyok';
  resolve: () => void;
  reject: (err: Error) => void;
}

/** UCI-Optionen einer Suche; `null` = Wert ist egal, bleibt wie er ist. */
function optionsFor(l: SearchLimits): Array<[name: string, value: string | null]> {
  return [
    ['MultiPV', String(l.multiPv ?? MULTI_PV)],
    ['Skill Level', String(l.skillLevel ?? FULL_SKILL)],
    ['UCI_LimitStrength', String(l.elo !== undefined)],
    ['UCI_Elo', l.elo === undefined ? null : String(l.elo)],
  ];
}

function sorted(lines: Map<number, EngineLine>): EngineLine[] {
  return [...lines.values()].sort((a, b) => a.multipv - b.multipv);
}

/**
 * Steuert eine UCI-Engine. Es läuft höchstens eine Suche gleichzeitig.
 *
 * Stockfish schickt nach jedem `go` genau ein `bestmove` – auch nach `stop`. Darum merkt sich
 * der Client die laufende Suche (`running`, `go` gesendet) und höchstens eine wartende
 * (`next`). Ein `bestmove` gehört immer zu `running`; erst danach startet `next`. So können
 * nachlaufende `info`-/`bestmove`-Zeilen einer abgelösten Suche nie in eine neue gelangen.
 */
export class EngineClient {
  private running: Search | null = null;
  private stopSent = false;
  private next: Search | null = null;
  private initPromise: Promise<void> | null = null;
  private initState: InitState | null = null;
  private stopWaiters: Array<() => void> = [];
  private disposed = false;
  private error: Error | null = null;
  /** Befehle, die nach dem aktuellen Aufrufstapel gesendet werden (siehe `send`). */
  private outbox: string[] = [];
  private inHandler = false;
  /** Zuletzt gesetzte UCI-Optionen (anfangs: Stand nach `init()`). */
  private readonly applied = new Map(optionsFor({}));

  constructor(private readonly t: EngineTransport) {
    t.onLine(text => {
      this.inHandler = true;
      try {
        for (const line of text.split(/\r?\n/)) if (line) this.handleLine(line);
      } finally {
        this.inHandler = false;
      }
    });
    t.onError?.(err => this.fail(err));
  }

  /** `uci` → `uciok`, MultiPV 3, `isready` → `readyok`. Nach 15 s ohne Antwort: Fehler. */
  init(): Promise<void> {
    if (this.error) return Promise.reject(this.error);
    if (this.disposed) return Promise.reject(new Error('Engine beendet'));
    if (!this.initPromise) {
      this.initPromise = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.initState = null;
          reject(new Error('Engine antwortet nicht'));
        }, INIT_TIMEOUT_MS);
        this.initState = {
          waitingFor: 'uciok',
          resolve: () => { clearTimeout(timer); resolve(); },
          reject: err => { clearTimeout(timer); reject(err); },
        };
        this.send('uci');
      });
    }
    return this.initPromise;
  }

  /**
   * Analysiert `fen` bis `depth` (nach `init()` aufrufen). `onUpdate` bekommt die Linien nach
   * `multipv` sortiert. Löst mit den letzten Linien auf (`bestmove (none)` → `[]`), oder mit
   * `null`, wenn eine neuere Analyse sie ablöst oder der Client beendet wird.
   */
  analyze(fen: string, depth: number, onUpdate: (lines: EngineLine[]) => void): Promise<EngineLine[] | null> {
    return this.search(fen, { depth }, onUpdate).then(r => r && r.lines);
  }

  /** `dispose()` wurde aufgerufen (kein Fehler, nur Ende). */
  get isDisposed(): boolean {
    return this.disposed;
  }

  /**
   * Wie `analyze`, aber mit eigenen Grenzen und Spielstärke nur für diese Suche; die nächste Suche
   * läuft wieder mit ihren eigenen Werten. `null`, wenn abgelöst oder beendet.
   */
  search(
    fen: string, limits: SearchLimits, onUpdate: (lines: EngineLine[]) => void = () => {},
  ): Promise<SearchResult | null> {
    if (this.error) return Promise.reject(this.error);
    if (this.disposed) return Promise.resolve(null);

    if (limits.depth === undefined && limits.movetime === undefined) {
      return Promise.reject(new Error('Suche ohne Grenze'));
    }

    return new Promise<SearchResult | null>((resolve, reject) => {
      const s: Search = { fen, limits, onUpdate, lines: new Map(), done: false, resolve, reject };
      // Wer noch wartet, kommt nie mehr dran.
      if (this.next) this.finish(this.next, null);
      if (this.running) {
        // Die laufende Suche ist abgelöst: sofort `null`, ihre restlichen Zeilen werden verworfen.
        this.finish(this.running, null);
        this.sendStop();
        this.next = s;
      } else {
        this.start(s);
      }
    });
  }

  /** Bricht die laufende Suche ab (sie löst mit ihren bisherigen Linien auf) und verwirft eine wartende. */
  stop(): Promise<void> {
    if (this.next) { this.finish(this.next, null); this.next = null; }
    if (!this.running || this.disposed || this.error) return Promise.resolve();
    this.sendStop();
    return new Promise<void>(resolve => this.stopWaiters.push(resolve));
  }

  /** Beendet die Engine. Mehrfacher Aufruf ist harmlos; offene Analysen lösen mit `null` auf. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.outbox = [];
    this.settleAll(null, new Error('Engine beendet'));
    if (!this.error) {
      try { this.t.post('quit'); } catch { /* Engine schon weg */ }
      try { this.t.terminate(); } catch { /* Engine schon weg */ }
    }
  }

  private fail(err: Error): void {
    if (this.disposed || this.error) return;
    this.error = err;
    this.outbox = [];
    this.settleAll(err, err);
    try { this.t.terminate(); } catch { /* Engine schon weg */ }
  }

  /** Schließt alles Offene ab: Analysen mit `searchResult` (`Error` → ablehnen), init mit `initError`. */
  private settleAll(searchResult: Error | null, initError: Error): void {
    for (const s of [this.running, this.next]) {
      if (!s) continue;
      if (searchResult) { if (!s.done) { s.done = true; s.reject(searchResult); } }
      else this.finish(s, null);
    }
    this.running = null;
    this.next = null;
    this.initState?.reject(initError);
    this.initState = null;
    this.flushStopWaiters();
  }

  private start(s: Search): void {
    this.running = s;
    this.stopSent = false;
    // Hier läuft sicher keine Suche: der einzige Ort, an dem Optionen gesetzt werden dürfen.
    for (const [name, value] of optionsFor(s.limits)) {
      if (value === null || this.applied.get(name) === value) continue;
      this.applied.set(name, value);
      this.send(`setoption name ${name} value ${value}`);
    }
    const { depth, movetime } = s.limits;
    this.send(`position fen ${s.fen}`);
    this.send('go' + (depth === undefined ? '' : ` depth ${depth}`) + (movetime === undefined ? '' : ` movetime ${movetime}`));
  }

  /**
   * Sendet einen Befehl. Aus einem `onLine`-Rückruf heraus wird nie direkt gesendet: Eine
   * Engine, die synchron antwortet (Stockfish in Node), würde sonst mitten in ihrer eigenen
   * Ausgabe wieder aufgerufen und Zeilen zusammenkleben. Solche Befehle – und alle danach,
   * damit die Reihenfolge stimmt – gehen gesammelt in einer Microtask raus.
   */
  private send(cmd: string): void {
    if (!this.inHandler && this.outbox.length === 0) {
      this.t.post(cmd);
      return;
    }
    this.outbox.push(cmd);
    if (this.outbox.length === 1) queueMicrotask(() => this.flushOutbox());
  }

  private flushOutbox(): void {
    while (this.outbox.length > 0 && !this.disposed && !this.error) {
      this.t.post(this.outbox.shift()!);
    }
  }

  private sendStop(): void {
    if (this.stopSent) return;
    this.stopSent = true;
    this.send('stop');
  }

  private finish(s: Search, result: SearchResult | null): void {
    if (s.done) return;
    s.done = true;
    s.resolve(result);
  }

  private flushStopWaiters(): void {
    const waiters = this.stopWaiters;
    this.stopWaiters = [];
    for (const w of waiters) w();
  }

  private handleLine(line: string): void {
    if (this.disposed || this.error) return;

    if (this.initState) {
      if (this.initState.waitingFor === 'uciok' && line === 'uciok') {
        this.initState.waitingFor = 'readyok';
        this.send(`setoption name MultiPV value ${MULTI_PV}`);
        this.send('isready');
        return;
      }
      if (this.initState.waitingFor === 'readyok' && line === 'readyok') {
        const st = this.initState;
        this.initState = null;
        st.resolve();
        return;
      }
    }

    const best = parseBestMove(line);
    if (best) {
      const s = this.running;
      if (!s) return; // Kein `go` offen: verirrte Zeile.
      const stopped = this.stopSent;
      this.running = null;
      this.stopSent = false;
      this.finish(s, { best: best.best, lines: best.best === null ? [] : sorted(s.lines), stopped });
      this.flushStopWaiters();
      const n = this.next;
      this.next = null;
      if (n) this.start(n);
      return;
    }

    const info = parseInfo(line);
    const s = this.running;
    if (info && s && !s.done) {
      s.lines.set(info.multipv, info);
      s.onUpdate(sorted(s.lines));
    }
  }
}
