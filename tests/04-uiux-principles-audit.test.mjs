import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const WORKDIR = process.cwd();
const DIST_DIR = path.join(WORKDIR, 'dist');
const REPORT_PATH = path.join(WORKDIR, 'docs', 'audit', 'tool-output', 'phase8-verification.json');
const EDGE_EXE =
  fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
    ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
    : 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const MOCK_TABLES = [
  { id: 'tbl_p1', name: 'Pool Table 1', short_code: 'P1', type: 'pool', status: 'occupied', rate_per_hour: 180, rate_per_minute: 3, min_minutes: 15, size: '8 ft English Pool', cloth_color: 'Tournament Green', current_session_id: 'sess_1', location_zone: 'Main Hall' },
  { id: 'tbl_s1', name: 'Snooker Table 1', short_code: 'S1', type: 'snooker', status: 'available', rate_per_hour: 300, rate_per_minute: 5, min_minutes: 30, size: '12 ft Riley', cloth_color: 'Strachan 6811', current_session_id: null, location_zone: 'Snooker Hall' },
];
const MOCK_SESSIONS = [
  { id: 'sess_1', table_id: 'tbl_p1', table_name: 'Pool Table 1', table_type: 'pool', rate_per_hour: 180, start_time: new Date(Date.now() - 25 * 60_000).toISOString(), total_paused_duration_ms: 0, customer_name: 'Audit Player', customer_phone: '9822000001', players_count: 2, status: 'active', notes: '{}' },
];
const MOCK_BOOKINGS = [
  { id: 'bk_1', table_id: 'tbl_s1', table_name: 'Snooker Table 1', customer_name: 'Tournament Guest', customer_phone: '9822000002', booking_date: new Date().toISOString().slice(0, 10), start_time: '19:30', duration_minutes: 60, advance_deposit: 100, players_count: 2, status: 'confirmed', notes: 'Audit fixture' },
];
const MOCK_CUSTOMERS = [
  { id: 'cust_1', name: 'Audit Member', phone: '9822000001', email: 'member@example.invalid', tier: 'gold', wallet_balance: 750, total_visits: 6, total_spent: 1800, preferred_game: 'snooker', notes: 'VIP cue' },
];
const MOCK_BILLS = [
  {
    id: 'bill_1', invoice_number: 'TCN-2026-1001', session_id: 'sess_0', table_id: 'tbl_s1', table_name: 'Snooker Table 1',
    customer_name: 'Audit Member', customer_phone: '9822000001', table_charge: 300, cafe_charge: 120, subtotal: 420,
    discount_amount: 0, discount_reason: JSON.stringify({ items: [{ id: 'li_1', type: 'table_time', title: 'Snooker Table 1', quantity: 1, unitPrice: 300, total: 300 }], isDeleted: false }),
    tax_gst_amount: 0, final_total: 420, payment_method: 'upi', status: 'settled', created_at: new Date().toISOString(), settled_at: new Date().toISOString(), settled_by: 'Admin',
  },
];
const MOCK_ORDERS = [
  { id: 'ord_1', order_number: 'KOT-101', destination: 'table', table_id: 'tbl_p1', table_name: 'Pool Table 1', customer_name: 'Audit Player', items: JSON.stringify({ items: [{ name: 'Redbull', quantity: 1, price: 125 }] }), subtotal: 125, status: 'pending', is_billed: false, created_at: new Date().toISOString() },
];

function startMockSupabase() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
      const urlPath = (req.url || '/').split('?')[0];
      res.setHeader('Content-Type', 'application/json');
      if (urlPath === '/rest/v1/game_tables') return res.end(JSON.stringify(MOCK_TABLES));
      if (urlPath === '/rest/v1/game_sessions') return res.end(JSON.stringify(MOCK_SESSIONS));
      if (urlPath === '/rest/v1/bookings') return res.end(JSON.stringify(MOCK_BOOKINGS));
      if (urlPath === '/rest/v1/customers') return res.end(JSON.stringify(MOCK_CUSTOMERS));
      if (urlPath === '/rest/v1/bills') return res.end(JSON.stringify(MOCK_BILLS));
      if (urlPath === '/rest/v1/orders') return res.end(JSON.stringify(MOCK_ORDERS));
      res.end(JSON.stringify([]));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

