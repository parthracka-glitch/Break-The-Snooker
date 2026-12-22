import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const IS_AFTER = process.argv.includes('--after');
const MODE_DIR = IS_AFTER ? 'after' : 'before';
const DIST_DIR = path.join(ROOT, 'dist');
const OUT_DIR = path.join(ROOT, 'docs', 'ui-ux', 'screenshots', MODE_DIR);
const METRICS_PATH = path.join(ROOT, 'docs', 'ui-ux', IS_AFTER ? 'after-metrics.json' : 'baseline-metrics.json');

const VIEWPORTS = [
  { name: '320x568', width: 320, height: 568, isMobile: true },
  { name: '360x800', width: 360, height: 800, isMobile: true },
  { name: '390x844', width: 390, height: 844, isMobile: true },
  { name: '430x932', width: 430, height: 932, isMobile: true },
  { name: '768x1024', width: 768, height: 1024, isMobile: false },
  { name: '1024x768', width: 1024, height: 768, isMobile: false },
  { name: '1280x800', width: 1280, height: 800, isMobile: false },
  { name: '1440x900', width: 1440, height: 900, isMobile: false },
  { name: '1920x1080', width: 1920, height: 1080, isMobile: false },
];

const AXE_VIEWPORTS = new Set(['320x568', '390x844', '768x1024', '1440x900']);

const STAFF_TABS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'tables', label: 'Floor & Tables' },
  { id: 'bookings', label: 'Bookings' },
  { id: 'cafe', label: 'Café POS' },
  { id: 'kitchen', label: 'Kitchen KOT' },
  { id: 'billing', label: 'Billing & History' },
];

