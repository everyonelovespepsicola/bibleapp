export interface AgentAppSnapshot {
  isLoading: boolean;
  activeTranslationId: string;
  compareTranslationIds: string[];
  loadedTranslations: Array<{
    id: string;
    abbreviation: string;
    name: string;
    isLoaded: boolean;
    bookCount: number;
  }>;
  primaryFocus: 'bible' | 'egw';
  viewMode: string;
  currentBookIndex: number;
  currentBookName: string | null;
  currentChapter: number;
  highlightRange?: { start?: number; end?: number };
  searchQuery: string;
  submittedQuery: string;
  searchPage: number;
  searchRootFilter: string | null;
  searchResultSummary: {
    type: string;
    totalMatches: number;
    matchedRef?: string;
  } | null;
  isStudyMode: boolean;
  studyLayoutOrientation: 'scripture-first' | 'concordance-first';
  columnOrder: string[];
  isStudyDrawerOpen: boolean;
  studyDrawerTab: string;
  selectedWord: string;
  selectedStrongsId: string | null;
  selectedVerseRef: string;
  activeEgwBook: { bookAbbrev: string; chapterNumber: number } | null;
  theme: string;
  bookmarksCount: number;
  recentLookupsCount: number;
  navHistory: {
    index: number;
    length: number;
    canGoBack: boolean;
    canGoForward: boolean;
  };
}

export type AgentActionHandler = (
  action: string,
  payload: Record<string, unknown>
) => Promise<unknown> | unknown;

interface IncomingAgentRequest {
  requestId: string;
  method: string;
  path: string;
  query: string;
  body: string;
}

const MAX_LOGS = 500;
const capturedLogs: Array<{ ts: string; level: string; message: string }> = [];
let hooksInstalled = false;

function pushLog(level: string, args: unknown[]) {
  const message = args
    .map((a) => {
      if (typeof a === 'string') return a;
      try {
        return JSON.stringify(a);
      } catch {
        return String(a);
      }
    })
    .join(' ');
  if (capturedLogs.length >= MAX_LOGS) {
    capturedLogs.shift();
  }
  capturedLogs.push({
    ts: new Date().toISOString(),
    level,
    message,
  });
}

function installConsoleCapture() {
  if (hooksInstalled || typeof window === 'undefined') return;
  hooksInstalled = true;

  const origLog = console.log.bind(console);
  const origWarn = console.warn.bind(console);
  const origError = console.error.bind(console);

  console.log = (...args: unknown[]) => {
    pushLog('log', args);
    origLog(...args);
  };
  console.warn = (...args: unknown[]) => {
    pushLog('warn', args);
    origWarn(...args);
  };
  console.error = (...args: unknown[]) => {
    pushLog('error', args);
    origError(...args);
  };

  window.addEventListener('error', (ev) => {
    pushLog('uncaught', [`${ev.message} (${ev.filename}:${ev.lineno}:${ev.colno})`]);
  });
  window.addEventListener('unhandledrejection', (ev) => {
    pushLog('unhandledrejection', [ev.reason]);
  });
}

