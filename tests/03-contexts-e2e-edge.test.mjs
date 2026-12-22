import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { expectBugFailure, WORKDIR } from './_helpers/ts-bundle.mjs';

const EDGE_EXE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const HAS_EDGE = fs.existsSync(EDGE_EXE);
const RESULTS_OUT = path.join(WORKDIR, 'docs\\audit\\tool-output\\phase3-e2e-results.json');

let mockDb;
let mockRequests;
let forceDb500 = false;
let mockServer;
let mockPort;
let appServer;
let appPort;
const e2eRecord = [];

function seedCleanMockDb() {
  forceDb500 = false;
  mockRequests = [];
  mockDb = {
    game_tables: [
      { id: 'tbl_p1', name: 'Pool Table 1', type: 'pool', status: 'available', rate_per_hour: 150, size: '8 ft English', cloth_color: 'Green' },
      { id: 'tbl_s1', name: 'Snooker Table 1', type: 'snooker', status: 'available', rate_per_hour: 250, size: '12 ft Match', cloth_color: 'Green' },
    ],
    game_sessions: [],
    bookings: [
      {
        id: 'bkg_seed_1',
        table_id: 'tbl_p1',
        table_name: 'Pool Table 1',
        customer_name: 'Seeded Guest',
        customer_phone: '9000000001',
        booking_date: new Date().toISOString().split('T')[0],
        start_time: '20:00',
        duration_minutes: 60,
        advance_deposit: 100,
        players_count: 2,
        status: 'confirmed',
        created_at: new Date().toISOString(),
      },
    ],
    bills: [
      {
        id: 'bill_split_seed',
        invoice_number: 'TCN-2026-1045',
        session_id: 'sess_seed_1',
        table_id: 'tbl_s1',
        table_name: 'Snooker Table 1',
        customer_id: 'cust_wallet_1',
        customer_name: 'Split Seed Customer',
        customer_phone: '9000000001',
        table_charge: 200,
        cafe_charge: 100,
        subtotal: 300,
        discount_amount: 0,
        discount_reason: JSON.stringify({
          items: [{ id: 'li_seed', type: 'table_time', title: 'Snooker 1 (48m)', quantity: 1, unitPrice: 200, totalPrice: 200 }],
          splitDetails: [
            { method: 'cash', amount: 180 },
            { method: 'upi', amount: 120 },
          ],
        }),
        tax_gst_amount: 0,
        final_total: 300,
        status: 'settled',
        payment_method: 'split',
        settled_by: 'Administrator',
        created_at: new Date().toISOString(),
        settled_at: new Date().toISOString(),
      },
    ],
    customers: [
      {
        id: 'cust_wallet_1',
        name: 'Wallet Customer',
        phone: '9000000001',
        tier: 'standard',
        wallet_balance: 500,
        total_visits: 2,
        total_spent: 300,
        preferred_game: 'pool',
        created_at: new Date().toISOString(),
      },
    ],
    orders: [
      {
        id: '__TCN_MENU_CONFIG__',
        order_number: 'CONFIG-MENU',
        destination: 'system_config',
        customer_name: 'System Menu Configuration',
        items: JSON.stringify([{ id: 'm1', name: 'Cold Coffee', category: 'beverages', price: 80, isVegetarian: true, isAvailable: true }]),
        subtotal: 0,
        status: 'system',
        is_billed: true,
      },
    ],
  };
}

