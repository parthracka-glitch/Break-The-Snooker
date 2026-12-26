import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadTsModule, installBrowserStubs, expectBugFailure, WORKDIR } from './_helpers/ts-bundle.mjs';

const cleanups = [];
after(() => {
  for (const fn of cleanups) fn();
});

describe('Phase 3.1: Characterization Tests (Core Working Logic)', async () => {
  const timerMod = await loadTsModule('src/utils/timer.ts');
  cleanups.push(timerMod.cleanup);
  const fmtMod = await loadTsModule('src/utils/formatters.ts');
  cleanups.push(fmtMod.cleanup);
  const printMod = await loadTsModule('src/utils/printReceipt.ts');
  cleanups.push(printMod.cleanup);
  const exportMod = await loadTsModule('src/utils/exportBookings.ts');
  cleanups.push(exportMod.cleanup);

  test('CHAR-01: calculateElapsedSeconds subtracts finalized pauses and active pause duration', () => {
    const start = new Date(Date.now() - 3600_000).toISOString(); // 60m ago
    const pausedAt = new Date(Date.now() - 600_000).toISOString(); // paused 10m ago
    const secs = timerMod.mod.calculateElapsedSeconds({
      id: 's1',
      tableId: 't1',
      tableName: 'Pool 1',
      tableType: 'pool',
      ratePerHour: 150,
      startTime: start,
      pausedAt,
      totalPausedDurationMs: 300_000, // extra 5m previously paused
      primaryCustomerName: 'Test',
      playersCount: 2,
      playerNames: ['Test'],
      status: 'paused',
    });
    // Expect ~45 minutes = 2700s (allow +/-2s clock tick tolerance)
    assert.ok(secs >= 2698 && secs <= 2702, `Expected ~2700s, got ${secs}`);
  });

  test('CHAR-02: calculateElapsedSeconds clamps negative clock skew to 0', () => {
    const future = new Date(Date.now() + 120_000).toISOString();
    const secs = timerMod.mod.calculateElapsedSeconds({
      id: 's2',
      tableId: 't1',
      tableName: 'Pool 1',
      tableType: 'pool',
      ratePerHour: 150,
      startTime: future,
      totalPausedDurationMs: 0,
      primaryCustomerName: 'Test',
      playersCount: 1,
      playerNames: ['Test'],
      status: 'active',
    });
    assert.equal(secs, 0);
  });

  test('CHAR-03: calculateSessionCharge applies minMinutes floor and nearest-rupee rounding', () => {
    const underMin = timerMod.mod.calculateSessionCharge(1200, 150, 60); // 20 mins with 60m min
    assert.equal(underMin.billedMinutes, 60);
    assert.equal(underMin.ratePerMinute, 2.5);
    assert.equal(underMin.amount, 150);

    const exact45 = timerMod.mod.calculateSessionCharge(45 * 60, 150, 0); // 45 * 2.5 = 112.5 -> 113
    assert.equal(exact45.billedMinutes, 45);
    assert.equal(exact45.amount, 113);
  });

  test('CHAR-04: formatters formatINR, formatDurationHMS, getLocalDateString behave consistently', () => {
    assert.match(fmtMod.mod.formatINR(1450), /1,450/);
    assert.equal(fmtMod.mod.formatINR(Number.NaN), '₹ 0');
    assert.equal(fmtMod.mod.formatDurationHMS(3665), '01:01:05');
    assert.equal(fmtMod.mod.formatDurationHMS(-5), '00:00');
    assert.equal(fmtMod.mod.getLocalDateString('2026-11-24'), '2026-11-24');
    assert.equal(fmtMod.mod.getLocalDateString('not-a-date'), '');
  });

  test('CHAR-05: buildReceiptHtml escapes HTML special characters in customer and item fields (XSS defense)', () => {
    const stubs = installBrowserStubs();
    try {
      const html = printMod.mod.buildReceiptHtml(
        {
          id: 'b1',
          invoiceNumber: 'TCN-<script>1</script>',
          customerName: '<img src=x onerror=alert(1)>',
          customerPhone: '9000000001',
          tableName: 'Pool "VIP"',
          items: [
            {
              id: 'i1',
              type: 'cafe_item',
              title: '<b>Tea</b>',
              subtitle: 'a & b',
              quantity: 1,
              unitPrice: 20,
              totalPrice: 20,
            },
          ],
          tableCharge: 0,
          cafeCharge: 20,
          subtotal: 20,
          discountAmount: 0,
          taxGstAmount: 0,
          finalTotal: 20,
          status: 'settled',
          paymentMethod: 'cash',
          createdAt: '2026-11-24T12:00:00.000Z',
          settledAt: '2026-11-24T12:00:00.000Z',
          settledByStaff: 'Staff',
        },
        { venueName: 'TCN & Sons', qrImageUrl: '' }
      );
      assert.equal(html.includes('<script>1</script>'), false);
      assert.equal(html.includes('<img src=x'), false);
      assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
      assert.ok(html.includes('TCN &amp; Sons'));
    } finally {
      stubs.restore();
    }
  });

  test('CHAR-06: exportBookingsToCSV writes UTF-8 BOM and RFC-4180 quoted rows', async () => {
    const stubs = installBrowserStubs();
    try {
      exportMod.mod.exportBookingsToCSV([
        {
          id: 'bkg_1',
          tableId: 'tbl_p1',
          tableName: 'Pool Table 1',
          customerName: 'Alex "Cue"',
          customerPhone: '9000000001',
          bookingDate: '2026-11-24',
          startTime: '19:00',
          durationMinutes: 60,
          advanceDeposit: 100,
          playersCount: 2,
          status: 'confirmed',
          notes: 'Line1',
          createdAt: '2026-11-24T10:00:00.000Z',
        },
      ]);
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(stubs.downloads.length, 1);
      assert.equal(stubs.downloads[0].hasUtf8Bom, true);
      assert.ok(stubs.downloads[0].content.includes('"Alex ""Cue"""'));
    } finally {
      stubs.restore();
    }
  });
});