const ADMIN_TABS = [
  ...STAFF_TABS,
  { id: 'reports', label: 'Revenue Reports' },
  { id: 'crm', label: 'Customers & VIP' },
  { id: 'table-studio', label: 'Table Studio' },
  { id: 'cafe-studio', label: 'Menu Studio' },
  { id: 'receipt-settings', label: 'Receipt Template' },
  { id: 'database', label: 'Cloud Database' },
  { id: 'security', label: 'Security & PINs' },
];

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function makeRichDb() {
  const now = Date.now();
  const isoAgo = (mins) => new Date(now - mins * 60_000).toISOString();
  const td = todayStr();

  const ordK1Items = [
    { menuItemId: 'm_1', name: 'Cold Coffee', price: 90, quantity: 2, notes: 'Less ice' },
    { menuItemId: 'm_3', name: 'Loaded Cheese Nachos', price: 180, quantity: 1 },
  ];
  const ordK2Items = [{ menuItemId: 'm_4', name: 'Grilled Club Sandwich', price: 210, quantity: 1 }];
  const ordK3Items = [{ menuItemId: 'm_2', name: 'Masala Chai', price: 50, quantity: 2 }];
  const ordK4Items = [{ menuItemId: 'm_5', name: 'Peri Peri Fries', price: 140, quantity: 1 }];

  return {
    game_tables: [
      {
        id: 'tbl_p1',
        name: 'Pool Table 1',
        short_code: 'P1',
        type: 'pool',
        status: 'occupied',
        rate_per_hour: 180,
        rate_per_minute: 3,
        min_minutes: 15,
        current_session_id: 'sess_long_1',
        location_zone: 'Main Floor',
        size: '8 ft English',
        cloth_color: 'Tournament Green',
      },
      {
        id: 'tbl_p2',
        name: 'Pool Table 2',
        short_code: 'P2',
        type: 'pool',
        status: 'paused',
        rate_per_hour: 180,
        rate_per_minute: 3,
        min_minutes: 15,
        current_session_id: 'sess_paused_1',
        location_zone: 'Main Floor',
        size: '8 ft English',
        cloth_color: 'Electric Blue',
      },
      {
        id: 'tbl_p3',
        name: 'Pool Table 3 (VIP)',
        short_code: 'P3',
        type: 'pool',
        status: 'maintenance',
        rate_per_hour: 240,
        rate_per_minute: 4,
        min_minutes: 15,
        current_session_id: null,
        location_zone: 'VIP Lounge',
        size: '9 ft Tournament',
        cloth_color: 'Burgundy',
      },
      {
        id: 'tbl_p4',
        name: 'Pool Table 4',
        short_code: 'P4',
        type: 'pool',
        status: 'available',
        rate_per_hour: 180,
        rate_per_minute: 3,
        min_minutes: 15,
        current_session_id: null,
        location_zone: 'Main Floor',
        size: '8 ft English',
        cloth_color: 'Tournament Green',
      },
      {
        id: 'tbl_s1',
        name: 'Championship Snooker 1',
        short_code: 'S1',
        type: 'snooker',
        status: 'available',
        rate_per_hour: 300,
        rate_per_minute: 5,
        min_minutes: 30,
        current_session_id: null,
        location_zone: 'Arena Bay',
        size: '12 ft Match',
        cloth_color: 'Tournament Green',
      },
      {
        id: 'tbl_s2',
        name: 'Snooker Table 2 (Club Pro)',
        short_code: 'S2',
        type: 'snooker',
        status: 'reserved',
        rate_per_hour: 300,
        rate_per_minute: 5,
        min_minutes: 30,
        current_session_id: null,
        location_zone: 'Arena Bay',
        size: '12 ft Match',
        cloth_color: 'Tournament Green',
      },
      {
        id: 'tbl_s3',
        name: 'High-Stakes VIP Snooker 3',
        short_code: 'S3',
        type: 'snooker',
        status: 'occupied',
        rate_per_hour: 1800,
        rate_per_minute: 30,
        min_minutes: 30,
        current_session_id: 'sess_big_1',
        location_zone: 'VIP Lounge',
        size: '12 ft Championship',
        cloth_color: 'Steel Blue',
      },
    ],
    game_sessions: [
      {
        id: 'sess_long_1',
        table_id: 'tbl_p1',
        table_name: 'Pool Table 1',
        table_type: 'pool',
        rate_per_hour: 180,
        start_time: isoAgo(95),
        end_time: null,
        paused_at: null,
        total_paused_duration_ms: 0,
        customer_name: 'Vikramaditya Rajendra Kulkarni-Patil III',
        customer_phone: '9876543210',
        customer_id: 'cust_1',
        players_count: 4,
        status: 'active',
        notes: JSON.stringify({
          notes: 'Championship warm-up frame · Double chalk requested',
          playerNames: ['Vikramaditya Rajendra Kulkarni-Patil III', 'Siddharth', 'Kabir', 'Dev'],
          linkedCafeOrderIds: ['ord_k1', 'ord_k2'],
          isDeleted: false,
        }),
      },
      {
        id: 'sess_paused_1',
        table_id: 'tbl_p2',
        table_name: 'Pool Table 2',
        table_type: 'pool',
        rate_per_hour: 180,
        start_time: isoAgo(52),
        end_time: null,
        paused_at: isoAgo(8),
        total_paused_duration_ms: 0,
        customer_name: 'Arjun Sharma',
        customer_phone: '9822001122',
        customer_id: 'cust_2',
        players_count: 2,
        status: 'paused',
        notes: JSON.stringify({
          notes: 'Dinner break pause',
          playerNames: ['Arjun Sharma', 'Meera'],
          linkedCafeOrderIds: [],
          isDeleted: false,
        }),
      },
      {
        id: 'sess_big_1',
        table_id: 'tbl_s3',
        table_name: 'High-Stakes VIP Snooker 3',
        table_type: 'snooker',
        rate_per_hour: 1800,
        start_time: isoAgo(4200),
        end_time: null,
        paused_at: null,
        total_paused_duration_ms: 0,
        customer_name: 'Pratapgarh Corporate Tournament League Finalists',
        customer_phone: '9911223344',
        customer_id: 'cust_1',
        players_count: 2,
        status: 'active',
        notes: JSON.stringify({
          notes: 'Long multi-day corporate tournament folio test',
          playerNames: ['Player A', 'Player B'],
          linkedCafeOrderIds: [],
          isDeleted: false,
        }),
      },
    ],
    bookings: [
      {
        id: 'bkg_today_1',
        table_id: 'tbl_p4',
        table_name: 'Pool Table 4',
        customer_name: 'Vikramaditya Rajendra Kulkarni-Patil III',
        customer_phone: '9876543210',
        booking_date: td,
        start_time: '19:30',
        duration_minutes: 90,
        advance_deposit: 300,
        players_count: 4,
        status: 'confirmed',
        notes: 'VIP booth seating requested near window',
        created_at: isoAgo(180),
      },
      {
        id: 'bkg_now_1',
        table_id: 'tbl_s2',
        table_name: 'Snooker Table 2 (Club Pro)',
        customer_name: 'Siddharth Rao',
        customer_phone: '9845012345',
        booking_date: td,
        start_time: '20:00',
        duration_minutes: 120,
        advance_deposit: 500,
        players_count: 2,
        status: 'confirmed',
        notes: null,
        created_at: isoAgo(120),
      },
      {
        id: 'bkg_done_1',
        table_id: 'tbl_s1',
        table_name: 'Championship Snooker 1',
        customer_name: 'Neha Deshpande',
        customer_phone: '9823098765',
        booking_date: td,
        start_time: '15:00',
        duration_minutes: 60,
        advance_deposit: 200,
        players_count: 2,
        status: 'checked-in',
        notes: null,
        created_at: isoAgo(300),
      },
      {
        id: 'bkg_cancel_1',
        table_id: 'tbl_p4',
        table_name: 'Pool Table 4',
        customer_name: 'Rahul Verma',
        customer_phone: '9811122233',
        booking_date: td,
        start_time: '14:00',
        duration_minutes: 60,
        advance_deposit: 0,
        players_count: 2,
        status: 'cancelled',
        notes: 'Rescheduled to weekend',
        created_at: isoAgo(420),
      },
    ],
    customers: [
      {
        id: 'cust_1',
        name: 'Vikramaditya Rajendra Kulkarni-Patil III',
        phone: '9876543210',
        email: 'vikramaditya.kulkarni@enterprise-club.in',
        tier: 'platinum',
        wallet_balance: 15000,
        total_visits: 42,
        total_spent: 184500,
        preferred_game: 'snooker',
        notes: 'Uses custom cue locker #07; prefers Steel Blue felt.',
        created_at: isoAgo(25000),
      },
      {
        id: 'cust_2',
        name: 'Arjun Sharma',
        phone: '9822001122',
        email: 'arjun.sharma@example.com',
        tier: 'gold',
        wallet_balance: 500,
        total_visits: 12,
        total_spent: 24500,
        preferred_game: 'pool',
        notes: null,
        created_at: isoAgo(12000),
      },
      {
        id: 'cust_3',
        name: 'Ananya Deshmukh',
        phone: '9765432109',
        email: null,
        tier: 'standard',
        wallet_balance: 0,
        total_visits: 1,
        total_spent: 180,
        preferred_game: 'both',
        notes: 'First visit guest',
        created_at: isoAgo(500),
      },
    ],
    orders: [
      {
        id: '__TCN_MENU_CONFIG__',
        order_number: 'CONFIG-MENU',
        destination: 'system_config',
        table_id: null,
        table_name: null,
        customer_name: 'System Menu Configuration',
        items: JSON.stringify([
          { id: 'm_1', name: 'Cold Coffee', category: 'coffee', price: 90, isVegetarian: true, isAvailable: true, prepTimeMinutes: 5, description: 'Chilled espresso blend with Madagascar vanilla' },
          { id: 'm_2', name: 'Masala Chai', category: 'beverages', price: 50, isVegetarian: true, isAvailable: true, prepTimeMinutes: 4, description: 'Cardamom & fresh ginger infused house brew' },
          { id: 'm_3', name: 'Loaded Cheese Nachos', category: 'snacks', price: 180, isVegetarian: true, isAvailable: true, prepTimeMinutes: 8, description: 'Cheddar queso, jalapenos, salsa fresca' },
          { id: 'm_4', name: 'Grilled Club Sandwich', category: 'sandwiches', price: 210, isVegetarian: false, isAvailable: true, prepTimeMinutes: 10, description: 'Triple-decker toasted sourdough with house aioli' },
          { id: 'm_5', name: 'Peri Peri Fries', category: 'quick_bites', price: 140, isVegetarian: true, isAvailable: true, prepTimeMinutes: 6 },
          { id: 'm_6', name: 'Belgian Dark Chocolate Shake', category: 'shakes', price: 195, isVegetarian: true, isAvailable: false, prepTimeMinutes: 7, description: 'Out of stock test item' },
          { id: 'm_7', name: 'Warm Chocolate Brownie', category: 'desserts', price: 160, isVegetarian: true, isAvailable: true, prepTimeMinutes: 5 },
        ]),
        subtotal: 0,
        status: 'system',
        is_billed: true,
        created_at: isoAgo(10000),
      },
      {
        id: 'ord_k1',
        order_number: 'ORD-1041',
        destination: 'table',
        table_id: 'tbl_p1',
        table_name: 'Pool Table 1',
        customer_name: 'Vikramaditya Rajendra Kulkarni-Patil III',
        items: JSON.stringify({ items: ordK1Items, isDeleted: false }),
        subtotal: 360,
        status: 'pending',
        is_billed: false,
        created_at: isoAgo(4),
      },
      {
        id: 'ord_k2',
        order_number: 'ORD-1042',
        destination: 'table',
        table_id: 'tbl_p1',
        table_name: 'Pool Table 1',
        customer_name: 'Vikramaditya Rajendra Kulkarni-Patil III',
        items: JSON.stringify({ items: ordK2Items, isDeleted: false }),
        subtotal: 210,
        status: 'cooking',
        is_billed: false,
        created_at: isoAgo(9),
      },
      {
        id: 'ord_k3',
        order_number: 'ORD-1043',
        destination: 'counter',
        table_id: null,
        table_name: null,
        customer_name: 'Rohan Kulkarni (Counter)',
        items: JSON.stringify({ items: ordK3Items, isDeleted: false }),
        subtotal: 100,
        status: 'ready',
        is_billed: false,
        created_at: isoAgo(14),
      },
      {
        id: 'ord_k4',
        order_number: 'ORD-1044',
        destination: 'takeaway',
        table_id: null,
        table_name: null,
        customer_name: 'Ananya Deshmukh',
        items: JSON.stringify({ items: ordK4Items, isDeleted: false }),
        subtotal: 140,
        status: 'served',
        is_billed: false,
        created_at: isoAgo(22),
      },
    ],
    bills: [
      {
        id: 'bill_large_vip',
        invoice_number: 'TCN-2026-1091',
        session_id: 'sess_hist_1',
        table_id: 'tbl_s3',
        table_name: 'High-Stakes VIP Snooker 3',
        customer_name: 'Vikramaditya Rajendra Kulkarni-Patil III',
        customer_phone: '9876543210',
        table_charge: 120000,
        cafe_charge: 4850,
        subtotal: 124850,
        discount_amount: 0,
        discount_reason: JSON.stringify({
          items: [
            { id: 'li_1', type: 'table_time', title: 'VIP Snooker Marathon (40h)', quantity: 1, unitPrice: 120000, totalPrice: 120000 },
            { id: 'li_2', type: 'cafe_item', title: 'Corporate Catering Bundle', quantity: 1, unitPrice: 4850, totalPrice: 4850 },
          ],
          splitDetails: [
            { method: 'upi', amount: 100000 },
            { method: 'card', amount: 24850 },
          ],
          isDeleted: false,
        }),
        tax_gst_amount: 0,
        final_total: 124850,
        payment_method: 'split',
        status: 'settled',
        created_at: isoAgo(90),
        settled_at: isoAgo(85),
        settled_by: 'Administrator',
      },
      {
        id: 'bill_settled_split',
        invoice_number: 'TCN-2026-1090',
        session_id: 'sess_hist_2',
        table_id: 'tbl_s1',
        table_name: 'Championship Snooker 1',
        customer_name: 'Arjun Sharma',
        customer_phone: '9822001122',
        table_charge: 600,
        cafe_charge: 280,
        subtotal: 880,
        discount_amount: 80,
        discount_reason: JSON.stringify({
          reason: 'Gold member 10% loyalty discount',
          items: [
            { id: 'li_3', type: 'table_time', title: 'Championship Snooker 1 (2h)', quantity: 1, unitPrice: 600, totalPrice: 600 },
            { id: 'li_4', type: 'cafe_item', title: 'Loaded Cheese Nachos & Coffee', quantity: 1, unitPrice: 280, totalPrice: 280 },
          ],
          splitDetails: [
            { method: 'cash', amount: 500 },
            { method: 'upi', amount: 300 },
          ],
          isDeleted: false,
        }),
        tax_gst_amount: 0,
        final_total: 800,
        payment_method: 'split',
        status: 'settled',
        created_at: isoAgo(180),
        settled_at: isoAgo(175),
        settled_by: 'Floor Staff',
      },
      {
        id: 'bill_pending_1',
        invoice_number: 'TCN-2026-1089',
        session_id: 'sess_hist_3',
        table_id: 'tbl_p4',
        table_name: 'Pool Table 4',
        customer_name: 'Karan Johar',
        customer_phone: '9898989898',
        table_charge: 540,
        cafe_charge: 300,
        subtotal: 840,
        discount_amount: 0,
        discount_reason: JSON.stringify({
          items: [{ id: 'li_5', type: 'table_time', title: 'Pool Table 4 (3h)', quantity: 1, unitPrice: 540, totalPrice: 540 }],
          isDeleted: false,
        }),
        tax_gst_amount: 0,
        final_total: 840,
        payment_method: 'cash',
        status: 'pending',
        created_at: isoAgo(240),
        settled_at: null,
        settled_by: 'Floor Staff',
      },
      {
        id: 'bill_voided_1',
        invoice_number: 'TCN-2026-1088',
        session_id: 'sess_hist_4',
        table_id: 'tbl_p2',
        table_name: 'Pool Table 2',
        customer_name: 'Voided Duplicate Entry',
        customer_phone: '9000000000',
        table_charge: 450,
        cafe_charge: 0,
        subtotal: 450,
        discount_amount: 0,
        discount_reason: JSON.stringify({
          reason: 'Accidental duplicate table open',
          items: [{ id: 'li_6', type: 'table_time', title: 'Pool Table 2', quantity: 1, unitPrice: 450, totalPrice: 450 }],
          isDeleted: false,
        }),
        tax_gst_amount: 0,
        final_total: 450,
        payment_method: 'cash',
        status: 'voided',
        created_at: isoAgo(1440),
        settled_at: isoAgo(1435),
        settled_by: 'Administrator',
      },
    ],
  };
}

