export type AppViewMode = 'reader' | 'search' | 'egw-book';

export interface NavEgwBookState {
  bookAbbrev: string;
  chapterNumber: number;
  pageRef?: string;
}

export interface NavHistoryEntry {
  viewMode: AppViewMode;
  bookIndex: number;
  chapter: number;
  highlightRange?: { start?: number; end?: number };
  primaryFocus: 'bible' | 'egw';
  activeEgwBook?: NavEgwBookState | null;
  searchQuery?: string;
  submittedQuery?: string;
  searchPage?: number;
  searchRootFilter?: string | null;
  searchScrollTop?: number;
}

export interface NavHistoryState {
  entries: NavHistoryEntry[];
  index: number;
}

export function createInitialNavHistory(
  initial: Partial<NavHistoryEntry> = {}
): NavHistoryState {
  return {
    entries: [
      {
        viewMode: initial.viewMode ?? 'reader',
        bookIndex: initial.bookIndex ?? 0,
        chapter: initial.chapter ?? 1,
        highlightRange: initial.highlightRange,
        primaryFocus: initial.primaryFocus ?? 'bible',
        activeEgwBook: initial.activeEgwBook ?? null,
        searchQuery: initial.searchQuery,
        submittedQuery: initial.submittedQuery,
        searchPage: initial.searchPage,
        searchRootFilter: initial.searchRootFilter,
        searchScrollTop: initial.searchScrollTop,
      },
    ],
    index: 0,
  };
}

function isSameEgwBook(
  a?: NavEgwBookState | null,
  b?: NavEgwBookState | null
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.bookAbbrev === b.bookAbbrev &&
    a.chapterNumber === b.chapterNumber &&
    (a.pageRef ?? '') === (b.pageRef ?? '')
  );
}

function isSameNavLocation(a: NavHistoryEntry, b: NavHistoryEntry): boolean {
  if (a.viewMode !== b.viewMode) return false;
  if (a.viewMode === 'search') {
    return (a.submittedQuery ?? '') === (b.submittedQuery ?? '');
  }
  return (
    a.bookIndex === b.bookIndex &&
    a.chapter === b.chapter &&
    a.primaryFocus === b.primaryFocus &&
    isSameEgwBook(a.activeEgwBook, b.activeEgwBook)
  );
}

/**
 * Records a new navigation location if it differs from the current entry.
 * If leaving a 'search' entry, saves its latest scrollTop (and optional page/filter)
 * onto that entry before pushing the new entry.
 */
export function recordNavHistory(
  state: NavHistoryState,
  nextEntry: NavHistoryEntry,
  departingSearchMeta?: {
    searchScrollTop?: number;
    searchPage?: number;
    searchRootFilter?: string | null;
  }
): NavHistoryState {
  const current = state.entries[state.index];
  if (current && isSameNavLocation(current, nextEntry)) {
    return state;
  }

  const nextEntries = state.entries.slice(0, state.index + 1);
  if (current && current.viewMode === 'search' && departingSearchMeta) {
    nextEntries[state.index] = {
      ...current,
      searchScrollTop:
        departingSearchMeta.searchScrollTop ?? current.searchScrollTop,
      searchPage: departingSearchMeta.searchPage ?? current.searchPage,
      searchRootFilter:
        departingSearchMeta.searchRootFilter !== undefined
          ? departingSearchMeta.searchRootFilter
          : current.searchRootFilter,
    };
  }

  nextEntries.push(nextEntry);
  return {
    entries: nextEntries,
    index: nextEntries.length - 1,
  };
}

/**
 * Updates metadata (page, root filter, scrollTop) on the current history entry
 * in place when the user is currently viewing a 'search' entry.
 */
export function updateCurrentSearchMeta(
  state: NavHistoryState,
  meta: {
    searchPage?: number;
    searchRootFilter?: string | null;
    searchScrollTop?: number;
  }
): NavHistoryState {
  const current = state.entries[state.index];
  if (!current || current.viewMode !== 'search') {
    return state;
  }

  const nextPage = meta.searchPage ?? current.searchPage;
  const nextRootFilter =
    meta.searchRootFilter !== undefined
      ? meta.searchRootFilter
      : current.searchRootFilter;
  const nextScrollTop = meta.searchScrollTop ?? current.searchScrollTop;

  if (
    nextPage === current.searchPage &&
    nextRootFilter === current.searchRootFilter &&
    nextScrollTop === current.searchScrollTop
  ) {
    return state;
  }

  const nextEntries = state.entries.slice();
  nextEntries[state.index] = {
    ...current,
    searchPage: nextPage,
    searchRootFilter: nextRootFilter,
    searchScrollTop: nextScrollTop,
  };

  return {
    entries: nextEntries,
    index: state.index,
  };
}

export function stepNavBack(
  state: NavHistoryState,
  currentSearchScrollTop?: number
): { state: NavHistoryState; entry: NavHistoryEntry | null } {
  if (state.index <= 0) {
    return { state, entry: null };
  }

  const nextEntries = state.entries.slice();
  const current = nextEntries[state.index];
  if (
    current &&
    current.viewMode === 'search' &&
    currentSearchScrollTop !== undefined
  ) {
    nextEntries[state.index] = {
      ...current,
      searchScrollTop: currentSearchScrollTop,
    };
  }

  const targetIdx = state.index - 1;
  return {
    state: {
      entries: nextEntries,
      index: targetIdx,
    },
    entry: nextEntries[targetIdx] ?? null,
  };
}

export function stepNavForward(
  state: NavHistoryState,
  currentSearchScrollTop?: number
): { state: NavHistoryState; entry: NavHistoryEntry | null } {
  if (state.index >= state.entries.length - 1) {
    return { state, entry: null };
  }

  const nextEntries = state.entries.slice();
  const current = nextEntries[state.index];
  if (
    current &&
    current.viewMode === 'search' &&
    currentSearchScrollTop !== undefined
  ) {
    nextEntries[state.index] = {
      ...current,
      searchScrollTop: currentSearchScrollTop,
    };
  }

  const targetIdx = state.index + 1;
  return {
    state: {
      entries: nextEntries,
      index: targetIdx,
    },
    entry: nextEntries[targetIdx] ?? null,
  };
}