describe('Phase 3.2: Known Bug Reproductions (Expected-Fail Static/Client Suite)', async () => {
  const exportMod = await loadTsModule('src/utils/exportBookings.ts');
  cleanups.push(exportMod.cleanup);
  const bookingsDataMod = await loadTsModule('src/data/initialBookings.ts');
  cleanups.push(bookingsDataMod.cleanup);
  const supaMod = await loadTsModule('src/services/supabaseClient.ts');
  cleanups.push(supaMod.cleanup);

  test('FIXED [F-07]: exportBookingsToCSV neutralizes spreadsheet formula injection', async () => {
    const stubs = installBrowserStubs();
    try {
      exportMod.mod.exportBookingsToCSV([
        {
          id: 'bkg_evil',
          tableId: 'tbl_p1',
          tableName: 'Pool Table 1',
          customerName: '=CMD|"/C calc"!A0',
          customerPhone: '+919999999999',
          bookingDate: '2026-11-24',
          startTime: '19:00',
          durationMinutes: 60,
          advanceDeposit: 100,
          playersCount: 2,
          status: 'confirmed',
          notes: '@SUM(1+1)',
          createdAt: '2026-11-24T10:00:00.000Z',
        },
      ]);
      await new Promise((r) => setTimeout(r, 20));
      const csv = stubs.downloads[0].content;
      assert.equal(csv.includes('"=CMD|'), false, 'Formula payload starting with = must be prefixed');
      assert.equal(csv.includes('"@SUM('), false, 'Formula payload starting with @ must be prefixed');
      assert.equal(csv.includes('"+91'), false, 'Formula payload starting with + must be prefixed');
      assert.ok(csv.includes('"\'=CMD|'));
      assert.ok(csv.includes('"\'@SUM('));
    } finally {
      stubs.restore();
    }
  });

  test('FIXED [F-03]: initialBookings bundle does not embed real 10-digit customer phone PII', () => {
    const records = bookingsDataMod.mod.ALL_VENUE_BOOKINGS;
    const realPhoneCount = records.filter((b) => /^[6-9]\d{9}$/.test(String(b.customerPhone || ''))).length;
    assert.equal(realPhoneCount, 0, `Found ${realPhoneCount} real Indian mobile numbers in client bundle`);
  });

  test('FIXED [F-01]: supabaseClient does not hardcode live production project credentials', () => {
    assert.equal(supaMod.mod.DEFAULT_SUPABASE_PROJECT_ID, '', 'Prod project ID must come from env');
    assert.equal(supaMod.mod.DEFAULT_SUPABASE_ANON_KEY, '', 'Prod anon key must come from env');
  });

  test('FIXED [F-04]: repo config and helper scripts contain zero hardcoded 21st_sk secrets', () => {
    const cfgPath = path.join(WORKDIR, '.agents/mcp_config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = fs.readFileSync(cfgPath, 'utf8');
      assert.equal(/21st_sk_[a-f0-9]{20,}/i.test(cfg), false, '.agents/mcp_config.json exposes API key');
    }
    const script = fs.readFileSync(path.join(WORKDIR, 'scripts/mcp-21st.cjs'), 'utf8');
    assert.equal(/21st_sk_[a-f0-9]{20,}/i.test(script), false, 'scripts/mcp-21st.cjs exposes fallback API key');
  });

  test('SAFE-01: logger redacts API tokens, JWTs, PINs, and Indian phone numbers', async () => {
    const logMod = await loadTsModule('src/utils/logger.ts');
    try {
      const masked = logMod.mod.redactSensitiveText(
        'pin=8888 phone=9876543210 token=21st_sk_abcdef1234567890 key=sb_publishable_xyz123 jwt=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig'
      );
      assert.equal(masked.includes('8888'), false);
      assert.equal(masked.includes('9876543210'), false);
      assert.equal(masked.includes('abcdef1234567890'), false);
      assert.equal(masked.includes('sb_publishable_xyz123'), false);
      assert.equal(masked.includes('eyJhbGciOiJIUzI1NiJ9'), false);
    } finally {
      logMod.cleanup();
    }
  });

  test('SAFE-02 [F-15]: generateEntityId is unique sub-ms and computeNextInvoiceNumber does not reuse deleted suffixes', async () => {
    const f = await loadTsModule('src/utils/formatters.ts');
    try {
      const ids = new Set(Array.from({ length: 50 }, () => f.mod.generateEntityId('bill')));
      assert.equal(ids.size, 50, 'Expected 50 unique sub-ms IDs');
      const next = f.mod.computeNextInvoiceNumber(
        [{ invoiceNumber: 'BRK-2026-1046' }, { invoiceNumber: 'BRK-2026-1048' }],
        2026
      );
      assert.equal(next, 'BRK-2026-1049');
    } finally {
      f.cleanup();
    }
  });
});
