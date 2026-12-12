#!/usr/bin/env node
/**
 * CineFlow end-to-end journeys (Playwright, Chromium).
 *
 * Each journey runs in a fresh browser context (empty localStorage), clicks through
 * a real user flow and fails on any console error or uncaught exception.
 *
 * Playwright is deliberately NOT an app dependency. Install it anywhere and point at it:
 *   npm i --prefix /tmp/cf-e2e playwright && npx --prefix /tmp/cf-e2e playwright install chromium
 *   npm run dev -- --port 5190            # or: npm run build && npm run preview -- --port 5190
 *   PLAYWRIGHT=/tmp/cf-e2e/node_modules/playwright node e2e/journeys.mjs
 *
 * Env: BASE_URL (default http://localhost:5190) · ONLY=3,7 (run some journeys) ·
 *      SHOTS=/some/dir (save a screenshot at the end of each journey) · HEADED=1
 */
import { createRequire } from "node:module";
import path from "node:path";

const BASE = (process.env.BASE_URL ?? "http://localhost:5190").replace(/\/$/, "");
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(",").map((s) => Number(s.trim()))) : null;
const SHOTS = process.env.SHOTS;

async function loadPlaywright() {
  if (process.env.PLAYWRIGHT) {
    const require = createRequire(path.resolve(process.env.PLAYWRIGHT, "package.json"));
    return require(path.resolve(process.env.PLAYWRIGHT));
  }
  return import("playwright");
}
const { chromium } = await loadPlaywright();

/* ---------------------------------------------------------------- helpers */

class Fail extends Error {}
function assert(cond, msg) {
  if (!cond) throw new Fail(msg);
}

/** Store snapshot from localStorage (the persisted Zustand state). */
async function store(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("cineflow:house-lights") ?? "null")?.state ?? null);
}

async function expectPath(page, re, timeout = 8000) {
  await page.waitForURL((u) => re.test(new URL(u).pathname), { timeout });
}

/** Visible element by role + accessible name (first match). */
function role(page, r, name, opts = {}) {
  return page.getByRole(r, { name, ...opts }).filter({ visible: true }).first();
}
const button = (page, name, opts) => role(page, "button", name, opts);
const link = (page, name, opts) => role(page, "link", name, opts);
/** The open vaul sheet. */
const sheet = (page) => page.locator("[data-vaul-drawer][data-state=open]").last();

async function expectText(page, text, timeout = 8000) {
  await page.getByText(text).filter({ visible: true }).first().waitFor({ timeout });
}

/** Welcome → scan the seat (simulated camera) → confirm → Home. */
async function onboard(page) {
  await page.goto(`${BASE}/`);
  await expectPath(page, /^\/welcome$/);
  await button(page, "Link your seat").click();
  await button(page, "Start ordering").click({ timeout: 10_000 });
  await expectPath(page, /^\/home$/);
}

