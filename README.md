# CineFlow · Allu Cinemas

A mobile-first prototype for ordering interval food from your seat at Allu Cinemas ("House Lights" redesign). Front end only: there is no backend, no real payment and no real login. All state lives in the browser (`localStorage`), and time-based behaviour runs on a demo clock you can control.

## Run it

```bash
npm install
npm run dev            # http://localhost:5173
```

The app is built for phones. Open it on a phone on the same network (`npm run dev -- --host`), or use the browser's device toolbar. On a wide screen it sits inside a centred phone frame. It can be installed to the home screen (web manifest and icons; no offline mode).

Other scripts:

```bash
npm run build      # type-check + production build (code-split, see below)
npm run preview    # serve the production build
npm run lint       # eslint
```

## Demo controls

Prototype controls live in a hidden **Demo controls** sheet. Open it with any of:

- `?demo` on any URL (for example `http://localhost:5173/home?demo`). The flag is removed once the panel opens.
- A long-press (0.7s) on the Allu Cinemas logo on Home.
- **You → Demo controls** (bottom of the You screen; open You from the avatar on Home).

| Control | What it does |
|---|---|
| **+5 min** / **Jump to interval** | Moves the demo clock. The show, the interval countdown, the "order by" time and the theme all follow it. |
| **Restart show** / **Reset clock** | Re-anchors tonight's show (it started 40 minutes ago, so the interval is about 20 minutes away) / returns to real time. |
| **Force ready** | Makes the latest active order ready now: gold ticket, ready alert, chime and vibration, notification. |
| **Expire QR** | Expires the latest pay-at-counter QR so you can try **Refresh QR**. |
| **Force payment failure** | Online payments are declined until you turn it off. Try **Retry** or **Switch method**. |
| **Kitchen speed** | Scales kitchen and delivery times (default ×0.15, so a 6-minute item is ready in about 55 seconds). Countdowns show the scaled time. |
| **Theme** | Auto (Auditorium dark during the show and interval, Lobby light otherwise), Lobby or Auditorium. The same override is in **You → Appearance**. |
| **Reset everything** | Wipes all local data and returns to Welcome. **You → Reset prototype** does the same. |

Demo bookings for "I have a booking ID": `ALU48213` (default, Kalki 2898 AD, G12), `ALU51907`, `ALU30566`. Promo codes: `ALLU10` (10% off up to ₹150), `INTERVAL50` (₹50 off above ₹349), `FIRSTSHOW` (₹75 off above ₹499, typed only) and `DIWALI25` (expired).

## Features

- **Welcome:** link your seat by scanning the seat QR (simulated camera) or typing a booking ID, then confirm the show and seat. "Buzz me" sets your order-ready alerts.
- **Home ("Tonight"):** live show progress with the interval countdown and an "order by" time, the interval deal, your usual in one tap, popular items, now showing, notifications and profile.
- **Menu:** category tabs with scroll-spy, filters (under 5 min, veg only, under ₹200), favourites, search with recent searches, sold-out items with "Notify me" (the alert fires app-wide when the item is back), quick-add steppers and a customise sheet for combos.
- **Cart and checkout:** pickup at Counter 3 or seat delivery (+₹30, free from Grandeur tier), "right away" or "ready at interval", swipe to remove with Undo, edit a line's options, offers and vouchers (best offer applied for you), pay with points, and a bill breakdown.
- **Payment:** UPI (pick your app), saved card, wallet, or pay at the counter with a 5-minute QR (refresh, change method, simulated staff scan). Failure and retry are handled without losing the cart.
- **Order ticket:** token (`A149`), a 4-step progress tracker, live ETA, queue position, timeline, staff-scan QR (tap for full screen), the gold ready state, "I've collected it", rating for bonus points, receipt and help (late order, wrong item, call staff) with a scripted chat.
- **Orders:** the live order, history with one-tap reorder, and pull to refresh.
- **Rewards:** membership card and tiers (Blue, Gold 1,000, Grandeur 1,500, Legacy 3,000 status points), redeem points for vouchers, use a voucher at checkout (held for you if the cart is empty), and an activity feed.
- **Group order:** start one from the Menu, the Cart or You. Scripted friends in your row join and add items. Split evenly or pay for everyone, then lock and check out into one cart.
- **You:** profile, sign in or out (phone, OTP and name), order-ready alert sound and vibration, veg-only by default, appearance (Auto, Lobby, Auditorium) and help.
- **Shell:** Lobby and Auditorium themes from one palette, route transitions, a cart bar or live order pill docked above the tab bar, toasts, ready alerts, a branded error screen with "Reset prototype", and scroll memory per tab.