function makeEmptyDb(richMenuConfig) {
  return {
    game_tables: [
      { id: 'tbl_p1', name: 'Pool Table 1', short_code: 'P1', type: 'pool', status: 'available', rate_per_hour: 150, rate_per_minute: 2.5, min_minutes: 0, current_session_id: null, location_zone: 'Main Floor', size: '8 ft English', cloth_color: 'Green' },
    ],
    game_sessions: [],
    bookings: [],
    customers: [],
    orders: [richMenuConfig],
    bills: [],
  };
}

let dbMode = 'rich';
let dbState = makeRichDb();

function startMockPostgrest() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', '*');
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Connection', 'close');
        if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
        if (dbMode === 'error500') {
          res.writeHead(500);
          return res.end(JSON.stringify({ message: 'Simulated API 500 failure for UI error-state baseline capture' }));
        }
        const m = url.pathname.match(/^\/rest\/v1\/([a-zA-Z0-9_]+)$/);
        if (!m || !(m[1] in dbState)) {
          res.writeHead(404);
          return res.end(JSON.stringify({ message: 'Not found' }));
        }
        const tbl = m[1];
        if (req.method === 'GET') {
          res.writeHead(200);
          return res.end(JSON.stringify(dbState[tbl]));
        }
        res.writeHead(200);
        return res.end(JSON.stringify([]));
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

