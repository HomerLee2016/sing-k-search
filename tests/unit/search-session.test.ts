import { describe, expect, it, vi } from 'vitest';
import { createSearchSession, type SessionAnswer, type Timer } from '../../src/core/search-session';

/** A search whose answers arrive only when the test says so, and a timer that runs only when told. */
function setup() {
  const asked: { query: string; limit: number; answer(value: SessionAnswer): void }[] = [];
  type Id = ReturnType<typeof setTimeout>;
  const timers = new Map<Id, () => void>();
  let nextTimer = 0;
  const timer: Timer = {
    set: (run) => {
      nextTimer += 1;
      const id = nextTimer as unknown as Id;
      timers.set(id, run);
      return id;
    },
    clear: (id) => void (id !== undefined && timers.delete(id)),
  };
  const busy = vi.fn();
  const changed = vi.fn();
  const session = createSearchSession({
    items: ['a', 'b', 'c', 'd'],
    search: (query, limit) => new Promise<SessionAnswer>((resolve) => asked.push({ query, limit, answer: resolve })),
    busy,
    changed,
    busyAfterMs: 300,
    timer,
  });
  const runTimers = () => [...timers.values()].forEach((run) => run());
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  return { session, asked, busy, changed, runTimers, timers, flush };
}

describe('createSearchSession', () => {
  it('asks once, maps places to items and redraws', async () => {
    const { session, asked, changed, flush } = setup();
    expect(session.shown()).toBeUndefined();
    expect(session.ready('x', 10)).toBe(true); // nothing on hand yet: draw what there is
    session.request('x', 10);
    expect(session.idle()).toBe(false);
    expect(asked).toHaveLength(1);
    asked[0].answer({ positions: [2, 0], total: 2 });
    await flush();
    expect(session.shown()).toEqual({ query: 'x', items: ['c', 'a'], total: 2 });
    expect(session.idle()).toBe(true);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('asks only the newest text while an answer is on its way', async () => {
    const { session, asked, flush } = setup();
    session.request('a', 10);
    session.request('ab', 10);
    session.request('abc', 10);
    expect(asked.map((ask) => ask.query)).toEqual(['a']);
    asked[0].answer({ positions: [0], total: 1 });
    await flush();
    expect(asked.map((ask) => ask.query)).toEqual(['a', 'abc']);
    expect(session.shown()?.query).toBe('a'); // the old answer stays until the new one arrives
    asked[1].answer({ positions: [1], total: 1 });
    await flush();
    expect(session.shown()?.query).toBe('abc');
  });

  it('shows the spinner only after the delay, and hides it when the last answer arrives', async () => {
    const { session, asked, busy, runTimers, flush } = setup();
    session.request('a', 10);
    expect(busy).not.toHaveBeenCalledWith(true);
    runTimers();
    expect(busy).toHaveBeenLastCalledWith(true);
    session.request('ab', 10);
    asked[0].answer({ positions: [], total: 0 });
    await flush();
    expect(busy).toHaveBeenLastCalledWith(true); // 'ab' is still being asked
    asked[1].answer({ positions: [], total: 0 });
    await flush();
    expect(busy).toHaveBeenLastCalledWith(false);
  });

  it('an empty query drops the waiting question, hides the spinner and redraws', async () => {
    const { session, asked, busy, changed, timers, flush } = setup();
    session.request('a', 10);
    session.request('ab', 10);
    session.request('  ', 10);
    expect(busy).toHaveBeenLastCalledWith(false);
    expect(timers.size).toBe(0);
    expect(changed).toHaveBeenCalledTimes(1);
    asked[0].answer({ positions: [0], total: 1 });
    await flush();
    expect(asked).toHaveLength(1); // 'ab' was never asked
    expect(session.idle()).toBe(true);
  });

  it('is ready only for the same query with enough matches on hand', async () => {
    const { session, asked, flush } = setup();
    session.request('a', 2);
    asked[0].answer({ positions: [0, 1], total: 3 });
    await flush();
    expect(session.ready('a', 2)).toBe(true);
    expect(session.ready('a', 3)).toBe(false); // the next page needs a third match
    expect(session.ready('a', Infinity)).toBe(false);
    expect(session.ready('b', 2)).toBe(false);
    session.request('a', Infinity);
    asked[1].answer({ positions: [0, 1, 2], total: 3 });
    await flush();
    expect(session.ready('a', Infinity)).toBe(true); // all matches are on hand
  });

  it('uses the real timer when none is given', () => {
    vi.useFakeTimers();
    const busy = vi.fn();
    const session = createSearchSession({ items: [], search: () => new Promise(() => undefined), busy, changed: () => undefined, busyAfterMs: 300 });
    session.request('a', 1);
    vi.advanceTimersByTime(299);
    expect(busy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(busy).toHaveBeenCalledWith(true);
    vi.useRealTimers();
  });
});
