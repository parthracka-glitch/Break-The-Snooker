import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

export const WORKDIR = path.resolve(import.meta.dirname, '../..');

/**
 * Compiles a local TypeScript file from the repo using already-installed esbuild
 * without modifying any file under src/. Uses a unique temp directory cleaned up on exit.
 */
export async function loadTsModule(relPath, options = {}) {
  const absEntry = path.join(WORKDIR, relPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tcn-audit-test-'));
  const outFile = path.join(tmpDir, 'bundle.mjs');

  const define = {
    'import.meta.env': JSON.stringify({
      DEV: false,
      PROD: true,
      MODE: 'test',
      ...(options.env || {}),
    }),
  };

  await esbuild.build({
    entryPoints: [absEntry],
    bundle: true,
    platform: options.platform || 'neutral',
    mainFields: ['module', 'main'],
    format: 'esm',
    outfile: outFile,
    target: 'node22',
    define,
    logLevel: 'silent',
  });

  // Assert compiled test target never points active override to production URL
  if (globalThis.localStorage) {
    const u = globalThis.localStorage.getItem('tcn_live_db_url') || '';
    if (u.includes('ruzdhrnltaftxtkgymtk.supabase.co')) {
      throw new Error('SAFETY ABORT: test attempted to configure live production Supabase URL');
    }
  }

  const mod = await import(`file://${outFile.replace(/\\/g, '/')}?t=${Date.now()}_${Math.random()}`);
  return {
    mod,
    cleanup: () => {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup race
      }
    },
  };
}

/**
 * Installs minimal isolated DOM/storage mocks in globalThis for pure-TS utilities & services.
 * Returns restore() and recorded download/storage artifacts.
 */
export function installBrowserStubs(initialStorage = {}) {
  const store = new Map(Object.entries(initialStorage).map(([k, v]) => [k, String(v)]));
  const downloads = [];
  const channels = [];

  const prevLocalStorage = globalThis.localStorage;
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevURL = globalThis.URL;
  const prevBroadcastChannel = globalThis.BroadcastChannel;
  const prevFetch = globalThis.fetch;

  const storageApi = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      store.set(String(k), String(v));
    },
    removeItem: (k) => {
      store.delete(String(k));
    },
    clear: () => store.clear(),
    key: (i) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };

  const prevDocAdd = globalThis.document?.addEventListener;
  const listeners = new Map();
  const addEv = (ev, cb) => {
    const arr = listeners.get(ev) || [];
    arr.push(cb);
    listeners.set(ev, arr);
  };
  const remEv = (ev, cb) => {
    listeners.set(ev, (listeners.get(ev) || []).filter((x) => x !== cb));
  };

  globalThis.localStorage = storageApi;
  globalThis.addEventListener = addEv;
  globalThis.removeEventListener = remEv;
  globalThis.window = {
    localStorage: storageApi,
    navigator: { onLine: true },
    addEventListener: addEv,
    removeEventListener: remEv,
    dispatchEvent: (ev) => {
      for (const cb of listeners.get(ev.type) || []) cb(ev);
    },
  };

  class StubBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.onmessage = null;
      this.closed = false;
      this._listeners = new Map();
      channels.push(this);
    }
    addEventListener(ev, cb) {
      const arr = this._listeners.get(ev) || [];
      arr.push(cb);
      this._listeners.set(ev, arr);
    }
    removeEventListener(ev, cb) {
      this._listeners.set(ev, (this._listeners.get(ev) || []).filter((x) => x !== cb));
    }
    postMessage() {}
    close() {
      this.closed = true;
    }
  }
  globalThis.BroadcastChannel = StubBroadcastChannel;

  // Guard every test fetch against leaving loopback
  globalThis.fetch = async (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const u = new URL(rawUrl, 'http://127.0.0.1');
    if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
      throw new Error(`SAFETY BLOCK: non-loopback network call attempted during test: ${rawUrl}`);
    }
    return prevFetch(input, init);
  };

  const blobContentMap = new Map();
  let blobCounter = 1;
  const origCreateObjectURL = prevURL.createObjectURL;
  const origRevokeObjectURL = prevURL.revokeObjectURL;

  globalThis.URL.createObjectURL = (blob) => {
    const url = `blob:audit-test/${blobCounter++}`;
    blobContentMap.set(url, blob);
    return url;
  };
  globalThis.URL.revokeObjectURL = () => {};

  globalThis.document = {
    visibilityState: 'visible',
    addEventListener: addEv,
    removeEventListener: remEv,
    body: {
      appendChild: () => {},
      removeChild: () => {},
    },
    createElement: (tag) => {
      const attrs = {};
      return {
        tagName: tag.toUpperCase(),
        setAttribute: (k, v) => {
          attrs[k] = v;
        },
        click: async () => {
          const blob = blobContentMap.get(attrs.href);
          const buf = blob && typeof blob.arrayBuffer === 'function' ? new Uint8Array(await blob.arrayBuffer()) : new Uint8Array();
          const text = Buffer.from(buf).toString('utf8').replace(/^\uFEFF/, '');
          const hasUtf8Bom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
          downloads.push({ filename: attrs.download, content: text, hasUtf8Bom, rawBytes: buf });
        },
      };
    },
  };

  return {
    store,
    downloads,
    channels,
    restore: () => {
      globalThis.localStorage = prevLocalStorage;
      globalThis.window = prevWindow;
      globalThis.document = prevDocument;
      globalThis.BroadcastChannel = prevBroadcastChannel;
      globalThis.fetch = prevFetch;
      globalThis.URL.createObjectURL = origCreateObjectURL;
      globalThis.URL.revokeObjectURL = origRevokeObjectURL;
    },
  };
}

/**
 * Strict xfail (like pytest.mark.xfail(strict=True) / vitest it.fails):
 * Runs `fn()`. Passes ONLY if `fn()` throws an AssertionError reproducing the known bug.
 * Fails immediately if the assertion unexpectedly passes (so fixed bugs must promote to PASS tests).
 */
export async function expectBugFailure(t, findingId, description, fn) {
  let failedAsExpected = false;
  let failureMessage = '';
  try {
    await fn();
  } catch (err) {
    if (err?.code !== 'ERR_ASSERTION') {
      throw err; // Harness/unexpected runtime errors must fail loudly, not mask as expected bug repros
    }
    failedAsExpected = true;
    failureMessage = err?.message || String(err);
  }
  if (!failedAsExpected) {
    assert.fail(
      `[XFAIL-STRICT] Bug ${findingId} ("${description}") did NOT fail as expected. Remove expectBugFailure wrapper if fixed.`
    );
  }
  t.diagnostic(`EXPECTED-FAIL [${findingId}] reproduced: ${failureMessage.split('\n')[0]}`);
}