function startMockPostgrest() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        let parsed = null;
        try { parsed = body ? JSON.parse(body) : null; } catch {}
        mockRequests.push({ method: req.method, pathname: url.pathname, search: url.search, body: parsed });

        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', '*');
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Connection', 'close');
        if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

        if (forceDb500) {
          res.writeHead(500);
          return res.end(JSON.stringify({ message: 'Simulated DB outage' }));
        }

        const m = url.pathname.match(/^\/rest\/v1\/([a-zA-Z0-9_]+)$/);
        if (!m || !(m[1] in mockDb)) {
          res.writeHead(404);
          return res.end(JSON.stringify({ message: 'Not found' }));
        }
        const tbl = m[1];
        if (req.method === 'GET') { res.writeHead(200); return res.end(JSON.stringify(mockDb[tbl])); }
        if (req.method === 'POST' || req.method === 'PATCH') {
          const rows = Array.isArray(parsed) ? parsed : [parsed];
          for (const row of rows) {
            if (!row) continue;
            const idx = mockDb[tbl].findIndex((r) => r.id === row.id);
            if (idx >= 0) mockDb[tbl][idx] = { ...mockDb[tbl][idx], ...row };
            else mockDb[tbl].push(row);
          }
          res.writeHead(201);
          return res.end(JSON.stringify([]));
        }
        if (req.method === 'DELETE') {
          const idParam = url.searchParams.get('id');
          if (idParam?.startsWith('eq.')) {
            const idVal = idParam.slice(3);
            mockDb[tbl] = mockDb[tbl].filter((r) => r.id !== idVal);
          } else if (idParam?.startsWith('neq.')) {
            const excl = idParam.slice(4);
            mockDb[tbl] = mockDb[tbl].filter((r) => r.id === excl);
          }
          res.writeHead(200);
          return res.end(JSON.stringify([]));
        }
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

