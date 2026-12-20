export interface TabHistoryState<T> {
  entries: T[];
  index: number;
}

export function createTabHistory<T>(initialEntries: T[] = []): TabHistoryState<T> {
  return {
    entries: initialEntries,
    index: initialEntries.length - 1,
  };
}

export function pushTabHistory<T>(
  state: TabHistoryState<T>,
  item: T,
  isEqual: (a: T, b: T) => boolean
): TabHistoryState<T> {
  const base = state.index >= 0 ? state.entries.slice(0, state.index + 1) : [];
  const last = base[base.length - 1];
  if (last !== undefined && isEqual(last, item)) {
    return state;
  }
  const nextEntries = [...base, item];
  return {
    entries: nextEntries,
    index: nextEntries.length - 1,
  };
}

export function updateCurrentTabHistory<T>(
  state: TabHistoryState<T>,
  updater: (current: T) => T
): TabHistoryState<T> {
  if (state.index < 0 || state.index >= state.entries.length) {
    return state;
  }
  const nextEntries = state.entries.slice();
  nextEntries[state.index] = updater(nextEntries[state.index]);
  return {
    entries: nextEntries,
    index: state.index,
  };
}

export function stepTabHistory<T>(
  state: TabHistoryState<T>,
  delta: -1 | 1
): { state: TabHistoryState<T>; entry: T | null } {
  const nextIdx = state.index + delta;
  if (nextIdx < 0 || nextIdx >= state.entries.length) {
    return { state, entry: null };
  }
  return {
    state: {
      entries: state.entries,
      index: nextIdx,
    },
    entry: state.entries[nextIdx] ?? null,
  };
}