function waitForRender(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

function queryDom(selector: string, limit = 25) {
  const nodes = Array.from(document.querySelectorAll(selector));
  const sliced = nodes.slice(0, Math.max(1, Math.min(limit, 200)));
  return {
    count: nodes.length,
    elements: sliced.map((el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      const visible =
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        rect.width > 0 &&
        rect.height > 0;
      return {
        tag: el.tagName.toLowerCase(),
        id: el.id || undefined,
        className: typeof el.className === 'string' ? el.className : undefined,
        text: (el.textContent || '').trim().slice(0, 300),
        visible,
        rect: {
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        },
      };
    }),
  };
}

function setNativeInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function sendTauriReply(requestId: string, payload: unknown) {
  const internals = (
    window as unknown as {
      __TAURI_INTERNALS__?: {
        invoke: (cmd: string, args: Record<string, unknown>) => Promise<unknown>;
      };
    }
  ).__TAURI_INTERNALS__;
  if (internals?.invoke) {
    void internals.invoke('agent_test_reply', {
      requestId,
      payload: JSON.stringify(payload),
    });
  }
}

export function registerAgentTestBridge(
  getSnapshot: () => AgentAppSnapshot,
  dispatchAction: AgentActionHandler
): () => void {
  if (import.meta.env.VITE_AGENT_TEST !== 'true') {
    return () => {};
  }

  installConsoleCapture();

  const handleDomAction = async (
    action: string,
    payload: Record<string, unknown>
  ): Promise<unknown> => {
    if (action === 'click') {
      const selector = String(payload.selector || '');
      const el = selector ? document.querySelector<HTMLElement>(selector) : null;
      if (!el) {
        return { ok: false, status: 404, error: `Element not found: ${selector}` };
      }
      el.click();
      await waitForRender();
      return { ok: true, clicked: selector, state: getSnapshot() };
    }

    if (action === 'type') {
      const selector = String(payload.selector || '');
      const value = String(payload.value ?? '');
      const el = selector
        ? document.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)
        : null;
      if (!el) {
        return { ok: false, status: 404, error: `Input element not found: ${selector}` };
      }
      el.focus();
      setNativeInputValue(el, value);
      if (payload.submit) {
        const form = el.closest('form');
        if (form) {
          form.requestSubmit();
        } else {
          el.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true })
          );
        }
      }
      await waitForRender();
      return { ok: true, typed: selector, state: getSnapshot() };
    }

    if (action === 'eval') {
      const code = String(payload.code || '');
      // eslint-disable-next-line no-new-func
      const fn = new Function(`return (${code})`);
      const result = await fn();
      await waitForRender();
      return { ok: true, result };
    }

    const result = await dispatchAction(action, payload);
    await waitForRender();
    return { ok: true, result, state: getSnapshot() };
  };

  const w = window as unknown as Record<string, unknown>;

  w.__SCRIPTUREFLOW_TEST__ = {
    getState: getSnapshot,
    getLogs: (clear = false) => {
      const copy = [...capturedLogs];
      if (clear) capturedLogs.length = 0;
      return copy;
    },
    queryDom,
    dispatch: handleDomAction,
  };

  w.__SCRIPTUREFLOW_HANDLE_AGENT_REQUEST__ = async (req: IncomingAgentRequest) => {
    try {
      const { requestId, method, path, query, body } = req;
      const parsedBody: Record<string, unknown> = body ? JSON.parse(body) : {};

      if (method === 'GET' && path === '/state') {
        sendTauriReply(requestId, { ok: true, state: getSnapshot() });
        return;
      }

      if (method === 'GET' && path === '/logs') {
        const clear = new URLSearchParams(query).get('clear') === '1';
        const logs = [...capturedLogs];
        if (clear) capturedLogs.length = 0;
        sendTauriReply(requestId, { ok: true, logs });
        return;
      }

      if (path === '/dom') {
        const params = new URLSearchParams(query);
        const selector = String(parsedBody.selector || params.get('selector') || 'body');
        const limit = Number(parsedBody.limit || params.get('limit') || 25);
        sendTauriReply(requestId, { ok: true, ...queryDom(selector, limit) });
        return;
      }

      if (method === 'POST' && path === '/action') {
        const action = String(parsedBody.action || '');
        if (!action) {
          sendTauriReply(requestId, {
            ok: false,
            status: 400,
            error: 'Missing "action" field in JSON body',
          });
          return;
        }
        const payload =
          (parsedBody.payload as Record<string, unknown> | undefined) ?? parsedBody;
        const res = await handleDomAction(action, payload);
        sendTauriReply(requestId, res);
        return;
      }

      const routeActionMap: Record<string, string> = {
        '/navigate': 'navigate',
        '/search': 'search',
        '/study': 'study',
        '/translation': 'translation',
        '/theme': 'theme',
        '/egw': 'egw',
        '/click': 'click',
        '/type': 'type',
        '/eval': 'eval',
      };

      const mappedAction = routeActionMap[path];
      if (method === 'POST' && mappedAction) {
        const res = await handleDomAction(mappedAction, parsedBody);
        sendTauriReply(requestId, res);
        return;
      }

      sendTauriReply(requestId, {
        ok: false,
        status: 404,
        error: `Unknown endpoint: ${method} ${path}`,
      });
    } catch (err) {
      sendTauriReply(req.requestId, {
        ok: false,
        status: 500,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  // Notify Rust backend that the React bridge is mounted and ready
  sendTauriReply('__ready__', 'ready');

  return () => {
    delete w.__SCRIPTUREFLOW_HANDLE_AGENT_REQUEST__;
    delete w.__SCRIPTUREFLOW_TEST__;
  };
}
