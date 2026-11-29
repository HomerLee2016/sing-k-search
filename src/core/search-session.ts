// Talking to the search (a worker, or the page as a fallback) while someone types.
// One question at a time: keys typed meanwhile only replace the next question, so the newest text is always
// asked next and older ones are never asked. The last answer stays until a new one arrives, so the list never
// flashes empty. A spinner shows only if an answer takes longer than `busyAfterMs`.
// No DOM here: the UI gives the search, a timer and two callbacks.

export interface SessionAnswer {
  /** Places in `items` of the best matches, best first. */
  positions: number[];
  /** How many match in all. */
  total: number;
}

export interface Shown<T> {
  query: string;
  items: T[];
  total: number;
}

type TimerId = ReturnType<typeof setTimeout>;

export interface Timer {
  set(run: () => void, ms: number): TimerId;
  clear(id: TimerId | undefined): void;
}

export interface SessionDeps<T> {
  items: readonly T[];
  search(query: string, limit: number): Promise<SessionAnswer>;
  /** Show or hide the spinner. */
  busy(on: boolean): void;
  /** A new answer arrived, or the query was cleared: redraw. */
  changed(): void;
  busyAfterMs: number;
  timer?: Timer;
}

export interface SearchSession<T> {
  /** Ask for the best `limit` matches of `query`. An empty query asks nothing and redraws. */
  request(query: string, limit: number): void;
  /** True when nothing is being asked and nothing waits to be asked. */
  idle(): boolean;
  /** The last answer, if any. */
  shown(): Shown<T> | undefined;
  /** True when the answer on hand can draw `limit` matches of `query` (or there is no answer yet). */
  ready(query: string, limit: number): boolean;
}

const realTimer: Timer = {
  set: (run, ms) => setTimeout(run, ms),
  clear: (id) => clearTimeout(id),
};

export function createSearchSession<T>(deps: SessionDeps<T>): SearchSession<T> {
  const timer = deps.timer ?? realTimer;
  let shown: Shown<T> | undefined;
  let inFlight = false;
  let wanted: { query: string; limit: number } | undefined;
  let busyTimer: TimerId | undefined;

  function stopBusy(): void {
    timer.clear(busyTimer);
    deps.busy(false);
  }

  function ask(): void {
    if (inFlight || !wanted) return;
    const { query, limit } = wanted;
    wanted = undefined;
    inFlight = true;
    void deps.search(query, limit).then((answer) => {
      inFlight = false;
      shown = { query, items: answer.positions.map((at) => deps.items[at]), total: answer.total };
      if (wanted) ask();
      else stopBusy();
      deps.changed();
    });
  }

  return {
    request(query, limit) {
      if (query.trim() === '') {
        wanted = undefined;
        stopBusy();
        deps.changed();
        return;
      }
      wanted = { query, limit };
      timer.clear(busyTimer);
      busyTimer = timer.set(() => deps.busy(true), deps.busyAfterMs);
      ask();
    },
    idle: () => !inFlight && !wanted,
    shown: () => shown,
    ready: (query, limit) => !shown || (shown.query === query && shown.items.length >= Math.min(limit, shown.total)),
  };
}
