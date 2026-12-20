import { describe, it, expect } from 'vitest';
import {
  createTabHistory,
  pushTabHistory,
  updateCurrentTabHistory,
  stepTabHistory,
} from '../src/utils/tabHistory';

describe('tabHistory independent per-tab navigation', () => {
  it('pushes unique entries, steps back/forward, and truncates forward stack on new navigation', () => {
    let state = createTabHistory<{ bookIndex: number; chapter: number }>([
      { bookIndex: 0, chapter: 1 },
    ]);
    const isSame = (
      a: { bookIndex: number; chapter: number },
      b: { bookIndex: number; chapter: number }
    ) => a.bookIndex === b.bookIndex && a.chapter === b.chapter;

    // Duplicate consecutive entry is ignored
    state = pushTabHistory(state, { bookIndex: 0, chapter: 1 }, isSame);
    expect(state.entries).toHaveLength(1);

    // Navigate to John 3 then Matthew 24
    state = pushTabHistory(state, { bookIndex: 42, chapter: 3 }, isSame);
    state = pushTabHistory(state, { bookIndex: 39, chapter: 24 }, isSame);
    expect(state.index).toBe(2);

    const back1 = stepTabHistory(state, -1);
    expect(back1.entry).toEqual({ bookIndex: 42, chapter: 3 });

    const back2 = stepTabHistory(back1.state, -1);
    expect(back2.entry).toEqual({ bookIndex: 0, chapter: 1 });
    expect(stepTabHistory(back2.state, -1).entry).toBeNull();

    const fwd1 = stepTabHistory(back2.state, 1);
    expect(fwd1.entry).toEqual({ bookIndex: 42, chapter: 3 });

    // Branching from John 3 to Romans 8 drops Matthew 24
    const branched = pushTabHistory(fwd1.state, { bookIndex: 44, chapter: 8 }, isSame);
    expect(branched.entries).toHaveLength(3);
    expect(branched.entries[2]).toEqual({ bookIndex: 44, chapter: 8 });
    expect(stepTabHistory(branched, 1).entry).toBeNull();
  });

  it('updates current entry metadata in place (e.g. search page / filter)', () => {
    let state = createTabHistory([{ query: 'grace', page: 1, rootFilter: null as string | null }]);
    state = updateCurrentTabHistory(state, (cur) => ({
      ...cur,
      page: 3,
      rootFilter: 'G5485',
    }));
    expect(state.entries[0]).toEqual({ query: 'grace', page: 3, rootFilter: 'G5485' });
  });
});
