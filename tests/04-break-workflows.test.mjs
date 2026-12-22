import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadTsModule } from './_helpers/ts-bundle.mjs';

const cleanups = [];
after(() => {
  for (const fn of cleanups) fn();
});

describe('BREAK – The Snook Cafe Domain & Workflow Verification (Tests 1-14)', async () => {
  const domainMod = await loadTsModule('src/utils/domainEngine.ts');
  cleanups.push(domainMod.cleanup);
  const tablesDataMod = await loadTsModule('src/data/initialTables.ts');
  cleanups.push(tablesDataMod.cleanup);
  const menuDataMod = await loadTsModule('src/data/initialMenu.ts');
  cleanups.push(menuDataMod.cleanup);
  const timerMod = await loadTsModule('src/utils/timer.ts');
  cleanups.push(timerMod.cleanup);
  const fmtMod = await loadTsModule('src/utils/formatters.ts');
  cleanups.push(fmtMod.cleanup);
  const receiptTypesMod = await loadTsModule('src/types/receipt.types.ts');
  cleanups.push(receiptTypesMod.cleanup);
  const tableAreaMod = await loadTsModule('src/utils/tableArea.ts');
  cleanups.push(tableAreaMod.cleanup);

  test('B-01: Venue has exactly 6 tables (3 Pool and 3 Snooker)', () => {
    const tables = tablesDataMod.mod.INITIAL_TABLES;
    assert.equal(tables.length, 6);
    assert.equal(tables.filter((t) => t.type === 'pool').length, 3);
    assert.equal(tables.filter((t) => t.type === 'snooker').length, 3);
  });

  test('B-02: Auto table allocation selects first free table of requested type and prevents double booking', () => {
    const tables = tablesDataMod.mod.INITIAL_TABLES;
    const date = '2026-12-20';
    const existingBookings = [
      {
        id: 'bkg_1',
        bookingPin: '482910',
        tableId: 'tbl_s1',
        tableName: 'Snooker Table 1',
        tableType: 'snooker',
        customerName: 'Aarav',
        customerPhone: '9800000001',
        bookingDate: date,
        startTime: '18:00',
        endTime: '19:00',
        durationMinutes: 60,
        advanceDeposit: 0,
        playersCount: 2,
        source: 'online',
        status: 'confirmed',
        createdAt: new Date().toISOString(),
      },
    ];

    // Overlap check catches direct conflict on tbl_s1 at 18:30-19:30
    const conflict = domainMod.mod.hasBookingOverlap(existingBookings, 'tbl_s1', date, '18:30', 60);
    assert.ok(conflict, 'Expected overlap conflict on Snooker Table 1');

    // Auto-allocation skips busy tbl_s1 and assigns tbl_s2
    const auto = domainMod.mod.findAvailableTableForSlot(tables, existingBookings, 'snooker', date, '18:30', 60);
    assert.equal(auto?.id, 'tbl_s2');

    // Non-overlapping slot on tbl_s1 (19:00-20:00) is allowed
    const noConflict = domainMod.mod.hasBookingOverlap(existingBookings, 'tbl_s1', date, '19:00', 60);
    assert.equal(noConflict, null);
  });

  test('B-03: Immediate occupied table blocks overlapping booking for current window', () => {
    const busyTable = {
      ...tablesDataMod.mod.INITIAL_TABLES[0],
      status: 'occupied',
    };
    const now = new Date(2026, 11, 20, 18, 0, 0);
    const busy = domainMod.mod.isTableBusyForImmediateSlot(busyTable, '2026-12-20', '18:15', 60, now);
    assert.equal(busy, true);

    // Later slot (21:00) is not blocked by current walk-in
    const laterBusy = domainMod.mod.isTableBusyForImmediateSlot(busyTable, '2026-12-20', '21:00', 60, now);
    assert.equal(laterBusy, false);
  });

  test('B-04: Unique 6-digit Booking PIN generation avoids active collisions', () => {
    const existing = [{ id: 'b1', status: 'confirmed', bookingPin: '123456' }];
    const pin = domainMod.mod.generateUniqueBookingPin(existing);
    assert.match(pin, /^\d{6}$/);
    assert.notEqual(pin, '123456');
  });

  test('B-05: Authoritative billing calculates session + cafe + discount + tax + partial balance', () => {
    const charge = timerMod.mod.calculateSessionCharge(3600, 300, 0); // 60 mins @ ₹300/hr = ₹300
    assert.equal(charge.amount, 300);

    const totals = domainMod.mod.computeAuthoritativeBillTotals({
      tableCharge: charge.amount,
      cafeItems: [
        { price: 90, quantity: 2 }, // ₹180
        { price: 40, quantity: 1 }, // ₹40
      ],
      discountAmount: 20,
      taxPercent: 5, // 5% on (300 + 220 - 20 = 500) => ₹25
      paidAmount: 300,
    });

    assert.equal(totals.tableCharge, 300);
    assert.equal(totals.cafeCharge, 220);
    assert.equal(totals.subtotal, 520);
    assert.equal(totals.discountAmount, 20);
    assert.equal(totals.taxGstAmount, 25);
    assert.equal(totals.finalTotal, 525);
    assert.equal(totals.paidAmount, 300);
    assert.equal(totals.balanceDue, 225);
    assert.equal(totals.status, 'partial');
  });

  test('B-06: Menu items initialize with stockQuantity, purchasePrice, and minStockThreshold', () => {
    const items = menuDataMod.mod.INITIAL_MENU_ITEMS;
    assert.ok(items.length >= 6);
    for (const item of items) {
      assert.ok(typeof item.stockQuantity === 'number' && item.stockQuantity > 0);
      assert.ok(typeof item.purchasePrice === 'number' && item.purchasePrice > 0);
      assert.ok(typeof item.minStockThreshold === 'number' && item.minStockThreshold > 0);
    }
  });

  test('B-07: WhatsApp bill share URL formats BREAK invoice cleanly', () => {
    const bill = {
      id: 'bill_1',
      invoiceNumber: 'BRK-2026-1045',
      customerName: 'Rohan Mehta',
      customerPhone: '9822014820',
      tableName: 'Snooker Table 1',
      items: [
        { id: '1', type: 'table_time', title: 'Snooker Table 1 (60 mins)', quantity: 1, unitPrice: 300, totalPrice: 300 },
        { id: '2', type: 'cafe_item', title: 'Frappe Cold Coffee', quantity: 2, unitPrice: 90, totalPrice: 180 },
      ],
      tableCharge: 300,
      cafeCharge: 180,
      subtotal: 480,
      discountAmount: 0,
      taxGstAmount: 0,
      finalTotal: 480,
      status: 'settled',
      paymentMethod: 'upi',
      createdAt: '2026-12-20T12:00:00.000Z',
      settledAt: '2026-12-20T13:00:00.000Z',
      settledByStaff: 'Steward',
    };

    const url = domainMod.mod.buildWhatsAppBillUrl(bill, receiptTypesMod.mod.DEFAULT_RECEIPT_CONFIG);
    assert.ok(url.startsWith('https://wa.me/919822014820?text='));
    const decoded = decodeURIComponent(url.split('?text=')[1]);
    assert.ok(decoded.includes('BREAK'));
    assert.ok(decoded.includes('BRK-2026-1045'));
    assert.ok(decoded.includes('Frappe Cold Coffee'));
  });

  test('B-08: Area-based rates (AC Pool ₹180/hr, Non-AC Pool ₹150/hr, Snooker ₹250/hr), overtime & extra player surcharge (>4 players)', () => {
    const tables = tablesDataMod.mod.INITIAL_TABLES;
    const acPools = tables.filter((t) => t.type === 'pool' && tableAreaMod.mod.getTableArea(t) === 'ac');
    const nonAcPools = tables.filter((t) => t.type === 'pool' && tableAreaMod.mod.getTableArea(t) === 'non_ac');
    assert.ok(acPools.length >= 1);
    assert.ok(nonAcPools.length >= 1);
    for (const pool of acPools) {
      assert.equal(pool.ratePerHour, 180);
      assert.equal(pool.ratePerMinute, 3);
    }
    for (const pool of nonAcPools) {
      assert.equal(pool.ratePerHour, 150);
      assert.equal(pool.ratePerMinute, 2.5);
    }
    for (const snooker of tables.filter((t) => t.type === 'snooker')) {
      assert.equal(snooker.ratePerHour, 250);
      assert.equal(snooker.ratePerMinute, 4.17);
      assert.equal(tableAreaMod.mod.getTableArea(snooker), 'ac');
    }

    // Serial sorting: adding P4 (pool) places it after P3 and before S1; adding S4 (snooker) places it after S3
    const withAdded = tableAreaMod.mod.sortTablesSerially([
      ...tables,
      { id: 't_s4', name: 'Snooker Table 4', shortCode: 'S4', type: 'snooker', area: 'ac', size: '12 ft', clothColor: 'Green', ratePerHour: 250, minMinutes: 0, status: 'available' },
      { id: 't_p4', name: 'Pool Table 4', shortCode: 'P4', type: 'pool', area: 'ac', size: '8 ft', clothColor: 'Green', ratePerHour: 180, minMinutes: 0, status: 'available' },
    ]);
    assert.deepEqual(
      withAdded.map((t) => t.shortCode),
      ['P1', 'P2', 'P3', 'P4', 'S1', 'S2', 'S3', 'S4']
    );

    // Pool: 1h slot + 10 mins overtime = 70 mins @ ₹3/min = ₹210
    const poolOvertime = timerMod.mod.calculateSessionCharge(70 * 60, 180, 0, 3);
    assert.equal(poolOvertime.amount, 210);
    const poolOt = timerMod.mod.calculateOvertimeBreakdown(70, 60, 180, 3);
    assert.equal(poolOt.overtimeMinutes, 10);
    assert.equal(poolOt.overtimeCharge, 30);

    // Snooker: 1h = ₹250, 72 mins (12m OT) = ₹300
    const snooker1h = timerMod.mod.calculateSessionCharge(60 * 60, 250, 0, 4.17);
    assert.equal(snooker1h.amount, 250);
    const snookerOt = timerMod.mod.calculateOvertimeBreakdown(72, 60, 250, 4.17);
    assert.equal(snookerOt.overtimeMinutes, 12);
    assert.equal(snookerOt.overtimeCharge, 50);

    // Extra players: up to 4 = ₹0, 5 players = ₹30, 6 players = ₹60
    assert.deepEqual(timerMod.mod.calculateExtraPlayerCharge(4), { extraPlayers: 0, extraPlayerFee: 0 });
    assert.deepEqual(timerMod.mod.calculateExtraPlayerCharge(5), { extraPlayers: 1, extraPlayerFee: 30 });
    assert.deepEqual(timerMod.mod.calculateExtraPlayerCharge(6), { extraPlayers: 2, extraPlayerFee: 60 });
  });
});