async function openDemo(page) {
  const url = new URL(page.url());
  url.searchParams.set("demo", "");
  await page.goto(url.toString());
  await sheet(page).getByText("Demo controls").waitFor();
}
async function closeSheet(page) {
  await page.keyboard.press("Escape");
  await page.locator("[data-vaul-drawer][data-state=open]").waitFor({ state: "detached", timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(350);
}

/** Classic Combo via the sheet: pick Large + Caramel, add. */
async function addConfiguredCombo(page) {
  await button(page, "Choose options for Classic Popcorn Combo").click();
  const s = sheet(page);
  await s.getByRole("radio", { name: /Large/ }).first().click();
  await s.getByRole("radio", { name: /Caramel/ }).first().click();
  await s.getByRole("button", { name: /Add to order|Add/ }).last().click();
  await page.locator("[data-vaul-drawer][data-state=open]").waitFor({ state: "detached", timeout: 4000 }).catch(() => {});
}

async function cartFromMenu(page) {
  await page.goto(`${BASE}/menu`);
  await addConfiguredCombo(page);
  await button(page, /^Add Coke$/).click();
  await button(page, /View order/).click();
  await expectPath(page, /^\/cart$/);
}

/** Pay with UPI from the Cart; lands on the ticket. Returns the order id. */
async function payUpi(page) {
  await button(page, /Pay|Continue to pay|Checkout/).click();
  const s = sheet(page);
  await s.getByRole("button", { name: /Pay with/ }).click();
  await expectPath(page, /^\/orders\/CF\d+$/, 12_000);
  return page.url().split("/").pop();
}

/* --------------------------------------------------------------- journeys */

const journeys = [
  {
    id: 1,
    name: "Welcome → scan seat → Home",
    async run(page) {
      await onboard(page);
      await expectText(page, /Good (morning|afternoon|evening)/);
      const st = await store(page);
      assert(st.onboarded && st.session?.bookingId === "ALU48213", "session linked");
      // Buzz-me switch is the alert preference pair.
      assert(st.preferences.alertSound && st.preferences.alertVibration, "alerts on by default");
      await expectText(page, "Screen 1 · Row G · Seat 12");
    },
  },
  {
    id: 2,
    name: "Menu → Classic Combo sheet → quick-add → Cart",
    async run(page) {
      await onboard(page);
      await link(page, "Menu").click();
      await expectPath(page, /^\/menu$/);
      await addConfiguredCombo(page);
      await button(page, /^Add Coke$/).click();
      await button(page, /View order/).click();
      await expectPath(page, /^\/cart$/);
      await expectText(page, "Classic Popcorn Combo");
      await expectText(page, /Large · Caramel/);
      const st = await store(page);
      assert(st.cartLines.length === 2, `2 cart lines, got ${st.cartLines.length}`);
      // Edit opens the product sheet on that line.
      await button(page, "Edit Classic Popcorn Combo").click();
      await sheet(page).getByRole("button", { name: /Update|Save/ }).last().waitFor();
      await closeSheet(page);
    },
  },
  {
    id: 3,
    name: "Offer → UPI → success → ticket",
    async run(page) {
      await onboard(page);
      await cartFromMenu(page);
      await button(page, /Offers|Apply offer|Add offer|Promo|coupon/i).click();
      const s = sheet(page);
      // The sheet may pre-apply the best offer; otherwise apply ALLU10 by hand.
      await s.getByText("Offers for you").waitFor();
      const apply = s.getByRole("button", { name: "Apply ALLU10" });
      if (await apply.isVisible()) await apply.click();
      await s.getByRole("button", { name: "Remove ALLU10" }).waitFor();
      let st = await store(page);
      assert(st.promoCode === "ALLU10", `ALLU10 applied, got ${st.promoCode}`);
      await s.getByRole("button", { name: "Done" }).click();
      await page.locator("[data-vaul-drawer][data-state=open]").waitFor({ state: "detached" });
      await expectText(page, /ALLU10/);
      const id = await payUpi(page);
      st = await store(page);
      const order = st.orders.find((o) => o.id === id);
      assert(order?.promoCode === "ALLU10" && order.paidAt, "order paid with promo");
      await expectText(page, order.token);
      // Back from the ticket never returns into Cart/payment.
      await page.goBack();
      await page.waitForTimeout(400);
      assert(!/\/cart$/.test(new URL(page.url()).pathname), `back went to ${page.url()}`);
    },
  },
  {
    id: 4,
    name: "Demo force ready → ready alert → collect → rate → Rewards points + activity",
    async run(page) {
      await onboard(page);
      await cartFromMenu(page);
      const id = await payUpi(page);
      let st = await store(page);
      const before = { points: st.points, status: st.statusPoints, activity: st.loyaltyActivity.length };
      await openDemo(page);
      await button(page, "Force ready").click();
      await closeSheet(page);
      const alert = page.getByRole("alertdialog");
      await alert.waitFor({ timeout: 4000 });
      await alert.getByText("Your order is ready").waitFor();
      await alert.getByRole("button", { name: "View ticket" }).click();
      await expectPath(page, new RegExp(`^/orders/${id}$`));
      await button(page, "I've collected it").click();
      await expectText(page, "How was your order?", 5000);
      await page.getByRole("radio", { name: /^5 stars/ }).click();
      await button(page, "Submit rating").click();
      await expectText(page, /Thanks|bonus points/, 5000);
      await page.waitForTimeout(800);
      st = await store(page);
      const order = st.orders.find((o) => o.id === id);
      assert(order.collectedAt && order.settledAt, "order collected and settled");
      assert(order.rating?.stars === 5, "rating saved");
      assert(st.points > before.points && st.statusPoints > before.status, `points ${before.points} → ${st.points}`);
      // Ticket is a task flow: close goes Home, then the Rewards tab.
      await link(page, "Close").click();
      await expectPath(page, /^\/home$/);
      await link(page, "Rewards").click();
      await expectPath(page, /^\/rewards$/);
      await expectText(page, new RegExp(`${id}`));
      assert(st.loyaltyActivity.length >= before.activity + 2, "earned + rating bonus in activity");
    },
  },
  {
    id: 5,
    name: "Redeem a reward (empty cart) → menu → voucher applies at checkout",
    async run(page) {
      await onboard(page);
      await link(page, "Rewards").click();
      await expectPath(page, /^\/rewards$/);
      await button(page, /^Redeem ₹50 off any order/).click();
      const s = sheet(page);
      await s.getByRole("button", { name: /^Redeem for 250 points/ }).click();
      await s.getByRole("button", { name: "Use at checkout" }).click();
      // Empty cart: the voucher is held for checkout and we're sent to the menu.
      await expectPath(page, /^\/menu$/);
      let st = await store(page);
      const v = st.vouchers.find((x) => x.rewardId === "fifty-off");
      assert(v && st.appliedVoucherId === v.id, "voucher held for checkout");
      assert(st.points === 1240 - 250, `points after redeem: ${st.points}`);
      await addConfiguredCombo(page);
      await button(page, /View order/).click();
      await expectPath(page, /^\/cart$/);
      await expectText(page, /₹50 off any order/);
      st = await store(page);
      assert(st.appliedVoucherId === v.id, "voucher still applied in the cart");
      const id = await payUpi(page);
      const after = await store(page);
      const order = after.orders.find((o) => o.id === id);
      assert(order.voucherId === v.id && order.totals.voucherDiscount === 50, `order used the voucher (${order.totals.voucherDiscount})`);
      assert(after.vouchers.find((x) => x.id === v.id).usedAt, "voucher marked used");
    },
  },
  {
    id: 6,
    name: "Counter QR: expire → refresh → simulate scan → ticket",
    async run(page) {
      await onboard(page);
      await cartFromMenu(page);
      await button(page, /Pay|Checkout/).click();
      const s = sheet(page);
      await s.getByRole("radio", { name: /counter/i }).click();
      await s.getByRole("button", { name: "Get counter QR" }).click();
      await expectPath(page, /^\/orders\/CF\d+\/qr$/);
      const id = page.url().split("/").at(-2);
      await openDemo(page);
      await button(page, "Expire QR").click();
      await closeSheet(page);
      await button(page, "Refresh QR").click();
      await button(page, "Simulate staff scan").click();
      await expectPath(page, new RegExp(`^/orders/${id}$`), 8000);
      const st = await store(page);
      assert(st.orders.find((o) => o.id === id).paidAt, "counter order paid");
      // Back from the ticket must not land on the QR (or the cart).
      await page.goBack();
      await page.waitForTimeout(500);
      assert(!/\/qr$|\/cart$/.test(new URL(page.url()).pathname), `back went to ${page.url()}`);
    },
  },
  {
    id: 7,
    name: "Payment failure (demo toggle) → retry",
    async run(page) {
      await onboard(page);
      await cartFromMenu(page);
      const lines = (await store(page)).cartLines.length;
      await openDemo(page);
      await page.getByRole("switch", { name: "Force payment failure" }).click();
      await closeSheet(page);
      await button(page, /Pay|Checkout/).click();
      const s = sheet(page);
      await s.getByRole("button", { name: /Pay with/ }).click();
      await s.getByText("Payment failed").first().waitFor({ timeout: 6000 });
      // Retry while still forced, with a double tap: fails again, nothing placed, cart intact.
      await s.getByRole("button", { name: /^Retry/ }).dblclick();
      await page.waitForTimeout(300);
      await s.getByText("Payment failed").first().waitFor({ timeout: 6000 });
      let st = await store(page);
      assert(st.orders.filter((o) => !o.seeded).length === 0, "no order placed on failure");
      assert(st.cartLines.length === lines, "cart not cleared before a successful payment");
      const devHandle = await page.evaluate(() => !!window.__cineflow);
      if (devHandle) {
        // Dev server: the bank "recovers" while the sheet is open; Retry (double-tapped) must succeed once.
        await page.evaluate(() => window.__cineflow.store.getState().setForcePaymentFailure(false));
        await s.getByRole("button", { name: /^Retry/ }).dblclick();
      } else {
        // Preview build: turn the toggle off in the demo panel, then pay again from the Cart.
        await closeSheet(page);
        await openDemo(page);
        await page.getByRole("switch", { name: "Force payment failure" }).click();
        await closeSheet(page);
        await button(page, /Pay|Checkout/).click();
        await sheet(page).getByRole("button", { name: /Pay with/ }).click();
      }
      await expectPath(page, /^\/orders\/CF\d+$/, 12_000);
      await page.locator("[data-vaul-drawer][data-state=open]").waitFor({ state: "detached", timeout: 3000 });
      st = await store(page);
      assert(st.cartLines.length === 0, "cart cleared after paying");
      assert(st.orders.filter((o) => !o.seeded).length === 1, "exactly one order placed");
    },
  },
  {
    id: 8,
    name: "Group order: friends join → lock & checkout → Cart group note",
    async run(page) {
      await onboard(page);
      await page.goto(`${BASE}/menu`);
      await button(page, /Order with friends/).click();
      await expectPath(page, /^\/group\/grp-/);
      await button(page, /Add .* to the group order/).click();
      // Scripted friends join over ~22s of app time; jump the demo clock instead of waiting.
      await openDemo(page);
      await button(page, "+5 min").click();
      await closeSheet(page);
      await expectText(page, "Priya");
      await expectText(page, "Rahul");
      await button(page, /Lock & checkout/).click();
      await expectPath(page, /^\/cart$/);
      await expectText(page, /Group order · 3 people/);
      await expectText(page, /Includes items from Priya, Rahul and you/);
      const st = await store(page);
      assert(st.group.status === "merged" && st.cartLines.length >= 4, `merged into ${st.cartLines.length} lines`);
    },
  },
  {
    id: 9,
    name: "Reorder from Orders",
    async run(page) {
      await onboard(page);
      await link(page, "Orders").click();
      await expectPath(page, /^\/orders$/);
      await button(page, /^Reorder /).click();
      await page.waitForTimeout(1200);
      const st = await store(page);
      assert(st.cartLines.length > 0, "cart refilled");
      await button(page, /View order|View cart/).click();
      await expectPath(page, /^\/cart$/);
    },
  },
  {
    id: 10,
    name: "Notifications deep-links",
    async run(page) {
      await onboard(page);
      await button(page, /^Notifications/).click();
      await expectPath(page, /^\/notifications$/);
      // The seeded offer links to the Menu.
      await button(page, /Tonight only: Interval Combo for 2/).click();
      await expectPath(page, /^\/menu$/);
      let st = await store(page);
      assert(st.notifications.find((n) => n.id === "seed-n-offer").read, "marked read");
      // A ready notification deep-links to its ticket.
      await cartFromMenu(page);
      const id = await payUpi(page);
      await openDemo(page);
      await button(page, "Force ready").click();
      await closeSheet(page);
      await page.getByRole("alertdialog").getByRole("button", { name: "I'm on my way" }).click();
      await page.goto(`${BASE}/notifications`);
      await button(page, /is ready/).click();
      await expectPath(page, new RegExp(`^/orders/${id}$`));
      // Back from a pushed screen returns to Home.
      st = await store(page);
      assert(st.notifications.some((n) => n.kind === "ready" && n.href === `/orders/${id}`), "ready notification");
    },
  },
  {
    id: 11,
    name: "You: theme override, sign out, reset",
    async run(page) {
      await onboard(page);
      await link(page, /Open profile/).click();
      await expectPath(page, /^\/you$/);
      await page.getByRole("radiogroup", { name: "Appearance" }).getByRole("radio", { name: /Lobby/ }).click();
      await page.waitForFunction(() => document.documentElement.dataset.theme === "lobby");
      await page.getByRole("radiogroup", { name: "Appearance" }).getByRole("radio", { name: /Auditorium/ }).click();
      await page.waitForFunction(() => document.documentElement.dataset.theme === "auditorium");
      const meta = await page.evaluate(() => document.querySelector('meta[name="theme-color"]').content);
      assert(meta.toLowerCase() === "#03143a", `theme-color follows theme: ${meta}`);
      await button(page, "Sign out").click();
      await sheet(page).getByRole("button", { name: "Sign out" }).click();
      await expectText(page, "Signed out");
      let st = await store(page);
      assert(st.user.status === "guest", "signed out");
      await button(page, /Reset prototype/).click();
      await sheet(page).getByRole("button", { name: "Reset everything" }).click();
      await expectPath(page, /^\/welcome$/);
      st = await store(page);
      assert(!st || (!st.onboarded && st.user.status === "member" && st.themePreference === "auto"), "state reset");
      const leftovers = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("cineflow:") && k !== "cineflow:house-lights"));
      assert(leftovers.length === 0, `side keys cleared: ${leftovers}`);
    },
  },
  {
    id: 12,
    name: "Reload mid-order keeps the derived status",
    async run(page) {
      await onboard(page);
      await cartFromMenu(page);
      const id = await payUpi(page);
      const statusText = async () => (await page.getByRole("article").first().getAttribute("aria-label")) ?? "";
      const before = await statusText();
      await page.reload();
      await expectPath(page, new RegExp(`^/orders/${id}$`));
      await page.getByRole("article").first().waitFor();
      const after = await statusText();
      assert(after.includes(id) && /placed|preparing|ready/i.test(after), `after reload: ${after}`);
      assert(before.split(",")[0] === after.split(",")[0], "same order");
      // Force ready, reload: still ready, alert not re-announced.
      await openDemo(page);
      await button(page, "Force ready").click();
      await closeSheet(page);
      await page.getByRole("alertdialog").getByRole("button", { name: "I'm on my way" }).click();
      await page.reload();
      await page.waitForTimeout(1500);
      assert(/ready/i.test(await statusText()), "ready after reload");
      assert((await page.getByRole("alertdialog").count()) === 0, "ready alert not shown again after reload");
    },
  },
  {
    id: 13,
    name: "Chrome per route (tab bar) + tab scroll memory + pushed-screen back",
    async run(page) {
      await onboard(page);
      const expectTabBar = { "/home": true, "/menu": true, "/orders": true, "/rewards": true, "/you": true, "/notifications": true, "/movies/kalki-2898-ad": true, "/search": false, "/cart": false };
      for (const [p, want] of Object.entries(expectTabBar)) {
        await page.goto(`${BASE}${p}`);
        await page.locator("main[data-screen]").first().waitFor();
        await page.waitForTimeout(400);
        const has = (await page.getByRole("navigation", { name: "Primary" }).count()) > 0;
        assert(has === want, `tab bar on ${p}: ${has}, want ${want}`);
      }
      // Menu keeps its scroll across a tab switch; re-tapping the tab scrolls to top.
      await page.goto(`${BASE}/menu`);
      await button(page, "Choose options for Classic Popcorn Combo").waitFor(); // past the loading skeleton
      await page.waitForFunction(() => document.querySelector("main[data-screen]").scrollHeight > 2000);
      await page.evaluate(() => document.querySelector("main[data-screen]").scrollTo({ top: 900, behavior: "instant" }));
      await page.waitForTimeout(200);
      await link(page, "Home").click();
      await expectPath(page, /^\/home$/);
      await link(page, "Menu").click();
      await page.waitForTimeout(1200);
      const y = await page.evaluate(() => document.querySelector("main[data-screen]").scrollTop);
      assert(Math.abs(y - 900) < 4, `menu scroll restored: ${y}`);
      // Pushed screen back pops history (Home → You → Back = Home).
      await link(page, "Home").click();
      await link(page, /Open profile/).click();
      await expectPath(page, /^\/you$/);
      await link(page, "Back").click();
      await expectPath(page, /^\/home$/);
    },
  },
];

/* ----------------------------------------------------------------- runner */

const browser = await chromium.launch({ headless: !process.env.HEADED });
let failed = 0;
for (const j of journeys) {
  if (ONLY && !ONLY.has(j.id)) continue;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: "en-IN", timezoneId: "Asia/Kolkata" });
  ctx.setDefaultTimeout(6000);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console.error: ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  const t0 = Date.now();
  try {
    await j.run(page);
    await page.waitForTimeout(300);
    if (errors.length) throw new Fail(`console errors:\n    ${errors.join("\n    ")}`);
    console.log(`✔ ${j.id}. ${j.name} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    failed++;
    console.log(`✘ ${j.id}. ${j.name}\n    ${e instanceof Fail ? e.message : (e.stack ?? e).toString().split("\n").slice(0, 4).join("\n    ")}`);
    if (errors.length && !(e instanceof Fail && e.message.startsWith("console"))) console.log(`    console: ${errors.join(" | ")}`);
  } finally {
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `journey-${String(j.id).padStart(2, "0")}.png`) }).catch(() => {});
    await ctx.close();
  }
}
await browser.close();
console.log(failed ? `\n${failed} journey(s) failed` : "\nAll journeys passed");
process.exit(failed ? 1 : 0);