function startStaticDist() {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.webmanifest': 'application/manifest+json',
    '.json': 'application/json',
  };
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', mime[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function collectDomAudit(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
    const mainEl = document.querySelector('main');
    const mainOverflow = mainEl ? mainEl.scrollWidth > mainEl.clientWidth : false;

    const brokenImages = [...document.querySelectorAll('img')]
      .filter((img) => {
        const st = getComputedStyle(img);
        return st.display !== 'none' && st.visibility !== 'hidden' && (!img.complete || img.naturalWidth === 0);
      })
      .map((img) => img.getAttribute('src') || img.alt || 'img');

    const interactiveSel = 'button, a[href], input, select, textarea, [role="button"], [role="tab"]';
    const visibleEls = [...document.querySelectorAll(interactiveSel)].filter((el) => {
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    });

    const smallTargets = [];
    const smallMobileInputs = [];
    const missingIconNames = [];

    for (const el of visibleEls) {
      const r = el.getBoundingClientRect();
      const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.getAttribute('placeholder') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60);

      if (r.width < 44 || r.height < 44) {
        smallTargets.push({
          tag: el.tagName.toLowerCase(),
          label,
          w: Math.round(r.width),
          h: Math.round(r.height),
        });
      }

      if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') {
        const hasVisibleText = (el.textContent || '').trim().length > 0;
        const hasAccessibleAttr = Boolean(el.getAttribute('aria-label') || el.getAttribute('aria-labelledby'));
        if (!hasVisibleText && !hasAccessibleAttr) {
          missingIconNames.push({ tag: 'button', title: el.getAttribute('title') || '', html: el.outerHTML.slice(0, 120) });
        }
      }

      if (vw < 768 && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) {
        const type = el.getAttribute('type') || 'text';
        if (!['checkbox', 'radio', 'range', 'color', 'file'].includes(type)) {
          const fsPx = parseFloat(getComputedStyle(el).fontSize || '0');
          if (fsPx > 0 && fsPx < 16) {
            smallMobileInputs.push({ tag: el.tagName.toLowerCase(), label, fontSize: fsPx });
          }
        }
      }
    }

    // Check cramped adjacent touch targets (< 8px gap) on visible buttons/links
    const crampedPairs = [];
    const rects = visibleEls.map((el) => ({
      el,
      r: el.getBoundingClientRect(),
      label: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 35),
    }));
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        // Same horizontal band
        const yOverlap = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        const xOverlap = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        if (yOverlap > 8) {
          const gapX = Math.max(b.r.left - a.r.right, a.r.left - b.r.right);
          if (gapX >= 0 && gapX < 8) {
            crampedPairs.push({ a: a.label, b: b.label, gapPx: Math.round(gapX), axis: 'x' });
          }
        } else if (xOverlap > 8) {
          const gapY = Math.max(b.r.top - a.r.bottom, a.r.top - b.r.bottom);
          if (gapY >= 0 && gapY < 8) {
            crampedPairs.push({ a: a.label, b: b.label, gapPx: Math.round(gapY), axis: 'y' });
          }
        }
      }
    }

    // Check active modal bottom clipping or offscreen submit CTA
    const clippedFixedDialogs = [];
    document.querySelectorAll('[role="dialog"]').forEach((dlg) => {
      const r = dlg.getBoundingClientRect();
      if (r.height > vh || r.bottom > vh || r.top < 0) {
        clippedFixedDialogs.push({ top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), vh });
      }
    });

    return {
      viewport: { vw, vh },
      docOverflow,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      mainOverflow,
      brokenImages,
      smallTargetCount: smallTargets.length,
      smallTargets: smallTargets.slice(0, 20),
      crampedPairCount: crampedPairs.length,
      crampedPairs: crampedPairs.slice(0, 15),
      smallMobileInputs,
      missingIconNames,
      clippedFixedDialogs,
    };
  });
}

