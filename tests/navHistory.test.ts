import { describe, it, expect } from 'vitest';
import {
  createInitialNavHistory,
  recordNavHistory,
  updateCurrentSearchMeta,
  stepNavBack,
  stepNavForward,
} from '../src/utils/navHistory';

describe('navHistory with search state & scroll preservation', () => {
  it('records reader -> search -> verse and restores search page, root filter, and scroll position on back/forward', () => {
    let state = createInitialNavHistory({
      viewMode: 'reader',
      bookIndex: 0,
      chapter: 1,
      primaryFocus: 'bible',
    });

    // User submits search "love"
    state = recordNavHistory(state, {
      viewMode: 'search',
      bookIndex: 0,
      chapter: 1,
      primaryFocus: 'bible',
      searchQuery: 'love',
      submittedQuery: 'love',
      searchPage: 1,
      searchRootFilter: null,
      searchScrollTop: 0,
    });
    expect(state.index).toBe(1);

    // User navigates to page 3 and filters by Strong's root G26
    state = updateCurrentSearchMeta(state, {
      searchPage: 3,
      searchRootFilter: 'G26',
    });
    expect(state.entries[1].searchPage).toBe(3);
    expect(state.entries[1].searchRootFilter).toBe('G26');

    // User scrolled to 1450px and clicks a verse (1 John 4:8)
    state = recordNavHistory(
      state,
      {
        viewMode: 'reader',
        bookIndex: 61,
        chapter: 4,
        highlightRange: { start: 8, end: 8 },
        primaryFocus: 'bible',
      },
      { searchScrollTop: 1450 }
    );
    expect(state.index).toBe(2);
    expect(state.entries[1].searchScrollTop).toBe(1450);

    // Click Back -> returns to search "love" on page 3, root G26, scrollTop 1450
    const backToSearch = stepNavBack(state);
    expect(backToSearch.entry?.viewMode).toBe('search');
    expect(backToSearch.entry?.submittedQuery).toBe('love');
    expect(backToSearch.entry?.searchPage).toBe(3);
    expect(backToSearch.entry?.searchRootFilter).toBe('G26');
    expect(backToSearch.entry?.searchScrollTop).toBe(1450);

    // Click Back again (say after scrolling to 900px) -> returns to Genesis 1
    const backToGenesis = stepNavBack(backToSearch.state, 900);
    expect(backToGenesis.entry?.viewMode).toBe('reader');
    expect(backToGenesis.entry?.bookIndex).toBe(0);
    expect(backToGenesis.entry?.chapter).toBe(1);

    // Click Forward -> returns to search "love" with updated scrollTop 900
    const forwardToSearch = stepNavForward(backToGenesis.state);
    expect(forwardToSearch.entry?.viewMode).toBe('search');
    expect(forwardToSearch.entry?.searchPage).toBe(3);
    expect(forwardToSearch.entry?.searchRootFilter).toBe('G26');
    expect(forwardToSearch.entry?.searchScrollTop).toBe(900);

    // Click Forward again -> returns to 1 John 4:8
    const forwardToVerse = stepNavForward(forwardToSearch.state, 900);
    expect(forwardToVerse.entry?.viewMode).toBe('reader');
    expect(forwardToVerse.entry?.bookIndex).toBe(61);
    expect(forwardToVerse.entry?.chapter).toBe(4);
    expect(forwardToVerse.entry?.highlightRange).toEqual({ start: 8, end: 8 });
  });

  it('preserves first search state when submitting a second search and navigating back', () => {
    let state = createInitialNavHistory();

    state = recordNavHistory(state, {
      viewMode: 'search',
      bookIndex: 0,
      chapter: 1,
      primaryFocus: 'bible',
      searchQuery: 'love',
      submittedQuery: 'love',
      searchPage: 1,
      searchRootFilter: null,
      searchScrollTop: 0,
    });

    state = updateCurrentSearchMeta(state, {
      searchPage: 2,
      searchRootFilter: 'H157',
    });

    // Submit second search "grace" while scrolled to 800px on "love"
    state = recordNavHistory(
      state,
      {
        viewMode: 'search',
        bookIndex: 0,
        chapter: 1,
        primaryFocus: 'bible',
        searchQuery: 'grace',
        submittedQuery: 'grace',
        searchPage: 1,
        searchRootFilter: null,
        searchScrollTop: 0,
      },
      { searchScrollTop: 800 }
    );

    expect(state.index).toBe(2);
    const back = stepNavBack(state, 200);
    expect(back.entry?.submittedQuery).toBe('love');
    expect(back.entry?.searchPage).toBe(2);
    expect(back.entry?.searchRootFilter).toBe('H157');
    expect(back.entry?.searchScrollTop).toBe(800);

    const forward = stepNavForward(back.state, 800);
    expect(forward.entry?.submittedQuery).toBe('grace');
    expect(forward.entry?.searchPage).toBe(1);
    expect(forward.entry?.searchScrollTop).toBe(200);
  });

  it('deduplicates identical consecutive locations and truncates forward stack on new navigation', () => {
    let state = createInitialNavHistory();

    // Same location should be a no-op
    const same = recordNavHistory(state, {
      viewMode: 'reader',
      bookIndex: 0,
      chapter: 1,
      primaryFocus: 'bible',
    });
    expect(same).toBe(state);

    // Search -> Verse -> Back -> New Chapter truncates forward Verse
    state = recordNavHistory(state, {
      viewMode: 'search',
      bookIndex: 0,
      chapter: 1,
      primaryFocus: 'bible',
      submittedQuery: 'faith',
      searchPage: 1,
      searchRootFilter: null,
      searchScrollTop: 0,
    });
    state = recordNavHistory(state, {
      viewMode: 'reader',
      bookIndex: 57,
      chapter: 11,
      primaryFocus: 'bible',
    });

    const back = stepNavBack(state);
    const branched = recordNavHistory(back.state, {
      viewMode: 'reader',
      bookIndex: 42,
      chapter: 3,
      primaryFocus: 'bible',
    });

    expect(branched.entries).toHaveLength(3);
    expect(branched.index).toBe(2);
    expect(branched.entries[2].bookIndex).toBe(42);
    expect(stepNavForward(branched).entry).toBeNull();
  });

  it('tracks activeEgwBook changes across back/forward navigation', () => {
    let state = createInitialNavHistory();

    // Open DA Ch. 1
    state = recordNavHistory(state, {
      viewMode: 'reader',
      bookIndex: 0,
      chapter: 1,
      primaryFocus: 'egw',
      activeEgwBook: { bookAbbrev: 'DA', chapterNumber: 1, pageRef: '19.1' },
    });

    // Open GC Ch. 2
    state = recordNavHistory(state, {
      viewMode: 'reader',
      bookIndex: 0,
      chapter: 1,
      primaryFocus: 'egw',
      activeEgwBook: { bookAbbrev: 'GC', chapterNumber: 2, pageRef: '45.2' },
    });

    expect(state.index).toBe(2);

    const backToDa = stepNavBack(state);
    expect(backToDa.entry?.activeEgwBook).toEqual({
      bookAbbrev: 'DA',
      chapterNumber: 1,
      pageRef: '19.1',
    });

    const backToBibleOnly = stepNavBack(backToDa.state);
    expect(backToBibleOnly.entry?.activeEgwBook).toBeNull();

    const forwardToDa = stepNavForward(backToBibleOnly.state);
    expect(forwardToDa.entry?.activeEgwBook?.bookAbbrev).toBe('DA');
  });
});
