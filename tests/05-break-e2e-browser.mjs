import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const EDGE_EXE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE_URL = 'http://localhost:5173';

let browser;
let context;
let page;
let staffPage;

async function enterPin(p, digits) {
  for (const ch of digits) {
    await p.getByRole('button', { name: ch, exact: true }).click();
  }
}

describe('BREAK – The Snook Cafe Phase 6 Full E2E Browser Suite (Tests 1-14)', () => {
  before(async () => {
    browser = await chromium.launch({
      executablePath: EDGE_EXE,
      headless: true,
    });
    context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.getByRole('button', { name: /Book a Table Online/i }).waitFor();
    // Ensure clean localStorage
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.getByRole('button', { name: /Book a Table Online/i }).waitFor();
  });

  after(async () => {
    await context?.close();
    await browser?.close();
  });

  test('TEST 2 & 4: Online booking with auto-allocation & unique PIN generation', async () => {
    await page.getByRole('button', { name: /Book a Table Online/i }).click();
    await page.getByRole('button', { name: /snooker Table/i }).click();
    await page.getByPlaceholder('e.g. Rohan Mehta').fill('Online Guest');
    await page.getByPlaceholder('10-digit mobile number').fill('9876543210');
    await page.getByRole('button', { name: /Confirm Online Booking/i }).click();

    await page.getByText('Reservation Created').waitFor();
    const pinEl = page.locator('div.text-3xl.font-mono');
    const pinText = (await pinEl.textContent())?.trim() || '';
    assert.match(pinText, /^\d{6}$/, `Expected 6-digit booking PIN, got "${pinText}"`);

    const allocatedText = await page.getByText(/Snooker Table 1/i).first().textContent();
    assert.ok(allocatedText?.includes('Snooker Table 1'));

    // Store pin on window for Test 3
    await page.evaluate((p) => {
      sessionStorage.setItem('__test_online_pin', p);
    }, pinText);

    await page.getByRole('button', { name: 'Back to login' }).click();
  });

  test('TEST 1, 3, 5: Admin login, verify online booking PIN, manual walk-in booking & prevent double booking', async () => {
    await enterPin(page, '8888');
    await page.getByRole('heading', { name: 'Overview' }).waitFor();

    // Navigate to Bookings
    await page.getByRole('button', { name: /^Bookings/i }).first().click();
    await page.getByText('Bookings & Reservations').waitFor();

    // TEST 3: Verify online booking using its PIN
    const onlinePin = await page.evaluate(() => sessionStorage.getItem('__test_online_pin') || '');
    await page.getByPlaceholder('Enter 6-digit customer PIN').fill(onlinePin);
    await page.getByRole('button', { name: 'Verify PIN' }).click();
    await page.getByText(/Online Guest/i).first().waitFor();

    // TEST 1: Create manual walk-in booking (auto-allocates Pool Table 1 at 18:00)
    await page.getByRole('button', { name: /New Booking/i }).first().click();
    await page.locator('#suggest-customer-name').fill('Walkin Player');
    await page.locator('#suggest-customer-phone').fill('9811111111');
    await page.getByRole('button', { name: 'Confirm Booking' }).click();
    await page.getByText(/Walkin Player/i).first().waitFor();

    // TEST 5: Prevent double booking on Snooker Table 1 at 18:00
    await page.getByRole('button', { name: /New Booking/i }).first().click();
    await page.locator('#suggest-customer-name').fill('Overlap Guest');
    await page.locator('#suggest-customer-phone').fill('9822222222');
    await page.getByRole('button', { name: 'Pick Table' }).click();
    await page.locator('select').filter({ hasText: 'Snooker Table 1' }).selectOption('tbl_s1');
    await page.getByRole('button', { name: 'Confirm Booking' }).click();
    await page.getByText(/already booked/i).waitFor();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  });

  test('TEST 6, 7, 8, 9, 13: Start session, add cafe item, generate bill, verify calculation, inventory deduction & WhatsApp share', async () => {
    // Check stock of Fanta before sale (default 36)
    await page.getByRole('button', { name: /^Inventory/i }).first().click();
    await page.getByText('Cafe Stock & Inventory').waitFor();
    const fantaRowBefore = page.locator('tr', { hasText: 'Fanta' });
    const stockBeforeText = await fantaRowBefore.locator('td').nth(2).textContent();
    assert.ok(stockBeforeText?.includes('36'), `Expected initial Fanta stock 36, got "${stockBeforeText}"`);

    // Verify simplified 6-table Live Tables section is right on the Home Screen (Overview)
    await page.getByRole('button', { name: /^Overview/i }).first().click();
    await page.getByRole('heading', { name: 'Live Tables' }).waitFor();
    await page.getByText('Pool Table 1').first().waitFor();
    await page.getByText('Snooker Table 3').first().waitFor();

    // Go to Table Management -> Start Session on Pool Table 1 (6 tables visible)
    await page.getByRole('button', { name: /^Table Management/i }).first().click();
    await page.getByRole('heading', { name: 'Pool Table 1' }).waitFor();
    await page.getByRole('heading', { name: 'Snooker Table 3' }).waitFor();

    // Start session on Pool Table 1 specifically
    const tbl1Card = page
      .locator('div.bg-\\[\\#FFFFFF\\]')
      .filter({ has: page.getByRole('heading', { name: 'Pool Table 1', exact: true }) })
      .first();
    await tbl1Card.getByRole('button', { name: 'Start Session', exact: true }).click();
    await page.locator('#suggest-customer-name').fill('Session Player');
    await page.locator('#suggest-customer-phone').fill('9833333333');
    await page.locator('button[type="submit"][form="start-session-form"]').click();
    await page.getByText('Occupied').first().waitFor();

    // Go to Billing & POS, link Pool Table 1, add 2x Fanta (₹40 each = ₹80), send to table OR generate bill directly
    await page.getByRole('button', { name: /^Billing & POS/i }).first().click();
    await page.getByRole('button', { name: 'Table', exact: true }).click();
    await page.locator('select').filter({ hasText: 'Pool Table 1' }).selectOption('tbl_p1');

    // Add 2x Fanta
    const fantaCard = page.locator('div.bg-\\[\\#FFFFFF\\]', { hasText: 'Fanta' }).filter({ hasText: 'Stock:' }).first();
    await fantaCard.getByRole('button', { name: 'Add' }).click();
    await fantaCard.getByRole('button', { name: /Increase Fanta/i }).click();

    // Generate Bill
    await page.getByRole('button', { name: /Generate Bill/i }).click();
    await page.getByText('Settlement Complete').waitFor();

    // TEST 13: Verify Invoice & WhatsApp Share button
    await page.getByText(/BRK-2026-/i).first().waitFor();
    const waBtn = page.getByRole('button', { name: /WhatsApp/i });
    assert.equal(await waBtn.isVisible(), true);
    await page.getByRole('button', { name: 'Done' }).click();

    // TEST 9: Verify Fanta stock deducted by 2 (36 -> 34) with NO duplicate deduction
    await page.getByRole('button', { name: /^Inventory/i }).first().click();
    const fantaRowAfter = page.locator('tr', { hasText: 'Fanta' });
    const stockAfterText = await fantaRowAfter.locator('td').nth(2).textContent();
    assert.ok(stockAfterText?.includes('34'), `Expected Fanta stock 34 after 2 sold, got "${stockAfterText}"`);
  });

  test('TEST 10 & 11: Add inventory stock & verify daily revenue calculations + Analytics section', async () => {
    // TEST 10: Add 10 stock to Fanta (34 -> 44)
    const fantaRow = page.locator('tr', { hasText: 'Fanta' });
    await fantaRow.getByRole('button', { name: 'Add' }).click();
    await page.getByRole('button', { name: 'Save Stock' }).click();

    const stockRestockedText = await fantaRow.locator('td').nth(2).textContent();
    assert.ok(stockRestockedText?.includes('44'), `Expected Fanta stock 44 after +10, got "${stockRestockedText}"`);

    // TEST 11: Check Overview reflects ₹80 revenue, test Eye hide/view toggle, and verify analytics consolidated out
    await page.getByRole('button', { name: /^Overview/i }).first().click();
    const revCard = page.locator('div.bg-\\[\\#FFFFFF\\]', { hasText: 'Revenue Overview' }).first();
    const revText = await revCard.textContent();
    assert.ok(revText?.includes('80'), `Expected Today Revenue ₹80 on Overview, got "${revText}"`);
    await revCard.getByRole('button', { name: /Hide total revenue/i }).click();
    const hiddenRevText = await revCard.textContent();
    assert.ok(hiddenRevText?.includes('••••••'), `Expected masked revenue after Eye click, got "${hiddenRevText}"`);
    await revCard.getByRole('button', { name: /Show total revenue/i }).click();
    const restoredRevText = await revCard.textContent();
    assert.ok(restoredRevText?.includes('80'), `Expected restored Today Revenue ₹80, got "${restoredRevText}"`);
    assert.equal(await page.getByText('Booking & Revenue Activity').count(), 0);

    // Verify Analytics nav item sits directly below Reports and renders consolidated charts
    const navLabels = await page.locator('nav[aria-label="Primary Navigation"] button').allInnerTexts();
    const reportsIdx = navLabels.findIndex((t) => t.trim().startsWith('Reports'));
    const analyticsIdx = navLabels.findIndex((t) => t.trim().startsWith('Analytics'));
    assert.ok(reportsIdx >= 0 && analyticsIdx === reportsIdx + 1, `Expected Analytics directly below Reports, got ${JSON.stringify(navLabels)}`);

    await page.getByRole('button', { name: /^Analytics/i }).first().click();
    await page.getByRole('heading', { name: /Performance & Cafe Analytics/i }).waitFor();
    await page.getByRole('heading', { name: 'Revenue Trend' }).waitFor();
    await page.getByRole('heading', { name: /Table Performance \(6 Tables\)/i }).waitFor();
    await page.getByRole('heading', { name: /Stock Consumption & Top Sellers/i }).waitFor();
    await page.getByRole('heading', { name: 'Peak Hours' }).waitFor();

    // Switch to Table Usage & Cloth Care sub-view inside Analytics
    await page.getByRole('button', { name: /Table Usage & Cloth Care/i }).click();
    await page.getByText(/Pool Table 1/i).first().waitFor();
  });

  test('TEST 12: Live updates between Admin and Staff dashboards via BroadcastChannel', async () => {
    // Open second tab as Staff in the same browser context
    staffPage = await context.newPage();
    await staffPage.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 15000 });
    // Second tab reads brk_current_user from localStorage or can log in; let's log in as Staff in isolated session or test live BroadcastChannel
    await staffPage.getByRole('button', { name: /^Table Management/i }).first().click();
    await staffPage.getByText('Pool Table 2').waitFor();

    // Admin starts session on Pool Table 2 in tab 1
    await page.getByRole('button', { name: /^Table Management/i }).first().click();
    const tbl2Card = page.locator('div.bg-\\[\\#FFFFFF\\]', { hasText: 'Pool Table 2' }).first();
    await tbl2Card.getByRole('button', { name: 'Start Session', exact: true }).click();
    await page.locator('#suggest-customer-name').fill('Live Sync Guest');
    await page.locator('#suggest-customer-phone').fill('9844444444');
    await page.locator('button[type="submit"][form="start-session-form"]').click();

    // Staff tab 2 should immediately show Occupied + Live Sync Guest without reload!
    await staffPage.getByText('Live Sync Guest').waitFor({ timeout: 4000 });
    await staffPage.close();
  });

  test('TEST 15: Add New Table modal allows typing + serial Pool/Snooker placement + AC/Non-AC Area separation + >4 players fee', async () => {
    await page.getByRole('button', { name: /^Table Management/i }).first().click();
    await page.getByRole('heading', { name: 'AC Area', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Non-AC Area', exact: true }).waitFor();

    await page.getByRole('button', { name: /Table Pricing & Setup/i }).click();
    await page.getByRole('button', { name: /Add New Table/i }).click();

    // Type multi-character Pool Table 4 name & short code (verifies Modal focus no longer jumps to Close X)
    const nameInput = page.locator('#ts-table-name');
    await nameInput.click();
    await nameInput.type('Pool Table 4', { delay: 15 });
    assert.equal(await nameInput.inputValue(), 'Pool Table 4');

    const codeInput = page.locator('#ts-short-code');
    await codeInput.fill('P4');
    await page.locator('#ts-game-type').selectOption('pool');
    await page.locator('#ts-location-zone').selectOption('ac');
    assert.equal(await page.locator('#ts-rate-hour').inputValue(), '180');

    await page.getByRole('button', { name: 'Create Table' }).click();
    await page.getByText('Pool Table 4').first().waitFor();

    // Verify P4 sits serially before S1 inside AC Area (P3 -> P4 -> S1)
    const acTableCodes = await page.locator('table').first().locator('tbody tr td:first-child').allInnerTexts();
    const p3Idx = acTableCodes.indexOf('P3');
    const p4Idx = acTableCodes.indexOf('P4');
    const s1Idx = acTableCodes.indexOf('S1');
    assert.ok(p3Idx >= 0 && p4Idx === p3Idx + 1 && s1Idx > p4Idx, `Expected P3 -> P4 -> S1 serial order, got ${JSON.stringify(acTableCodes)}`);

    // Go back to 6-Table Floor and check Start Session >4 players auto-calculation
    await page.getByRole('button', { name: /6-Table Floor/i }).click();
    const tbl3Card = page
      .locator('div.bg-\\[\\#FFFFFF\\]')
      .filter({ has: page.getByRole('heading', { name: 'Pool Table 3', exact: true }) })
      .first();
    await tbl3Card.getByRole('button', { name: 'Start Session', exact: true }).click();
    await page.getByRole('button', { name: '6P', exact: true }).click();
    await page.getByText(/\+2 Extra \(₹ 60\)|Extra \(₹60\)/i).waitFor();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  });

  test('TEST 16: Multi-branch centralized owner access & strict sub-admin branch isolation (Gangadham, Camp, Katraj)', async () => {
    await page.getByRole('button', { name: /^Overview/i }).first().click();
    await page.getByText('Pune Franchise Network (3 Branches)').waitFor();

    // Main Owner switches to Gangadham via header selector — Gangadham must have ₹0 revenue & not show Katraj's customer
    const branchSelect = page.getByLabel('Active Branch');
    await branchSelect.selectOption('gangadham');
    await page.getByText('Gangadham · Pune').waitFor();
    const gangadhamRevCard = page.locator('div.bg-\\[\\#FFFFFF\\]').filter({ hasText: 'Revenue Overview' }).first();
    assert.ok((await gangadhamRevCard.innerText()).includes('₹0'), 'Expected Gangadham revenue to be ₹0 and completely isolated from Katraj');

    // Check Customers in Gangadham: must NOT contain Katraj walk-in/online customers
    await page.getByRole('button', { name: /^Customers/i }).first().click();
    await page.waitForTimeout(150);
    assert.equal(await page.getByText('Aarav Online').count(), 0);
    assert.equal(await page.getByText('Rohan Walkin').count(), 0);

    // Switch back to Katraj
    await branchSelect.selectOption('katraj');
    await page.getByText('Katraj · Pune').waitFor();

    // Lock terminal & sign in as Gangadham Branch Manager (PIN 8802)
    await page.getByRole('button', { name: 'Lock Terminal', exact: true }).click();
    for (const d of ['8', '8', '0', '2']) {
      await page.getByRole('button', { name: d, exact: true }).click();
    }
    await page.getByText('Gangadham · Pune').waitFor();
    // Sub-Admin must NOT see Branch Switcher or 3-Branch Network Strip
    assert.equal(await page.getByLabel('Active Branch').count(), 0);
    assert.equal(await page.getByText('Pune Franchise Network (3 Branches)').count(), 0);

    // Sub-Admin in Staff Management sees only Gangadham staff (not Camp or Main Owner)
    await page.getByRole('button', { name: /^Staff/i }).first().click();
    await page.getByText('Gangadham Staff Management').waitFor();
    assert.equal(await page.getByText('Camp Steward').count(), 0);
    assert.equal(await page.getByText('Main Owner').count(), 0);
  });

  test('TEST 14: Verify mobile responsiveness (390x844, zero horizontal overflow)', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    assert.equal(overflow, false, 'Expected zero horizontal overflow at 390px mobile width');
  });
});