async function runAxe(page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    description: v.description,
    helpUrl: v.helpUrl,
    nodesCount: v.nodes.length,
    sampleTargets: v.nodes.slice(0, 4).map((n) => n.target.join(' ')),
    sampleSummary: v.nodes[0]?.failureSummary?.slice(0, 220) || '',
  }));
}

async function navigateToTab(page, label) {
  // Check desktop sidebar nav item visible first
  const visibleDesktop = page.locator('aside button').filter({ hasText: label });
  const count = await visibleDesktop.count();
  let clicked = false;
  for (let i = 0; i < count; i++) {
    const box = await visibleDesktop.nth(i).boundingBox();
    if (box && box.width > 0 && box.height > 0) {
      await visibleDesktop.nth(i).click();
      clicked = true;
      break;
    }
  }
  if (!clicked) {
    // Open mobile navigation drawer
    const menuBtn = page.locator('button[aria-label="Open navigation menu"]');
    if ((await menuBtn.count()) > 0 && (await menuBtn.isVisible())) {
      await menuBtn.click();
    } else {
      const moreBtn = page.locator('button[aria-label="Open more navigation tabs"]');
      await moreBtn.click();
    }
    await page.waitForTimeout(120);
    const mobileNavBtn = page.locator('aside button').filter({ hasText: label }).last();
    await mobileNavBtn.click();
  }
  await page.waitForTimeout(180);
}