function startStaticServer() {
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(DIST_DIR, 'index.html');
      res.setHeader('Content-Type', mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function runCdpSession(initScript, fn) {
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tcn-ui-audit-'));
  const port = 9420 + Math.floor(Math.random() * 200);
  const proc = spawn(
    EDGE_EXE,
    ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profileDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'],
    { stdio: 'ignore' }
  );

  let ws;
  const pageErrors = [];
  const consoleErrors = [];
  const externalBlocked = [];

  try {
    let wsUrl = null;
    for (let i = 0; i < 60; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`);
        const pages = await res.json();
        const page = pages.find((x) => x.type === 'page');
        if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.ok(wsUrl, 'Edge CDP failed to connect');

    ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });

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
          // Fulfill external fonts cleanly or fail safely so third-party offline fonts don't noise console
          if (h === 'fonts.googleapis.com' || h === 'fonts.gstatic.com') {
            cdp('Fetch.fulfillRequest', {
              requestId: d.params.requestId,
              responseCode: 200,
              responseHeaders: [{ name: 'Content-Type', value: 'text/css' }],
              body: Buffer.from('').toString('base64'),
            }).catch(() => {});
          } else {
            cdp('Fetch.failRequest', { requestId: d.params.requestId, errorReason: 'Aborted' }).catch(() => {});
          }
        }
      } else if (d.method === 'Runtime.exceptionThrown') {
        pageErrors.push(d.params.exceptionDetails?.exception?.description || d.params.exceptionDetails?.text || 'exception');
      } else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') {
        const text = (d.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(text);
      }
    });

    await cdp('Page.enable');
    await cdp('Runtime.enable');
    await cdp('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    if (initScript) {
      await cdp('Page.addScriptToEvaluateOnNewDocument', { source: initScript });
    }

    const evalJs = async (expression) => {
      const r = await cdp('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result?.value;
    };

    const waitFor = async (expr, errMsg, timeoutMs = 10000) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        if (await evalJs(`return Boolean(${expr})`)) return;
        await new Promise((r) => setTimeout(r, 150));
      }
      const bodyPreview = await evalJs(`return (document.body?.innerText || '').slice(0, 300)`);
      throw new Error(`${errMsg} | body=${JSON.stringify(bodyPreview)} | pageErrors=${JSON.stringify(pageErrors)}`);
    };

    return await fn({ cdp, evalJs, waitFor, pageErrors, consoleErrors, externalBlocked });
  } finally {
    try { ws?.close(); } catch {}
    try { proc.kill('SIGKILL'); } catch {}
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  }
}

test('Phase 8 UI/UX 45-Principle Audit across Desktop (1440px), Mobile (390px), Zoom, and A11y', async () => {
  assert.ok(fs.existsSync(DIST_DIR), 'dist/ missing — run npm run build before UI audit');
  const mockSrv = await startMockSupabase();
  const staticSrv = await startStaticServer();
  const mockPort = mockSrv.address().port;
  const appPort = staticSrv.address().port;

  const initAuthScript = `
    localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
    localStorage.setItem('tcn_live_db_url', 'http://127.0.0.1:${mockPort}');
    localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
    localStorage.setItem('tcn_current_user', JSON.stringify({ id: 'usr-admin-01', role: 'admin', name: 'Administrator', pin: '8888', username: 'admin' }));
  `;

  try {
    const auditReport = await runCdpSession(initAuthScript, async ({ cdp, evalJs, waitFor, pageErrors, consoleErrors }) => {
      const tabs = [
        'Dashboard', 'Floor & Tables', 'Bookings', 'Café POS', 'Kitchen KOT',
        'Billing & History', 'Revenue Reports', 'Customers & VIP',
        'Table Studio', 'Menu Studio', 'Receipt Template', 'Cloud Database', 'Security & PINs',
      ];

      const collectMetrics = async (label) => {
        return evalJs(`
          const docEl = document.documentElement;
          const bodyOverflow = docEl.scrollWidth > docEl.clientWidth + 1;
          const imgs = [...document.querySelectorAll('img')];
          for (const img of imgs) {
            img.scrollIntoView();
          }
          const imgDeadline = Date.now() + 2000;
          while (Date.now() < imgDeadline && imgs.some((img) => !img.complete || img.naturalWidth === 0)) {
            await new Promise((r) => setTimeout(r, 80));
          }
          const brokenImages = imgs.filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.src);
          const unlabeledInputs = [...document.querySelectorAll('input, select, textarea')]
            .filter((el) => el.offsetParent !== null)
            .filter((el) => {
              const hasAria = Boolean(el.getAttribute('aria-label') || el.getAttribute('aria-labelledby'));
              const id = el.getAttribute('id');
              const hasLabel = Boolean(id && document.querySelector('label[for="' + CSS.escape(id) + '"]')) || Boolean(el.closest('label'));
              return !hasAria && !hasLabel;
            })
            .map((el) => el.tagName + ':' + (el.getAttribute('placeholder') || el.getAttribute('type') || 'unknown'));
          const smallTargets = [...document.querySelectorAll('button, a, select, input:not([type="checkbox"]):not([type="radio"])')]
            .filter((el) => el.offsetParent !== null)
            .map((el) => {
              const r = el.getBoundingClientRect();
              return { tag: el.tagName, text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 32), width: Math.round(r.width), height: Math.round(r.height) };
            })
            .filter((x) => x.width > 0 && x.height > 0 && x.height < 40);
          const visBtns = [...document.querySelectorAll('button')]
            .filter((b) => b.offsetParent !== null)
            .map((b) => {
              let r = b.getBoundingClientRect();
              const scroller = b.closest('nav[aria-label="Workspace Sections"], main');
              if (scroller) {
                const sr = scroller.getBoundingClientRect();
                r = { left: Math.max(r.left, sr.left), right: Math.min(r.right, sr.right), top: Math.max(r.top, sr.top), bottom: Math.min(r.bottom, sr.bottom), width: Math.max(0, Math.min(r.right, sr.right) - Math.max(r.left, sr.left)), height: Math.max(0, Math.min(r.bottom, sr.bottom) - Math.max(r.top, sr.top)) };
              }
              return { el: b, rect: r, layer: b.closest('[role="dialog"]') ? 'modal' : b.closest('nav[aria-label="Mobile Bottom Navigation"], header') ? 'chrome' : 'page', text: (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 32) };
            })
            .filter((x) => x.rect.width > 0 && x.rect.height > 0);
          const clippedButtons = visBtns
            .filter((x) => x.el.scrollWidth > x.el.clientWidth + 2)
            .map((x) => ({ text: x.text, scrollWidth: x.el.scrollWidth, clientWidth: x.el.clientWidth }));
          const overlappingButtons = [];
          for (let i = 0; i < visBtns.length; i++) {
            for (let j = i + 1; j < visBtns.length; j++) {
              if (visBtns[i].layer !== visBtns[j].layer) continue;
              const a = visBtns[i].rect, b = visBtns[j].rect;
              const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
              const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
              if (overlapX > 2 && overlapY > 2) {
                overlappingButtons.push({ a: visBtns[i].text, b: visBtns[j].text, overlapX: Math.round(overlapX), overlapY: Math.round(overlapY) });
              }
            }
          }
          return { label: ${JSON.stringify(label)}, bodyOverflow, scrollWidth: docEl.scrollWidth, clientWidth: docEl.clientWidth, imageCount: imgs.length, brokenImages, unlabeledInputs, smallTargetsCount: smallTargets.length, smallTargets: smallTargets.slice(0, 5), clippedButtons, overlappingButtons };
        `);
      };

      const desktop = [];
      const mobile = [];

      // 1. Desktop 1440x900 pass across all 13 sections + meta + modal focus/a11y check
      await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
      await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
      await waitFor(`[...document.querySelectorAll('aside button')].some((b) => b.textContent?.includes('Dashboard'))`, 'Desktop sidebar Dashboard nav did not mount');

      const metaCheck = await evalJs(`
        const vp = document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
        const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content') || '';
        const ogImage = document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
        const footerText = document.querySelector('footer')?.innerText || '';
        return { viewportAllowsZoom: !vp.includes('user-scalable=no') && !vp.includes('maximum-scale=1'), hasOgTitle: Boolean(ogTitle), hasOgImage: Boolean(ogImage), hasFooterContact: footerText.includes('The Cue Nation') };
      `);

      for (const tab of tabs) {
        await evalJs(`
          const btn = [...document.querySelectorAll('aside button')].find((b) => b.textContent?.includes(${JSON.stringify(tab)}));
          if (!btn) throw new Error('Desktop nav missing: ' + ${JSON.stringify(tab)});
          btn.click();
        `);
        await new Promise((r) => setTimeout(r, 300));
        desktop.push(await collectMetrics(tab));
      }

      // Check Modal ARIA dialog attributes & unlabeled inputs inside "New Reservation" modal on Bookings
      await evalJs(`[...document.querySelectorAll('aside button')].find((b) => b.textContent?.includes('Bookings'))?.click()`);
      await waitFor(`[...document.querySelectorAll('button')].some((b) => b.textContent?.includes('New Reservation'))`, 'Bookings New Reservation button missing');
      await evalJs(`[...document.querySelectorAll('button')].find((b) => b.textContent?.includes('New Reservation'))?.click()`);
      await waitFor(`Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'))`, 'Modal ARIA dialog did not mount');
      const modalCheck = await evalJs(`
        const dlg = document.querySelector('[role="dialog"][aria-modal="true"]');
        const labeledBy = dlg?.getAttribute('aria-labelledby');
        const headingText = labeledBy ? document.getElementById(labeledBy)?.textContent?.trim() : '';
        const modalUnlabeled = dlg ? [...dlg.querySelectorAll('input, select, textarea')].filter((el) => {
          const hasAria = Boolean(el.getAttribute('aria-label') || el.getAttribute('aria-labelledby'));
          const id = el.getAttribute('id');
          return !hasAria && !(id && document.querySelector('label[for="' + CSS.escape(id) + '"]')) && !el.closest('label');
        }).length : -1;
        return { hasDialogRole: Boolean(dlg), headingText, modalUnlabeled };
      `);
      await evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
      await new Promise((r) => setTimeout(r, 150));

      // 2. Reduced motion CSS check
      await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      const reducedMotionCheck = await evalJs(`
        const animDur = getComputedStyle(document.body).animationDuration;
        const transDur = getComputedStyle(document.body).transitionDuration;
        return { animDur, transDur };
      `);
      await cdp('Emulation.setEmulatedMedia', { features: [] });

      // 3. True Browser 200% Zoom on Desktop 1440x900 (720x450 CSS viewport @ 2x DPR)
      await evalJs(`[...document.querySelectorAll('aside button')].find((b) => b.textContent?.includes('Floor & Tables'))?.click()`);
      await new Promise((r) => setTimeout(r, 250));
      await cdp('Emulation.setDeviceMetricsOverride', { width: 720, height: 450, deviceScaleFactor: 2, mobile: false });
      await new Promise((r) => setTimeout(r, 250));
      const zoomCheck = await collectMetrics('Zoom-200pct');
      await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

      // 4. Mobile 390x844 pass across primary tabs
      await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      await evalJs(`[...document.querySelectorAll('nav[aria-label="Mobile Bottom Navigation"] button')][0]?.click()`);
      await new Promise((r) => setTimeout(r, 300));
      for (const tab of ['Dashboard', 'Floor & Tables', 'Bookings', 'Café POS', 'Kitchen KOT', 'Revenue Reports', 'Security & PINs']) {
        await evalJs(`
          const btn = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(${JSON.stringify(tab)}));
          btn?.click();
        `);
        await new Promise((r) => setTimeout(r, 280));
        mobile.push(await collectMetrics(tab));
      }

      return { metaCheck, modalCheck, reducedMotionCheck, zoomCheck, desktop, mobile, pageErrors, consoleErrors };
    });

    // Also inspect LoginScreen separately at 390px
    const loginAudit = await runCdpSession(null, async ({ cdp, evalJs, waitFor, pageErrors, consoleErrors }) => {
      await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      await cdp('Page.navigate', { url: `http://127.0.0.1:${appPort}/` });
      await waitFor(`[...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === '1')`, 'Login keypad did not mount');
      const loginMetrics = await evalJs(`return ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        hasKeypad: [...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === '1'),
        minButtonHeight: Math.min(...[...document.querySelectorAll('button')].map((b) => b.getBoundingClientRect().height)),
      })`);
      return { loginMetrics, pageErrors, consoleErrors };
    });

    const fullReport = { generatedAt: new Date().toISOString(), loginAudit, ...auditReport };
    fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
    fs.writeFileSync(REPORT_PATH, JSON.stringify(fullReport, null, 2));

    // Hard verification assertions across every viewport & route
    assert.equal(fullReport.pageErrors.length, 0, `Page exceptions detected: ${JSON.stringify(fullReport.pageErrors)}`);
    assert.equal(fullReport.consoleErrors.length, 0, `Console errors detected: ${JSON.stringify(fullReport.consoleErrors)}`);
    assert.equal(loginAudit.pageErrors.length, 0, 'LoginScreen threw page error');
    assert.equal(loginAudit.consoleErrors.length, 0, 'LoginScreen logged console errors');
    assert.equal(loginAudit.loginMetrics.overflow, false, 'LoginScreen overflowed at 390px');
    assert.ok(loginAudit.loginMetrics.minButtonHeight >= 44, `LoginScreen button < 44px: ${loginAudit.loginMetrics.minButtonHeight}`);
    assert.equal(fullReport.metaCheck.viewportAllowsZoom, true, 'Pinch-zoom blocked');
    assert.equal(fullReport.metaCheck.hasOgTitle, true, 'Missing og:title');
    assert.equal(fullReport.metaCheck.hasOgImage, true, 'Missing og:image');
    assert.equal(fullReport.metaCheck.hasFooterContact, true, 'Footer venue details missing');
    assert.equal(fullReport.modalCheck.hasDialogRole, true, 'Modal missing role=dialog aria-modal=true');
    assert.equal(fullReport.modalCheck.modalUnlabeled, 0, 'Unlabeled inputs inside New Booking modal');

    for (const r of [...fullReport.desktop, ...fullReport.mobile, fullReport.zoomCheck]) {
      assert.equal(r.bodyOverflow, false, `Horizontal overflow on ${r.label}: ${r.scrollWidth} > ${r.clientWidth}`);
      assert.deepEqual(r.brokenImages, [], `Broken images on ${r.label}: ${r.brokenImages}`);
      assert.deepEqual(r.unlabeledInputs, [], `Unlabeled controls on ${r.label}: ${r.unlabeledInputs}`);
      assert.equal(r.smallTargetsCount, 0, `Controls < 40px on ${r.label}: ${JSON.stringify(r.smallTargets)}`);
      assert.deepEqual(r.clippedButtons, [], `Clipped/overflowing buttons on ${r.label}: ${JSON.stringify(r.clippedButtons)}`);
      assert.deepEqual(r.overlappingButtons, [], `Overlapping buttons on ${r.label}: ${JSON.stringify(r.overlappingButtons)}`);
    }
  } finally {
    mockSrv.close();
    staticSrv.close();
  }
});