## Code map

- `src/screens/`: one file per route. `src/screens/loaders.ts` lazy-loads them.
- `src/sheets/`: bottom sheets (product, payment, offers, help, seat, sign-in), lazy-loaded through `registry.ts`.
- `src/features/<area>/`: screen-specific pieces (home, menu, checkout, orders, account).
- `src/components/ui/`: the shared component library. `src/components/shell/`: frame, tab bar, docked slot, watchers, demo panel and error boundary.
- `src/store/`: one persisted Zustand store made of slices, with pure selectors and hooks. Order status is always derived from timestamps, never stored.
- `src/index.css`: design tokens for both themes.
- `docs/BUILD_CONTRACT.md`: the handbook for tokens, components, store API, routes and copy conventions. Read it before changing anything shared.

**Bundle.** Routes, sheets and the demo panel are code-split, and vendor code is split into long-lived chunks (`react`, `motion`, `sheet`, `qrcode`, `icons`, `app`; see `vite.config.ts`). After first paint the app prefetches every chunk while idle, so navigation doesn't wait.

## End-to-end journeys

`e2e/journeys.mjs` clicks through 13 journeys in Chromium. Each one starts from a fresh profile (empty `localStorage`) and fails on any console error:

1. Welcome, scan the seat, Home.
2. Menu, configure the Classic Combo in the sheet, quick-add, Cart, edit a line.
3. Apply an offer, pay with UPI, success, ticket (Back never returns to the Cart).
4. Force ready, ready alert, collect, rate, then Rewards shows the points and activity.
5. Redeem a reward with an empty cart, add items, then the voucher applies at checkout.
6. Counter QR: expire, refresh, simulate the staff scan, ticket.
7. Forced payment failure, retry (double-tapped), success.
8. Group order: friends join, lock and checkout, then the Cart's group note.
9. Reorder from Orders.
10. Notification deep links.
11. You: theme override (and `theme-color`), sign out, reset.
12. Reload mid-order keeps the derived status, and the ready alert doesn't repeat.
13. Tab bar per route, tab scroll memory, Back on pushed screens.

Playwright is not an app dependency. Install it anywhere outside the app:

```bash
npm i --prefix /tmp/cf-e2e playwright
npx --prefix /tmp/cf-e2e playwright install chromium

npm run dev -- --port 5190        # or: npm run build && npm run preview -- --port 5190
PLAYWRIGHT=/tmp/cf-e2e/node_modules/playwright node e2e/journeys.mjs
```

Options (environment variables): `BASE_URL` (default `http://localhost:5190`), `ONLY=3,7` (run some journeys), `SHOTS=/some/dir` (save a final screenshot of each journey), `HEADED=1`. On the dev server, journey 7 uses the dev-only store handle to test a retry that succeeds while the sheet is open. Against a preview build it re-pays from the Cart instead.

## Prototype decisions

- Classic Popcorn Combo's catalogue price is its Regular price (₹270), so the menu shows "from ₹270" and the configurator agrees.
- Seat delivery and group ordering are simulated. QR codes encode a harmless placeholder, not a payment.
- Movie posters are typographic art until the client supplies key art. Cold Coffee and Bottled Water use the designed image fallback until photos arrive.