async function openContextWithSeed(browser, mockPort, roleConfig, initDbMode = 'rich') {
  dbMode = initDbMode;
  const rich = makeRichDb();
  const menuCfg = rich.orders.find((o) => o.id === '__TCN_MENU_CONFIG__');
  dbState = initDbMode === 'empty' ? makeEmptyDb(menuCfg) : rich;

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
  });

  const externalRequests = [];
  const consoleErrors = [];
  const pageErrors = [];

  await context.route('**/*', async (route) => {
    const reqUrl = route.request().url();
    let hostname = '';
    try { hostname = new URL(reqUrl).hostname; } catch {}
    if (hostname === '127.0.0.1' || hostname === 'localhost' || reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) {
      return route.continue();
    }
    if (hostname === 'fonts.googleapis.com' || hostname === 'fonts.gstatic.com') {
      return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    }
    externalRequests.push(reqUrl);
    return route.abort();
  });

  await context.addInitScript(({ mockPortArg, userArg }) => {
    localStorage.setItem('tcn_schema_version', 'v4.1.0-clean-cafe-orders');
    localStorage.setItem('tcn_live_db_url', `http://127.0.0.1:${mockPortArg}`);
    localStorage.setItem('tcn_live_db_key', 'audit-local-disposable-anon-key');
    localStorage.setItem('tcn_pwa_prompt_dismissed', 'true');
    if (userArg) {
      localStorage.setItem('tcn_current_user', JSON.stringify(userArg));
    } else {
      localStorage.removeItem('tcn_current_user');
    }
  }, { mockPortArg: mockPort, userArg: roleConfig.user });

  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  return { context, page, externalRequests, consoleErrors, pageErrors };
}

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const mockServer = await startMockPostgrest();
  const mockPort = mockServer.address().port;
  const appServer = await startStaticDist();
  const appPort = appServer.address().port;
  const appUrl = `http://127.0.0.1:${appPort}/`;

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const records = [];

  async function captureShot(page, key, filename, { doAxe = false, consoleErrors, pageErrors } = {}) {
    await page.waitForTimeout(100);
    const outPath = path.join(OUT_DIR, filename);
    await page.screenshot({ path: outPath, fullPage: false });
    const dom = await collectDomAudit(page);
    let axeViolations = null;
    if (doAxe) {
      axeViolations = await runAxe(page);
    }
    records.push({
      key,
      screenshot: `docs/ui-ux/screenshots/${MODE_DIR}/${filename}`,
      dom,
      axeViolations,
      consoleErrorCount: consoleErrors?.length || 0,
      pageErrorCount: pageErrors?.length || 0,
    });
  }

  try {
    console.log('[1/6] Capturing Public (LoginScreen)...');
    {
      const { context, page, externalRequests, consoleErrors, pageErrors } = await openContextWithSeed(
        browser, mockPort, { user: null }
      );
      await page.goto(appUrl, { waitUntil: 'networkidle' });
      await page.locator('button', { hasText: '1' }).first().waitFor({ state: 'visible', timeout: 10000 });

      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await captureShot(page, `public__login__${vp.name}`, `public__login__${vp.name}.png`, {
          doAxe: AXE_VIEWPORTS.has(vp.name),
          consoleErrors,
          pageErrors,
        });
      }
      // Phone landscape smoke
      await page.setViewportSize({ width: 667, height: 375 });
      await captureShot(page, 'public__login__667x375-landscape', 'public__login__667x375-landscape.png', {
        consoleErrors,
        pageErrors,
      });
      // Error lockout warning banner check
      await page.setViewportSize({ width: 390, height: 844 });
      for (const d of ['9', '9', '9', '9']) {
        await page.locator('button', { hasText: d }).first().click();
      }
      await page.waitForTimeout(300);
      await captureShot(page, 'public__login-error__390x844', 'public__login-error__390x844.png', {
        doAxe: true,
        consoleErrors,
        pageErrors,
      });
      console.log('  Public external blocked requests:', externalRequests.length);
      await context.close();
    }

    console.log('[2/6] Capturing Staff role (all 6 screens x all 9 viewports + landscape)...');
    {
      const staffUser = { id: 'usr-staff-01', role: 'staff', name: 'Floor Staff', initials: 'ST', designation: 'Floor Steward (Staff)', pin: '1234', username: 'staff' };
      const { context, page, consoleErrors, pageErrors } = await openContextWithSeed(browser, mockPort, { user: staffUser });
      await page.goto(appUrl, { waitUntil: 'networkidle' });
      await page.locator('aside button').filter({ hasText: 'Floor & Tables' }).first().waitFor({ timeout: 10000 });

      for (const tab of STAFF_TABS) {
        await navigateToTab(page, tab.label);
        await page.waitForTimeout(250);
        for (const vp of VIEWPORTS) {
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await captureShot(page, `staff__${tab.id}__${vp.name}`, `staff__${tab.id}__${vp.name}.png`, {
            doAxe: AXE_VIEWPORTS.has(vp.name),
            consoleErrors,
            pageErrors,
          });
        }
      }
      // Staff phone landscape on Floor & Tables
      await navigateToTab(page, 'Floor & Tables');
      await page.setViewportSize({ width: 667, height: 375 });
      await captureShot(page, 'staff__tables__667x375-landscape', 'staff__tables__667x375-landscape.png', {
        consoleErrors,
        pageErrors,
      });
      await context.close();
    }

    console.log('[3/6] Capturing Admin role (all 13 screens x all 9 viewports + landscape)...');
    {
      const adminUser = { id: 'usr-admin-01', role: 'admin', name: 'Administrator', initials: 'AD', designation: 'General Manager (Admin)', pin: '8888', username: 'admin' };
      const { context, page, consoleErrors, pageErrors } = await openContextWithSeed(browser, mockPort, { user: adminUser });
      await page.goto(appUrl, { waitUntil: 'networkidle' });
      await page.locator('aside button').filter({ hasText: 'Dashboard' }).first().waitFor({ timeout: 10000 });

      for (const tab of ADMIN_TABS) {
        await navigateToTab(page, tab.label);
        await page.waitForTimeout(300);
        for (const vp of VIEWPORTS) {
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await captureShot(page, `admin__${tab.id}__${vp.name}`, `admin__${tab.id}__${vp.name}.png`, {
            doAxe: AXE_VIEWPORTS.has(vp.name),
            consoleErrors,
            pageErrors,
          });
        }
      }
      // Phone landscape smoke on tables, cafe, billing
      for (const [id, lbl] of [['tables', 'Floor & Tables'], ['cafe', 'Café POS'], ['billing', 'Billing & History']]) {
        await page.setViewportSize({ width: 1280, height: 800 });
        await navigateToTab(page, lbl);
        await page.setViewportSize({ width: 667, height: 375 });
        await captureShot(page, `admin__${id}__667x375-landscape`, `admin__${id}__667x375-landscape.png`, {
          consoleErrors,
          pageErrors,
        });
      }
      await context.close();
    }

    console.log('[4/6] Capturing Modals + Mobile Keyboard-Open (390x844, 390x480-kb, 1440x900)...');
    {
      const adminUser = { id: 'usr-admin-01', role: 'admin', name: 'Administrator', initials: 'AD', designation: 'General Manager (Admin)', pin: '8888', username: 'admin' };
      const { context, page, consoleErrors, pageErrors } = await openContextWithSeed(browser, mockPort, { user: adminUser });
      await page.goto(appUrl, { waitUntil: 'networkidle' });
      await page.locator('aside button').filter({ hasText: 'Floor & Tables' }).first().waitFor({ timeout: 10000 });

      async function captureModal(modalName, openFn) {
        await page.setViewportSize({ width: 1440, height: 900 });
        await openFn();
        await page.waitForTimeout(250);
        await captureShot(page, `modal__${modalName}__1440x900`, `modal__${modalName}__1440x900.png`, {
          doAxe: true,
          consoleErrors,
          pageErrors,
        });
        await page.setViewportSize({ width: 390, height: 844 });
        await captureShot(page, `modal__${modalName}__390x844`, `modal__${modalName}__390x844.png`, {
          doAxe: true,
          consoleErrors,
          pageErrors,
        });
        // Keyboard-open viewport simulation (390x480) + focus first input if any
        await page.setViewportSize({ width: 390, height: 480 });
        const firstInput = page.locator('[role="dialog"] input:not([type="hidden"]), form input:not([type="hidden"])').first();
        if ((await firstInput.count()) > 0 && (await firstInput.isVisible())) {
          await firstInput.focus();
        }
        await captureShot(page, `modal__${modalName}__390x480-keyboard`, `modal__${modalName}__390x480-keyboard.png`, {
          consoleErrors,
          pageErrors,
        });
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
        const stillOpen = page.locator('[role="dialog"]').first();
        if ((await stillOpen.count()) > 0 && (await stillOpen.isVisible())) {
          const closeBtn = page.locator('[role="dialog"] button[aria-label*="Close" i], [role="dialog"] button:has-text("Cancel"), [role="dialog"] button:has(svg.lucide-x)').first();
          if ((await closeBtn.count()) > 0) {
            await closeBtn.click();
          }
        }
        await page.waitForTimeout(150);
      }

      // 1. StartSessionDialog
      await navigateToTab(page, 'Floor & Tables');
      await captureModal('start-session', async () => {
        await page.locator('button:visible', { hasText: 'Start Game Session' }).first().click({ timeout: 10000 });
      });

      // 2. TableCafeItemsModal
      await captureModal('table-cafe-items', async () => {
        await page.locator('button:visible', { hasText: 'Café Items' }).first().click({ timeout: 10000 });
      });

      // 3. SettleBillModal
      await captureModal('settle-bill', async () => {
        await page.locator('button:visible', { hasText: 'Stop Timer & Preview Bill' }).first().click({ timeout: 10000 });
      });

      // 4. BookingModal
      await navigateToTab(page, 'Bookings');
      await captureModal('new-booking', async () => {
        await page.locator('button:visible', { hasText: 'New Reservation' }).first().click({ timeout: 10000 });
      });

      // 5. CRM Register Member + CustomerDetail
      await navigateToTab(page, 'Customers & VIP');
      await captureModal('register-member', async () => {
        await page.locator('button:visible', { hasText: 'Register New Member' }).first().click({ timeout: 10000 });
      });
      await captureModal('customer-detail', async () => {
        await page.locator('button:visible', { hasText: 'Full Profile' }).first().click({ timeout: 10000 });
      });

      // 6. Billing: Notebook Entry + Edit Bill
      await navigateToTab(page, 'Billing & History');
      await captureModal('manual-notebook-entry', async () => {
        await page.locator('button:visible', { hasText: 'Notebook Entry' }).first().click({ timeout: 10000 });
      });
      await captureModal('edit-bill', async () => {
        await page.locator('button[title="Edit all invoice fields"]:visible').first().click({ timeout: 10000 });
      });

      // 7. Table Studio Add Table
      await navigateToTab(page, 'Table Studio');
      await captureModal('add-table', async () => {
        await page.locator('button:visible', { hasText: 'Add New Table' }).first().click({ timeout: 10000 });
      });

      // 8. Menu Studio Add Item
      await navigateToTab(page, 'Menu Studio');
      await captureModal('add-menu-item', async () => {
        await page.locator('button:visible', { hasText: 'Add Menu Item' }).first().click({ timeout: 10000 });
      });

      await context.close();
    }

    console.log('[5/6] Capturing Empty states...');
    {
      const adminUser = { id: 'usr-admin-01', role: 'admin', name: 'Administrator', initials: 'AD', designation: 'General Manager (Admin)', pin: '8888', username: 'admin' };
      const { context, page, consoleErrors, pageErrors } = await openContextWithSeed(browser, mockPort, { user: adminUser }, 'empty');
      await page.goto(appUrl, { waitUntil: 'networkidle' });
      await page.locator('aside button').filter({ hasText: 'Bookings' }).first().waitFor({ timeout: 10000 });
      for (const [id, lbl] of [['bookings', 'Bookings'], ['kitchen', 'Kitchen KOT'], ['billing', 'Billing & History'], ['crm', 'Customers & VIP'], ['reports', 'Revenue Reports']]) {
        await page.setViewportSize({ width: 1280, height: 800 });
        await navigateToTab(page, lbl);
        await page.setViewportSize({ width: 1440, height: 900 });
        await captureShot(page, `empty__${id}__1440x900`, `empty__${id}__1440x900.png`, { consoleErrors, pageErrors });
        await page.setViewportSize({ width: 390, height: 844 });
        await captureShot(page, `empty__${id}__390x844`, `empty__${id}__390x844.png`, { consoleErrors, pageErrors });
      }
      await context.close();
    }

    console.log('[6/6] Capturing API 500 error state...');
    {
      const adminUser = { id: 'usr-admin-01', role: 'admin', name: 'Administrator', initials: 'AD', designation: 'General Manager (Admin)', pin: '8888', username: 'admin' };
      const { context, page, consoleErrors, pageErrors } = await openContextWithSeed(browser, mockPort, { user: adminUser }, 'error500');
      await page.goto(appUrl, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      await page.setViewportSize({ width: 1440, height: 900 });
      await captureShot(page, 'error500__dashboard__1440x900', 'error500__dashboard__1440x900.png', { consoleErrors, pageErrors });
      await page.setViewportSize({ width: 390, height: 844 });
      await captureShot(page, 'error500__dashboard__390x844', 'error500__dashboard__390x844.png', { consoleErrors, pageErrors });
      await context.close();
    }

    // Build concise aggregate summary + write full JSON
    const summary = {
      generatedAt: new Date().toISOString(),
      totalCaptures: records.length,
      overflowCaptures: records.filter((r) => r.dom.docOverflow || r.dom.mainOverflow).map((r) => ({
        key: r.key,
        docOverflow: r.dom.docOverflow,
        mainOverflow: r.dom.mainOverflow,
        scrollWidth: r.dom.scrollWidth,
        clientWidth: r.dom.clientWidth,
      })),
      brokenImageCaptures: records.filter((r) => r.dom.brokenImages.length > 0).map((r) => ({ key: r.key, imgs: r.dom.brokenImages })),
      clippedModalCaptures: records.filter((r) => r.dom.clippedFixedDialogs.length > 0).map((r) => ({ key: r.key, clipped: r.dom.clippedFixedDialogs })),
      axeSummary: {},
      records,
    };

    for (const r of records) {
      if (!r.axeViolations) continue;
      for (const v of r.axeViolations) {
        if (!summary.axeSummary[v.id]) {
          summary.axeSummary[v.id] = { impact: v.impact, description: v.description, occurrences: 0, sampleKey: r.key, sampleSummary: v.sampleSummary };
        }
        summary.axeSummary[v.id].occurrences += 1;
      }
    }

    fs.mkdirSync(path.dirname(METRICS_PATH), { recursive: true });
    fs.writeFileSync(METRICS_PATH, JSON.stringify(summary, null, 2));
    console.log(`\nDONE: ${records.length} screenshots saved to ${OUT_DIR}`);
    console.log(`Overflow count: ${summary.overflowCaptures.length}`);
    console.log(`Broken image captures: ${summary.brokenImageCaptures.length}`);
    console.log(`Clipped modals: ${summary.clippedModalCaptures.length}`);
    console.log('Axe rule violations summary:', Object.entries(summary.axeSummary).map(([k, v]) => `${k}(${v.impact}):${v.occurrences}`));
  } finally {
    await browser.close();
    mockServer.closeAllConnections?.();
    mockServer.close();
    appServer.closeAllConnections?.();
    appServer.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
