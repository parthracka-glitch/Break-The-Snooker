import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { loadTsModule, installBrowserStubs, expectBugFailure } from './_helpers/ts-bundle.mjs';

let mockServer;
let mockPort;
let mockState;
let requestLog;
let forceErrorRule = null;
let stubs;
let dbMod;
const trackedIntervals = new Set();
const origSetInterval = globalThis.setInterval;
globalThis.setInterval = (...args) => {
  const id = origSetInterval(...args);
  trackedIntervals.add(id);
  return id;
};

function resetMockState() {
  forceErrorRule = null;
  requestLog = [];
  mockState = {
    game_tables: [
      {
        id: 'tbl_p1',
        name: 'Pool Table 1',
        short_code: 'P1',
        type: 'pool',
        status: 'available',
        rate_per_hour: 150,
        rate_per_minute: 2.5,
        min_minutes: 60,
        size: '8 ft English',
        cloth_color: 'Green',
        location_zone: 'Main Floor',
      },
    ],
    game_sessions: [],
    bookings: [],
    bills: [],
    customers: [],
    orders: [
      {
        id: '__TCN_MENU_CONFIG__',
        order_number: 'CONFIG-MENU',
        destination: 'system_config',
        customer_name: 'System Menu Configuration',
        items: JSON.stringify([{ id: 'm1', name: 'Tea', category: 'beverages', price: 30, isVegetarian: true, isAvailable: true }]),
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
        let parsedBody = null;
        try {
          parsedBody = body ? JSON.parse(body) : null;
        } catch {}
        requestLog.push({ method: req.method, pathname: url.pathname, search: url.search, body: parsedBody });
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Connection', 'close');

        const m = url.pathname.match(/^\/rest\/v1\/([a-zA-Z0-9_]+)$/);
        if (!m) {
          res.writeHead(404);
          return res.end(JSON.stringify({ message: 'Not found' }));
        }
        const table = m[1];
        if (forceErrorRule && (!forceErrorRule.table || forceErrorRule.table === table) && (!forceErrorRule.method || forceErrorRule.method === req.method)) {
          if (!forceErrorRule.predicate || forceErrorRule.predicate(parsedBody)) {
            res.writeHead(forceErrorRule.status || 500);
            return res.end(JSON.stringify({ code: forceErrorRule.code || 'PGRST500', message: forceErrorRule.message || 'Injected error' }));
          }
        }
        if (!(table in mockState)) {
          res.writeHead(404);
          return res.end(JSON.stringify({ code: 'PGRST205', message: `Could not find table 'public.${table}'` }));
        }
        if (req.method === 'GET') {
          res.writeHead(200);
          return res.end(JSON.stringify(mockState[table]));
        }
        if (req.method === 'POST' || req.method === 'PATCH') {
          const rows = Array.isArray(parsedBody) ? parsedBody : [parsedBody];
          for (const row of rows) {
            if (!row) continue;
            const idx = mockState[table].findIndex((r) => r.id === row.id);
            if (idx >= 0) mockState[table][idx] = { ...mockState[table][idx], ...row };
            else mockState[table].push(row);
          }
          res.writeHead(201);
          return res.end(JSON.stringify([]));
        }
        if (req.method === 'DELETE') {
          const idParam = url.searchParams.get('id');
          if (idParam?.startsWith('eq.')) {
            const target = idParam.slice(3);
            mockState[table] = mockState[table].filter((r) => r.id !== target);
          }
          res.writeHead(200);
          return res.end(JSON.stringify([]));
        }
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

describe('Phase 3.3: Service & Sync Layer Tests (Loopback Mock PostgREST)', () => {
  before(async () => {
    resetMockState();
    mockServer = await startMockPostgrest();
    mockPort = mockServer.address().port;
    stubs = installBrowserStubs({
      brk_live_db_url: `http://127.0.0.1:${mockPort}`,
      brk_live_db_key: 'audit-local-disposable-anon-key',
    });
    dbMod = await loadTsModule('src/services/db.ts', { platform: 'browser' });
  });

  beforeEach(() => {
    resetMockState();
    stubs.store.set('brk_offline_mutations_queue', '[]');
  });

  after(() => {
    for (const id of trackedIntervals) clearInterval(id);
    dbMod?.cleanup();
    stubs?.restore();
    mockServer?.closeAllConnections?.();
    mockServer?.close();
  });

  test('CHAR-07: fetchTables and syncBillWithStatus persist and hydrate against local mock', async () => {
    const tables = await dbMod.mod.dbService.fetchTables();
    assert.ok(Array.isArray(tables) && tables.length === 1);
    assert.equal(tables[0].name, 'Pool Table 1');

    const bill = {
      id: 'bill_char_1',
      invoiceNumber: 'TCN-2026-1045',
      customerName: 'Char Customer',
      customerPhone: '9000000001',
      items: [{ id: 'li_1', type: 'table_time', title: 'Pool 1', quantity: 1, unitPrice: 150, totalPrice: 150 }],
      tableCharge: 150,
      cafeCharge: 0,
      subtotal: 150,
      discountAmount: 0,
      taxGstAmount: 0,
      finalTotal: 150,
      status: 'settled',
      paymentMethod: 'cash',
      createdAt: '2026-11-24T10:00:00.000Z',
      settledAt: '2026-11-24T11:00:00.000Z',
      settledByStaff: 'Staff',
    };
    const res = await dbMod.mod.dbService.syncBillWithStatus(bill);
    assert.equal(res.success, true);

    const fetched = await dbMod.mod.dbService.fetchBills();
    assert.equal(fetched.length, 1);
    assert.equal(fetched[0].invoiceNumber, 'TCN-2026-1045');
    assert.equal(fetched[0].items.length, 1);
  });

  test('CHAR-08: syncBillWithStatus gracefully falls back when updated_at column returns PGRST204', async () => {
    forceErrorRule = {
      table: 'bills',
      method: 'POST',
      status: 400,
      code: 'PGRST204',
      message: "Could not find the 'updated_at' column of 'bills'",
      predicate: (body) => Boolean(body && 'updated_at' in body),
    };
    const res = await dbMod.mod.dbService.syncBillWithStatus({
      id: 'bill_pgrst_1',
      invoiceNumber: 'TCN-2026-1046',
      customerName: 'Fallback User',
      items: [],
      tableCharge: 100,
      cafeCharge: 0,
      subtotal: 100,
      discountAmount: 0,
      taxGstAmount: 0,
      finalTotal: 100,
      status: 'settled',
      paymentMethod: 'upi',
      createdAt: '2026-11-24T10:00:00.000Z',
      settledAt: '2026-11-24T10:30:00.000Z',
      updatedAt: '2026-11-24T11:30:00.000Z',
      settledByStaff: 'Staff',
    });
    const posts = requestLog.filter((r) => r.pathname === '/rest/v1/bills' && r.method === 'POST');
    assert.equal(posts.length, 2, 'Expected initial attempt with updated_at + retry without updated_at');
    assert.equal('updated_at' in posts[0].body, true);
    assert.equal('updated_at' in posts[1].body, false);
    assert.equal(res.success, true);
    forceErrorRule = null;
  });

  test('FIXED [F-14]: fetchMenu should not hit nonexistent /rest/v1/menu_items returning 404', async () => {
    const items = await dbMod.mod.dbService.fetchMenu();
    assert.ok(items && items.length === 1);
    const hitMenuItems = requestLog.some((r) => r.pathname === '/rest/v1/menu_items');
    assert.equal(hitMenuItems, false, 'fetchMenu queried nonexistent /rest/v1/menu_items table');
  });

  test('FIXED [F-11]: syncTable persists shortCode, ratePerMinute, minMinutes, currentSessionId, locationZone', async () => {
    await dbMod.mod.dbService.syncTable({
      id: 'tbl_p1',
      name: 'Pool Table 1 Edited',
      shortCode: 'P1X',
      type: 'pool',
      status: 'occupied',
      ratePerHour: 180,
      ratePerMinute: 3.0,
      minMinutes: 60,
      size: '8 ft',
      clothColor: 'Blue',
      currentSessionId: 'sess_999',
      locationZone: 'VIP Zone',
    });
    const post = requestLog.find((r) => r.pathname === '/rest/v1/game_tables' && r.method === 'POST');
    assert.ok(post?.body, 'Expected upsert body');
    assert.equal(post.body.current_session_id, 'sess_999', 'syncTable dropped current_session_id');
    assert.equal(post.body.min_minutes, 60, 'syncTable dropped min_minutes');
    assert.equal(post.body.rate_per_minute, 3.0, 'syncTable dropped rate_per_minute');
    assert.equal(post.body.short_code, 'P1X');
    assert.equal(post.body.location_zone, 'VIP Zone');
  });

  test('FIXED [F-12]: deleteBillRemote and syncCustomer enqueue offline on HTTP 500 error', async () => {
    forceErrorRule = { status: 500, code: 'XX000', message: 'DB failure' };
    await dbMod.mod.dbService.deleteBillRemote('bill_123');
    await dbMod.mod.dbService.syncCustomer({
      id: 'cust_1',
      name: 'Failed Customer',
      phone: '9000000005',
      tier: 'standard',
      walletBalance: 100,
      totalVisits: 1,
      totalSpent: 0,
      preferredGame: 'pool',
      memberSince: '2026-11-24',
      lastVisit: '2026-11-24',
    });
    const queue = JSON.parse(stubs.store.get('brk_offline_mutations_queue') || '[]');
    assert.equal(queue.length, 2, `Expected 2 queued retries on HTTP 500, found ${queue.length}`);
  });

  test('FIXED [F-13]: flushOfflineQueue preserves deleted session fields and order metadata wrapper', async () => {
    stubs.store.set(
      'brk_offline_mutations_queue',
      JSON.stringify([
        {
          id: 'mut_1',
          type: 'session',
          action: 'UPSERT',
          timestamp: Date.now(),
          payload: {
            id: 'sess_del_1',
            tableId: 'tbl_p1',
            tableName: 'Pool Table 1',
            tableType: 'pool',
            ratePerHour: 150,
            startTime: '2026-11-24T10:00:00.000Z',
            totalPausedDurationMs: 0,
            primaryCustomerName: 'Guest',
            playersCount: 2,
            playerNames: ['Guest'],
            status: 'completed',
            isDeleted: true,
            deletedAt: '2026-11-24T11:00:00.000Z',
            deletedBy: 'Admin',
            deleteReason: 'Voided',
          },
        },
        {
          id: 'mut_2',
          type: 'order',
          action: 'UPSERT',
          timestamp: Date.now(),
          payload: {
            id: 'ord_q_1',
            orderNumber: 'ORD-1111',
            destination: 'cafe',
            customerName: 'Guest',
            items: [{ menuItemId: 'm1', name: 'Tea', quantity: 1, price: 30 }],
            subtotal: 30,
            status: 'served',
            isBilled: true,
            billId: 'bill_999',
            servedAt: '2026-11-24T10:30:00.000Z',
            createdAt: '2026-11-24T10:00:00.000Z',
            isDeleted: true,
          },
        },
      ])
    );

    await dbMod.mod.dbService.flushOfflineQueue();
    const sessUpsert = requestLog.find((r) => r.pathname === '/rest/v1/game_sessions' && r.method === 'POST');
    const ordUpsert = requestLog.find((r) => r.pathname === '/rest/v1/orders' && r.method === 'POST');
    const sessNotes = JSON.parse(sessUpsert.body.notes);
    const ordItems = JSON.parse(ordUpsert.body.items);

    assert.equal(sessNotes.isDeleted, true, 'flushOfflineQueue dropped session isDeleted flag');
    assert.equal(ordItems.isDeleted, true, 'flushOfflineQueue serialized raw items array losing order meta');
    assert.equal(ordItems.billId, 'bill_999', 'flushOfflineQueue dropped billId metadata');
  });

  test('FIXED [F-10]: realtime postgres_changes DELETE extracts deleted record id from payload.old when payload.new is {}', async () => {
    const receivedBills = [];
    let capturedSocket = null;
    const origWs = globalThis.WebSocket;

    globalThis.WebSocket = class MockRealtimeWS {
      constructor(url) {
        this.url = url;
        this.readyState = 0; // CONNECTING
        capturedSocket = this;
        setTimeout(() => {
          this.readyState = 1; // OPEN
          this.onopen?.({ type: 'open' });
        }, 5);
      }
      send(raw) {
        const msg = JSON.parse(raw);
        // Phoenix v2.0.0 tuple: [join_ref, ref, topic, event, payload]
        const [joinRef, ref, topic, event, payload] = Array.isArray(msg)
          ? msg
          : [msg.join_ref, msg.ref, msg.topic, msg.event, msg.payload];
        if (event === 'phx_join') {
          const pgChanges = (payload?.config?.postgres_changes || []).map((f, idx) => ({
            id: idx + 101,
            event: f.event,
            schema: f.schema,
            table: f.table,
            filter: f.filter,
          }));
          this._pgChanges = pgChanges;
          this._topic = topic;
          this._joinRef = joinRef;
          setTimeout(() => {
            this.onmessage?.({
              data: JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: pgChanges } }]),
            });
          }, 5);
        } else if (event === 'heartbeat') {
          setTimeout(() => {
            this.onmessage?.({
              data: JSON.stringify([null, ref, 'phoenix', 'phx_reply', { status: 'ok', response: {} }]),
            });
          }, 2);
        }
      }
      close() {
        this.readyState = 3;
        this.onclose?.({ code: 1000, reason: 'closed' });
      }
    };

    let unsubRt = () => {};
    let unsubBill = () => {};
    try {
      const freshDb = await loadTsModule('src/services/db.ts', { platform: 'browser' });
      try {
        unsubBill = freshDb.mod.dbService.onBillChange((bill, action) => {
          receivedBills.push({ id: bill.id, action });
        });
        unsubRt = freshDb.mod.dbService.initRealtimeSubscription();
        await new Promise((r) => setTimeout(r, 60));

        // Pre-conditions must pass loudly OUTSIDE expectBugFailure
        const billBind = capturedSocket?._pgChanges?.find((b) => b.table === 'bills');
        assert.ok(billBind, 'Harness pre-check: expected bills postgres_changes binding on Realtime socket');

        capturedSocket.onmessage?.({
          data: JSON.stringify([
            capturedSocket._joinRef,
            null,
            capturedSocket._topic,
            'postgres_changes',
            {
              ids: [billBind.id],
              data: {
                type: 'DELETE',
                table: 'bills',
                schema: 'public',
                commit_timestamp: new Date().toISOString(),
                columns: [{ name: 'id', type: 'text' }],
                old_record: { id: 'bill_deleted_42' },
              },
            },
          ]),
        });

        await new Promise((r) => setTimeout(r, 30));
        assert.equal(receivedBills.length, 1, 'Harness pre-check: expected onBillChange to fire once on DELETE frame');
        assert.equal(receivedBills[0].action, 'DELETE');

        assert.equal(receivedBills[0].id, 'bill_deleted_42', `Expected deleted bill id 'bill_deleted_42', got '${receivedBills[0].id}'`);
      } finally {
        unsubBill();
        unsubRt();
        freshDb.cleanup();
      }
    } finally {
      globalThis.WebSocket = origWs;
    }
  });

  test('FIXED [F-09]: mergeRemoteWithPending preserves unsynced local bills and omits pending deletes', () => {
    const merged = dbMod.mod.mergeRemoteWithPending(
      [
        { id: 'bill_remote', finalTotal: 200 },
        { id: 'bill_pending_del', finalTotal: 50 },
      ],
      [
        { id: 'bill_offline_local', finalTotal: 350 },
        { id: 'bill_remote', finalTotal: 200 },
      ],
      { upserts: new Set(['bill_offline_local']), deletes: new Set(['bill_pending_del']) }
    );
    const ids = merged.map((b) => b.id);
    assert.deepEqual(ids, ['bill_offline_local', 'bill_remote']);
  });
});