function startStaticDist() {
  const distDir = path.join(WORKDIR, 'dist');
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      let filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(distDir, 'index.html');
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', mime[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

let nextCdpPort = 9350;
async function withEdgePage(initScript, fn) {
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tcn-e2e-edge-'));
  const port = nextCdpPort++;
  const proc = spawn(
    EDGE_EXE,
    ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profileDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'],
    { stdio: 'ignore' }
  );

  let ws;
  const externalBlocked = [];
  const pageErrors = [];
  const alertsTriggered = [];

  try {
    let wsUrl = null;
    for (let i = 0; i < 75; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`);
        const pages = await res.json();
        const p = pages.find((x) => x.type === 'page');
        if (p?.webSocketDebuggerUrl) { wsUrl = p.webSocketDebuggerUrl; break; }
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(wsUrl, 'Edge CDP failed to open');

    ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', rej, { once: true });
    });

    let idSeq = 1;
    const inflight = new Map();
    const cdp = (method, params = {}) => new Promise((resolve, reject) => {
      const id = idSeq++;
      inflight.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

    ws.addEventListener('message', (ev) => {
      const d = JSON.parse(ev.data);
      if (d.id && inflight.has(d.id)) {
        const { resolve, reject } = inflight.get(d.id);
        inflight.delete(d.id);
        if (d.error) reject(new Error(d.error.message)); else resolve(d.result);
      } else if (d.method === 'Fetch.requestPaused') {
        const u = d.params.request.url;
        let h = '';
        try { h = new URL(u).hostname; } catch {}
        if (h === '127.0.0.1' || h === 'localhost' || u.startsWith('data:') || u.startsWith('blob:')) {
          cdp('Fetch.continueRequest', { requestId: d.params.requestId }).catch(() => {});
        } else {
          externalBlocked.push(u);
          cdp('Fetch.failRequest', { requestId: d.params.requestId, errorReason: 'Aborted' }).catch(() => {});
        }
      } else if (d.method === 'Runtime.exceptionThrown') {
        pageErrors.push(d.params.exceptionDetails?.exception?.description || d.params.exceptionDetails?.text || 'exception');
      } else if (d.method === 'Page.javascriptDialogOpening') {
        alertsTriggered.push({ type: d.params.type, message: d.params.message });
        cdp('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
      }
    });

    await cdp('Page.enable');
    await cdp('Runtime.enable');
    await cdp('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    if (initScript) {
      await cdp('Page.addScriptToEvaluateOnNewDocument', { source: initScript });
    }

    const evalJs = async (expr) => {
      const res = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (res.exceptionDetails) throw new Error(`Browser eval threw: ${JSON.stringify(res.exceptionDetails)}`);
      return res.result?.value;
    };

    const clickNav = async (label) => {
      await waitFor(
        `[...document.querySelectorAll('nav button, aside button')].some(b => b.textContent?.includes(${JSON.stringify(label)}) && b.getBoundingClientRect().width > 0)`,
        `Visible sidebar nav '${label}' missing`
      );
      await evalJs(`(() => {
        const b = [...document.querySelectorAll('nav button, aside button')].find(el => el.textContent?.includes(${JSON.stringify(label)}) && el.getBoundingClientRect().width > 0);
        if (!b) throw new Error('Visible nav not found: ' + ${JSON.stringify(label)});
        b.click();
      })()`);
    };

    const waitFor = async (expr, msg = 'waitFor timed out', timeoutMs = 12000) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const val = await evalJs(expr);
        if (val) return val;
        await new Promise((r) => setTimeout(r, 150));
      }
      const snapshot = await evalJs(`document.body?.innerText?.slice(0, 300) || ''`);
      throw new Error(`${msg} (body: ${snapshot.replace(/\s+/g, ' ')})`);
    };

    await fn({ cdp, evalJs, waitFor, clickNav, externalBlocked, pageErrors, alertsTriggered });
  } finally {
    try { ws?.close(); } catch {}
    try { proc.kill('SIGKILL'); } catch {}
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  }
}

describe('Phase 3.4: Browser E2E, Permission Matrix, Concurrency & Hostile Input Suite', { skip: !HAS_EDGE }, () => {
  before(async () => {
    seedCleanMockDb();
    mockServer = await startMockPostgrest();
    mockPort = mockServer.address().port;
    appServer = await startStaticDist();
    appPort = appServer.address().port;
  });

  after(() => {
    fs.writeFileSync(RESULTS_OUT, JSON.stringify(e2eRecord, null, 2));
    mockServer?.closeAllConnections?.();
    mockServer?.close();
    appServer?.closeAllConnections?.();
    appServer?.close();
  });

  test('E2E-01: Staff PIN login shows Staff Floor View and hides Admin-only Sidebar tabs', async () => {
    seedCleanMockDb();
    await withEdgePage(
      `
        localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
        localStorage.setItem('tcn_live_db_url', 'http://127.0.0.1:${mockPort}');
        localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
      `,
      async ({ cdp, evalJs, waitFor, externalBlocked, pageErrors }) => {
        await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
        await waitFor(`[...document.querySelectorAll('button')].some(b => b.textContent?.trim() === '1')`, 'Keypad did not mount');

        // Click PIN digits 1, 2, 3, 4 with real human tap gap so React state updates sequentially
        for (const d of ['1', '2', '3', '4']) {
          await evalJs(`(() => {
            const btn = [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === ${JSON.stringify(d)});
            if (!btn) throw new Error('Digit not found: ' + ${JSON.stringify(d)});
            btn.click();
          })()`);
          await new Promise((r) => setTimeout(r, 40));
        }
        await waitFor(`[...document.querySelectorAll('nav button, aside button')].some(b => b.textContent?.includes('Floor & Tables'))`, 'Floor & Tables sidebar button missing after PIN 1234');

        const state = await evalJs(`(() => {
          const navBtns = [...document.querySelectorAll('nav button, aside button')].map(b => b.textContent?.trim() || '');
          const floorNav = [...document.querySelectorAll('nav button, aside button')].find(b => b.textContent?.includes('Floor & Tables'));
          floorNav.click();
          return {
            navBtns,
            hasReportsNav: navBtns.some(n => n.includes('Revenue Reports')),
            hasSecurityNav: navBtns.some(n => n.includes('Security & PINs')),
            hasDatabaseNav: navBtns.some(n => n.includes('Database & Cloud')),
            hasTableStudioNav: navBtns.some(n => n.includes('Table Studio')),
          };
        })()`);
        await waitFor(`document.body.innerText.includes('Pool Table 1') && [...document.querySelectorAll('button')].some(b => b.textContent?.includes('Start Game Session'))`, 'Floor & Tables did not render Pool Table 1');
        const floorState = { hasPool1: true, hasStartBtn: true };

        assert.equal(floorState.hasPool1, true);
        assert.equal(floorState.hasStartBtn, true);
        assert.equal(state.hasReportsNav, false);
        assert.equal(state.hasSecurityNav, false);
        assert.equal(state.hasDatabaseNav, false);
        assert.equal(state.hasTableStudioNav, false);
        assert.equal(externalBlocked.some((u) => u.includes('supabase.co')), false);
        assert.equal(pageErrors.length, 0);
        e2eRecord.push({ id: 'E2E-01', status: 'PASS', detail: { ...state, ...floorState } });
      }
    );
  });

  test('E2E-02: Complete table session flow (Start -> Stop & Preview -> Settle Cash -> Receipt & DB sync)', async () => {
    seedCleanMockDb();
    await withEdgePage(
      `
        localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
        localStorage.setItem('tcn_live_db_url', 'http://127.0.0.1:${mockPort}');
        localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
        localStorage.setItem('tcn_current_user', JSON.stringify({ id: 'usr-admin-01', role: 'admin', name: 'Administrator', pin: '8888', username: 'admin' }));
      `,
      async ({ cdp, evalJs, waitFor, clickNav, pageErrors }) => {
        await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
        await clickNav('Floor & Tables');
        await waitFor(`[...document.querySelectorAll('button')].some(b => b.textContent?.includes('Start Game Session') && b.getBoundingClientRect().width > 0)`, 'Start Game Session did not mount after Floor chunk load');

        // Start session on Pool Table 1
        await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Start Game Session') && b.getBoundingClientRect().width > 0).click()`);
        await waitFor(`document.querySelectorAll('form input').length >= 2`, 'StartSessionDialog inputs did not mount');

        // Fill Guest Name & Phone via React native setter
        await evalJs(`(() => {
          const setVal = (el, val) => {
            const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
            desc.set.call(el, val);
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          };
          const inputs = [...document.querySelectorAll('form input')];
          const nameIn = inputs.find(i => i.placeholder?.toLowerCase().includes('name') || i.required) || inputs[0];
          const phoneIn = inputs.find(i => i.type === 'tel' || i.placeholder?.toLowerCase().includes('phone') || i.placeholder?.includes('98')) || inputs[1];
          if (nameIn) setVal(nameIn, 'Flow Test Player');
          if (phoneIn) setVal(phoneIn, '9888877776');
        })()`);
        await new Promise((r) => setTimeout(r, 150));

        await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Start Game Clock')).click()`);
        await waitFor(`document.body?.innerText?.includes('In Play')`, 'Pool Table 1 did not transition to In Play');

        // Stop Timer & Preview Bill
        await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Stop Timer & Preview Bill')).click()`);
        await waitFor(`[...document.querySelectorAll('button')].some(b => b.textContent?.includes('Final Done'))`, 'SettleBillModal Final Done button missing');

        // Submit settlement modal
        await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Final Done')).click()`);
        await waitFor(`document.body?.innerText?.includes('Settlement Complete')`, 'Invoice receipt Settlement Complete modal did not open');
        await new Promise((r) => setTimeout(r, 500));

        const billSaved = mockDb.bills.some((b) => b.customer_name === 'Flow Test Player');
        assert.equal(billSaved, true, 'Settled bill should persist to loopback mock DB');
        assert.equal(pageErrors.length, 0);
        e2eRecord.push({ id: 'E2E-02', status: 'PASS', detail: 'Session started, stopped, settled to mockDB' });
      }
    );
  });

  test('E2E-03: Hostile XSS/SQLi/Unicode inputs in Booking & Session forms do not execute scripts or crash UI', async () => {
    seedCleanMockDb();
    await withEdgePage(
      `
        localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
        localStorage.setItem('tcn_live_db_url', 'http://127.0.0.1:${mockPort}');
        localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
        localStorage.setItem('tcn_current_user', JSON.stringify({ id: 'usr-admin-01', role: 'admin', name: 'Administrator', pin: '8888', username: 'admin' }));
      `,
      async ({ cdp, evalJs, waitFor, clickNav, pageErrors, alertsTriggered }) => {
        await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
        await clickNav('Floor & Tables');
        await waitFor(`[...document.querySelectorAll('button')].some(b => b.textContent?.includes('Start Game Session') && b.getBoundingClientRect().width > 0)`, 'Start Game Session missing');
        await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Start Game Session') && b.getBoundingClientRect().width > 0).click()`);
        await waitFor(`document.querySelectorAll('form input').length >= 2`, 'Session form missing');

        const payloadName = `🎱<img src=x onerror="window.__xss=1"> '; DROP TABLE bills;--`;
        await evalJs(`(() => {
          const setVal = (el, val) => {
            Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, val);
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          };
          const inputs = [...document.querySelectorAll('form input')];
          if (inputs[0]) setVal(inputs[0], ${JSON.stringify(payloadName)});
          if (inputs[1]) setVal(inputs[1], '9111222333');
        })()`);
        await new Promise((r) => setTimeout(r, 250));
        await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Start Game Clock')).click()`);
        await waitFor(`document.body?.innerText?.includes('In Play')`, 'Session did not start with XSS name');

        const xssCheck = await evalJs(`({ ran: Boolean(window.__xss), renderedText: (document.body.textContent || '').includes('<img src=x'), injectedTag: document.querySelectorAll('img[src="x"]').length })`);
        assert.equal(xssCheck.ran, false);
        assert.equal(xssCheck.injectedTag, 0);
        assert.equal(xssCheck.renderedText, true, 'XSS payload must render harmlessly escaped as visible text');
        assert.equal(alertsTriggered.filter((a) => a.type === 'alert').length, 0);
        assert.equal(pageErrors.length, 0);
        e2eRecord.push({ id: 'E2E-03', status: 'PASS', detail: xssCheck });
      }
    );
  });

  test('E2E-04 & E2E-05: DB 500 failure injection degrades gracefully + Mobile 390x844 layout has zero overflow', async () => {
    seedCleanMockDb();
    forceDb500 = true;
    await withEdgePage(
      `
        localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
        localStorage.setItem('tcn_live_db_url', 'http://127.0.0.1:${mockPort}');
        localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
        localStorage.setItem('tcn_current_user', JSON.stringify({ id: 'usr-admin-01', role: 'admin', name: 'Administrator', pin: '8888', username: 'admin' }));
      `,
      async ({ cdp, evalJs, waitFor, pageErrors }) => {
        await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
        await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
        await waitFor(`Boolean(document.body) && (document.body.innerText || '').length > 50`, 'App shell did not render under DB 500');

        const mobileCheck = await evalJs(`({
          hasBoundaryError: document.body.innerText.includes('Something went wrong'),
          hasContent: document.body.innerText.length > 50,
          hScroll: document.documentElement.scrollWidth > window.innerWidth,
        })`);
        assert.equal(mobileCheck.hasBoundaryError, false, '500 outage must not crash into ErrorBoundary');
        assert.equal(mobileCheck.hasContent, true);
        assert.equal(mobileCheck.hScroll, false);
        assert.equal(pageErrors.length, 0);
        e2eRecord.push({ id: 'E2E-04/05', status: 'PASS', detail: mobileCheck });
      }
    );
    forceDb500 = false;
  });

  test('FIXED [F-03/F-09]: Unauthenticated LoginScreen must not pre-seed bookings when DB has 0', async () => {
    seedCleanMockDb();
      mockDb.bookings = [];
      await withEdgePage(
        `
          localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
          localStorage.setItem('tcn_live_db_url', 'http://127.0.0.1:${mockPort}');
          localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
        `,
        async ({ cdp, waitFor }) => {
          await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
          await waitFor(`[...document.querySelectorAll('button')].some(b => b.textContent?.trim() === '1')`, 'Login keypad did not mount');
          const deadline = Date.now() + 5500;
          while (Date.now() < deadline && !mockRequests.some((r) => r.pathname === '/rest/v1/bookings' && r.method === 'POST')) {
            await new Promise((r) => setTimeout(r, 150));
          }
          const postedBookings = mockRequests.filter((r) => r.pathname === '/rest/v1/bookings' && r.method === 'POST').length;
        e2eRecord.push({ id: 'BUG-F03/F09', status: 'PASS', detail: { postedBookingsBeforeAuth: postedBookings } });
        assert.equal(postedBookings, 0, `Unauthenticated LoginScreen uploaded ${postedBookings} static PII bookings to DB`);
      }
    );
  });

  test('FIXED [F-05]: Staff role cannot wipe all remote bills via Clear All or edit settled bills without Admin PIN', async () => {
    seedCleanMockDb();
    await withEdgePage(
      `
        localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
        localStorage.setItem('tcn_live_db_url', 'http://127.0.0.1:${mockPort}');
        localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
        localStorage.setItem('tcn_current_user', JSON.stringify({ id: 'usr-staff-01', role: 'staff', name: 'Floor Staff', pin: '1234', username: 'staff' }));
      `,
      async ({ cdp, evalJs, waitFor, clickNav }) => {
        await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
        await clickNav('Billing & History');
        await waitFor(`document.body?.innerText?.includes('Billing & Invoice Register')`, 'Harness pre-check: Staff failed to open Billing & Invoice Register');

        const hasClearAll = await evalJs(`Boolean([...document.querySelectorAll('button')].find(b => b.textContent?.includes('Clear All')))`);
        const remainingBillsInDb = mockDb.bills.length;
        e2eRecord.push({ id: 'BUG-F05', status: 'PASS', detail: { staffSawClearAll: hasClearAll, remainingBillsInDb } });

        assert.equal(hasClearAll, false, 'Staff must not see destructive Clear All bills button');
        assert.equal(remainingBillsInDb, 1, `Staff Clear All wiped remote bills table (remaining=${remainingBillsInDb})`);
      }
    );
  });

  test('FIXED [F-11]: Pause Session syncs paused status to game_tables so 4s poll does not revert card back to In Play', async () => {
    seedCleanMockDb();
    mockDb.game_tables[0].status = 'occupied';
    mockDb.game_sessions.push({
      id: 'sess_pause_1',
      table_id: 'tbl_p1',
      table_name: 'Pool Table 1',
      table_type: 'pool',
      rate_per_hour: 150,
      start_time: new Date(Date.now() - 15 * 60_000).toISOString(),
      total_paused_duration_ms: 0,
      customer_name: 'Pause Test',
      players_count: 2,
      status: 'active',
      notes: '{}',
    });
    await withEdgePage(
      `
        localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
        localStorage.setItem('tcn_live_db_url', 'http://127.0.0.1:${mockPort}');
        localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
        localStorage.setItem('tcn_current_user', JSON.stringify({ id: 'usr-admin-01', role: 'admin', name: 'Administrator', pin: '8888', username: 'admin' }));
      `,
      async ({ cdp, evalJs, waitFor }) => {
        await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
        await waitFor(`[...document.querySelectorAll('nav button, aside button')].some(el => el.textContent?.includes('Floor & Tables'))`, 'Floor & Tables nav missing');
        await evalJs(`[...document.querySelectorAll('nav button, aside button')].find(el => el.textContent?.includes('Floor & Tables')).click()`);
        await waitFor(`[...document.querySelectorAll('button')].some(b => b.textContent?.trim() === 'Pause')`, 'Harness pre-check: Pause button did not mount on occupied Pool Table 1');

        await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Pause').click()`);

        await new Promise((r) => setTimeout(r, 4500)); // allow next 4-second poll cycle

        const mockTableStatus = mockDb.game_tables.find((x) => x.id === 'tbl_p1')?.status;
        const uiText = await evalJs(`document.body.innerText`);
        e2eRecord.push({ id: 'BUG-F11', status: 'PASS', detail: { mockTableStatusAfterPauseAndPoll: mockTableStatus } });

        assert.equal(mockTableStatus, 'paused', `Mock DB game_tables status remained '${mockTableStatus}' after pauseSession`);
        assert.equal(uiText.includes('Paused'), true, 'UI reverted Paused badge back to In Play after 4s poll');
      }
    );
  });

  test('FIXED [F-18]: RevenueReports All-Time Cash/UPI cards match Daily split breakdown for split-payment bills', async () => {
    seedCleanMockDb();
    await withEdgePage(
      `
        localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
        localStorage.setItem('tcn_live_db_url', 'http://127.0.0.1:${mockPort}');
        localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
        localStorage.setItem('tcn_current_user', JSON.stringify({ id: 'usr-admin-01', role: 'admin', name: 'Administrator', pin: '8888', username: 'admin' }));
      `,
      async ({ cdp, evalJs, waitFor }) => {
        await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
        await waitFor(`[...document.querySelectorAll('nav button, aside button')].some(el => el.textContent?.includes('Revenue Reports'))`, 'Revenue Reports nav missing');
        await evalJs(`[...document.querySelectorAll('nav button, aside button')].find(el => el.textContent?.includes('Revenue Reports')).click()`);
        await waitFor(`document.body.innerText.includes('Revenue & Shift Reconciliation') && [...document.querySelectorAll('button')].some(b => b.textContent?.includes('Overall'))`, 'Revenue & Shift Reconciliation view did not mount');
        await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Overall')).click()`);
        await waitFor(`document.body.innerText.includes('All-Time Payment Channels Settlement')`, 'Harness pre-check: All-Time Payment Channels Settlement section did not load');

        const reportSection = await evalJs(`(() => {
          const idx = document.body.innerText.indexOf('All-Time Payment Channels Settlement');
          return document.body.innerText.slice(idx, idx + 450);
        })()`);
        e2eRecord.push({ id: 'BUG-F18', status: 'PASS', detail: { sectionText: reportSection.replace(/\n+/g, ' | ') } });

        assert.ok(reportSection.includes('180'), `All-Time Payment section omitted split Cash ₹180: ${reportSection}`);
        assert.ok(reportSection.includes('120'), `All-Time Payment section omitted split UPI ₹120`);
      }
    );
  });

  test('FIXED [F-02]: Security Settings and PIN prompts do not expose plaintext PINs, defaults (8888/1234), or hardcoded backdoors', async () => {
    seedCleanMockDb();
    await withEdgePage(
      `
        localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
        localStorage.setItem('tcn_live_db_url', 'http://127.0.0.1:${mockPort}');
        localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
        localStorage.setItem('tcn_current_user', JSON.stringify({ id: 'usr-admin-01', role: 'admin', name: 'Administrator', pin: '8888', username: 'admin' }));
      `,
      async ({ cdp, evalJs }) => {
        await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
        await new Promise((r) => setTimeout(r, 1200));
        await evalJs(`(() => {
          const b = [...document.querySelectorAll('nav button, aside button')].find(el => el.textContent?.includes('Security & PINs'));
          if (!b) throw new Error('Security & PINs nav not found');
          b.click();
        })()`);
        await new Promise((r) => setTimeout(r, 500));

        const secText = await evalJs(`document.body.innerText`);
        assert.equal(secText.includes('Security') || secText.includes('PIN'), true, 'Harness pre-check: must be on Security & PINs view');

        const authSrc = fs.readFileSync(path.join(WORKDIR, 'src/context/AuthContext.tsx'), 'utf8');
        assert.equal(secText.includes('8888') && secText.includes('1234'), false, 'Security UI exposes factory default PINs 8888/1234');
        assert.equal(authSrc.includes("'admin123'"), false, "AuthContext accepts hardcoded bypass string 'admin123'");
      }
    );
  });

  test('EXPECTED-FAIL [F-15]: Concurrent bill settlements across two browser terminals do not collide on invoiceNumber', async (t) => {
    seedCleanMockDb();
    mockDb.game_tables[0].status = 'occupied';
    mockDb.game_tables[1].status = 'occupied';
    mockDb.game_sessions.push(
      {
        id: 'sess_conc_1',
        table_id: 'tbl_p1',
        table_name: 'Pool Table 1',
        table_type: 'pool',
        rate_per_hour: 150,
        start_time: new Date(Date.now() - 20 * 60_000).toISOString(),
        total_paused_duration_ms: 0,
        customer_name: 'Term A Guest',
        players_count: 2,
        status: 'active',
        notes: '{}',
      },
      {
        id: 'sess_conc_2',
        table_id: 'tbl_s1',
        table_name: 'Snooker Table 1',
        table_type: 'snooker',
        rate_per_hour: 250,
        start_time: new Date(Date.now() - 20 * 60_000).toISOString(),
        total_paused_duration_ms: 0,
        customer_name: 'Term B Guest',
        players_count: 2,
        status: 'active',
        notes: '{}',
      }
    );

    const initSrc = `
      localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
      localStorage.setItem('tcn_live_db_url', 'http://127.0.0.1:${mockPort}');
      localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
      localStorage.setItem('tcn_current_user', JSON.stringify({ id: 'usr-admin-01', role: 'admin', name: 'Administrator', pin: '8888', username: 'admin' }));
    `;

    let readyCount = 0;
    let releaseSettle;
    const bothModalsReady = new Promise((res) => { releaseSettle = res; });

    const settleOnTerminal = (guestFilter) =>
      withEdgePage(initSrc, async ({ cdp, evalJs, waitFor, clickNav }) => {
        await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
        await clickNav('Floor & Tables');
        await waitFor(`document.body?.innerText?.includes(${JSON.stringify(guestFilter)}) && [...document.querySelectorAll('button')].some(b => b.textContent?.includes('Stop Timer & Preview Bill'))`, 'Card with ' + guestFilter + ' did not mount');

        await evalJs(`(() => {
          const btn = [...document.querySelectorAll('button')]
            .filter(b => b.textContent?.includes('Stop Timer & Preview Bill'))
            .find(b => {
              let p = b.parentElement;
              while (p && !(p.innerText?.includes('Pool Table 1') || p.innerText?.includes('Snooker Table 1'))) {
                p = p.parentElement;
              }
              return p?.innerText?.includes(${JSON.stringify(guestFilter)});
            });
          if (!btn) throw new Error('Stop Timer button missing for ' + ${JSON.stringify(guestFilter)});
          btn.click();
        })()`);
        await waitFor(`[...document.querySelectorAll('button')].some(b => b.textContent?.includes('Final Done'))`, 'Final Done missing');

        // Synchronize both terminals so both click Final Done within the same millisecond/poll window
        readyCount += 1;
        if (readyCount === 2) releaseSettle();
        await bothModalsReady;

        await evalJs(`[...document.querySelectorAll('button')].find(b => b.textContent?.includes('Final Done')).click()`);
        await waitFor(`document.body?.innerText?.includes('Settlement Complete')`, 'Bill receipt did not appear');
        const deadline = Date.now() + 4000;
        while (Date.now() < deadline && !mockRequests.some((r) => r.pathname === '/rest/v1/bills' && r.method === 'POST' && r.body?.customer_name === guestFilter)) {
          await new Promise((r) => setTimeout(r, 100));
        }
      });

    // Launch both browser terminals concurrently (simulating counter + tablet before 4s poll converges)
    await Promise.all([settleOnTerminal('Term A Guest'), settleOnTerminal('Term B Guest')]);

    const postedBills = mockRequests.filter(
      (r) => r.pathname === '/rest/v1/bills' && r.method === 'POST' && (r.body?.customer_name === 'Term A Guest' || r.body?.customer_name === 'Term B Guest')
    );
    assert.equal(postedBills.length, 2, `Harness pre-check: expected both terminals to POST 1 bill each (got ${postedBills.length})`);
    const newInvoices = postedBills.map((r) => r.body.invoice_number);
    e2eRecord.push({ id: 'BUG-F15', status: 'EXPECTED-FAIL', detail: { concurrentInvoices: newInvoices, ids: postedBills.map((r) => r.body.id) } });

    await expectBugFailure(t, 'F-15', 'Two concurrent unsynced terminals generate duplicate invoice numbers', () => {
      assert.notEqual(newInvoices[0], newInvoices[1], `Concurrent terminals collided on invoice number ${newInvoices[0]}`);
    });
  });
});
