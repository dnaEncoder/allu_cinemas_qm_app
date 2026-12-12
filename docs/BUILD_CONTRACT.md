# CineFlow · Build Contract ("House Lights")

The handbook for screen agents. The foundation (tokens, components, store, shell) is
**stable**: build screens on top of it and do not change its APIs. If you truly need
something new, add it next to the existing code (new prop, new selector) without
breaking current callers.

- Spec: `../design-review/FABLE_DESIGN_ASSESSMENT.md` §4–6
- Import alias: `@/` → `src/`
- Check before handing off: `npm run build` and `npm run lint` must both pass with zero errors.

---

## 0. Ground rules (read first)

| Do | Don't |
|---|---|
| Use the semantic classes (`bg-surface`, `text-fg`, `bg-primary`…). They flip with the theme. | Hardcode a hex value anywhere outside `src/index.css`. |
| Use the type utilities (`text-title-1`, `text-body`…). | Use `text-[13px]` or any other arbitrary text size. |
| Put prices in `price` + a size (`price text-body`). | Put prices in Fraunces. |
| Wrap every route in `<Screen>` and give it a `<NavBar>`. | Add your own scroll container or a fixed header. |
| Open product, payment, offers, help, seat and sign-in as **sheets** with `openSheet`. | Add routes for those. |
| Read time with `useNow()` or `getNow()`. | Use `Date.now()` for anything shown to the user, because it ignores the demo clock. |
| Read order status with `getOrderStatus(order, now)` or `useOrderStatus`. | Store or mutate a status field. |
| Use lucide icons at stroke 1.75 and sizes 16, 20 or 24. | Use emoji as icons. |

### Colour rules (§4.1)
1. **Gold is never text on a light surface.** On light, gold is a fill (`bg-accent` with `text-on-accent`) or a non-text mark (`text-mark` on icons, ticks and dots). Prices are ink (`text-fg`). `text-highlight` is navy in Lobby and gold-300 in Auditorium, so it is safe for emphasised numbers.
2. **One navy slab per screen** (`bg-hero` / `<Card tone="hero">`): the session card, the ticket or the membership card. If the ticket is navy, nothing else around it is.
3. **The gold filled button is for money moments only**: Pay, Add to order, the cart bar and the Ready actions. Everything else uses `primary`, `tonal`, `outline` or `text`.
4. Links are ink, weight 600, with a chevron (`<Button variant="text">`, `<SectionHeader to>`). Never use `info` blue for links; `info` is for informational banners only.
5. Warning on light: use `bg-warning-soft` with `text-fg` and a warning dot (`<StatusChip tone="warning">`). Never use warning-coloured text.
6. Captions use `text-fg-2`. Use `text-fg-3` only at 14px and above, or for non-essential text.

---

## 1. Tokens & classes (`src/index.css`)

Themes: `:root` is **Lobby** (light). `[data-theme="auditorium"]` on `<html>` is **Auditorium** (dark). `ThemeController` sets it automatically (auto: dark during in-show and the interval), and the user can override it.

### Semantic colours (Tailwind: `bg-*`, `text-*`, `border-*`, `ring-*`, …)

| Class token | Lobby | Auditorium | Use |
|---|---|---|---|
| `bg` | ivory-50 | navy-950 | app background |
| `bg-grouped` | ivory-100 | navy-950 | grouped section background (`<Screen background="grouped">`) |
| `surface` | white | navy-900 | cards |
| `surface-raised` | white | navy-800 | sheets, popovers, toasts |
| `surface-muted` | paper-muted | ivory @ 6% | insets, image wells, skeletons |
| `chrome` | white @ 85% | navy-800 @ 85% | blurred bars (use the `glass` utility) |
| `scrim` | navy-950 @ 40% | navy-950 @ 72% | overlays |
| `fg` / `fg-2` / `fg-3` | ink / ink-2 / ink-3 | ivory / 72% / 52% | text, in three levels |
| `hairline` | sand | ivory @ 10% | borders, dividers |
| `highlight` | navy-900 | gold-300 | emphasised numbers |
| `primary` / `on-primary` | navy-900 / ivory | gold-500 / navy-950 | primary buttons, selected chips, active tab |
| `primary-pressed` | navy-950 | gold-600 | pressed |
| `accent` / `on-accent` | gold-500 / navy-950 | same | money CTAs, cart bar, Ready |
| `accent-pressed` | gold-600 | gold-600 | pressed gold |
| `accent-soft` | gold @ 14% | gold @ 16% | selected option fill |
| `mark` | gold-600 | gold-300 | **non-text** gold: ticks, icons, dots, foil |
| `tonal` / `tonal-strong` / `on-tonal` | navy @ 8% / 12% / ink | ivory @ 8% / 12% / ivory | tonal buttons, pressed rows |
| `disabled` / `on-disabled` | grey / ink-2 | ivory @ 12% / 52% | disabled states |
| `focus` | gold-500 | gold-300 | focus ring (global `:focus-visible`) |
| `hero` / `on-hero` / `on-hero-2` | navy-950 / ivory / 72% | navy-900 / … | the one navy slab |
| `hero-accent` / `hero-hairline` | gold-300 / gold-600 @ 30% | same | gold on the hero, foil border |
| `success` `warning` `danger` `info` | raw hues | lifted toward ivory | semantic text and dots |
| `*-soft` (success/warning/danger/info) | 10–12% tints | 20–22% | status chip fills |

Raw palette (static, does not flip): `navy-950/900/800`, `gold-600/500/300`, `ivory-50/100`, `ink`, `ink-2`, `ink-3`, `sand`, `paper`, `paper-muted`, `success-500`, `warning-500`, `danger-500`, `info-500`, `disabled-500`, `white`. Use these only when something must **not** flip, for example `text-navy-950` on the QR. Opacity modifiers work on everything: `bg-on-hero/10`, `ring-mark/40`.

```tsx
// Flips automatically between Lobby and Auditorium:
<div className="bg-surface border border-hairline rounded-md p-4">
  <p className="text-headline text-fg">Classic Popcorn Combo</p>
  <p className="text-caption text-fg-2">Large · Salted · Coke</p>
  <p className="price text-body text-fg">₹390</p>
</div>
// Lobby: white card, ink text. Auditorium: navy-900 card, ivory text, 10% ivory hairline.
```

### Type utilities (family, size, line height, weight and tracking are all baked in)

| Class | Size / line | Font | Use |
|---|---|---|---|
| `text-display` | 40/44 | Fraunces 600, −1% | token, points balance |
| `text-title-1` | 30/36 | Fraunces 600 | large screen titles |
| `text-title-2` | 24/30 | Fraunces 600 | sheet titles, product name in sheet, empty-state headline |
| `text-title-3` | 20/26 | Inter 650 | section headings |
| `text-headline` | 17/24 | Inter 600 | card titles, list primary, nav bar title |
| `text-body` | 15/22 | Inter 400 | body, descriptions |
| `text-card-title` | 15/20 | Inter 600 | product name on cards (use `line-clamp-2`; never truncate) |
| `text-label` | 13/18 | Inter 600 | small buttons, chips, important metadata |
| `text-caption` | 12/16 | Inter 500, +1% | timestamps, legal |
| `text-overline` | 11/16 | Inter 650, +6%, uppercase | overlines only |
| `text-tab` | 11/14 | Inter 600 | tab bar label only |
| `price` | n/a | Inter 650 + tabular | combine with a size: `price text-headline` |
| `tnum` | n/a | tabular figures | countdowns and counts |

Serif is for **names and moments** only: screen titles, product name in the sheet, token, tier name and empty-state headlines. Everything functional is Inter.

### Spacing, radius, elevation
- Spacing uses the Tailwind 4px scale. Tokens are 4, 8, 12, 16, 20, 24, 32, 40 and 56, which map to `1 2 3 4 5 6 8 10 14`.
  - Screen gutter `px-5`.
  - Between sections `space-y-8`.
  - Heading to content 12 (`SectionHeader` already includes `mb-3`).
  - Between cards in a list, and grid gap: `gap-3`.
  - Card padding `p-4`, or `p-5` for hero objects.
- Radius:
  - `rounded-xs` 8 (thumbnails)
  - `rounded-sm` 12 (inputs, tiles, md buttons)
  - `rounded-md` 16 (cards, lg buttons)
  - `rounded-lg` 24 (hero, ticket)
  - `rounded-xl` 32 (sheet top)
  - `rounded-full`
  - Nested rule: inner radius = outer radius − padding.
- Elevation:
  - Level 0 is flat: `border border-hairline`.
  - Level 1 is `shadow-raised` (product cards, hero).
  - Level 2 is `shadow-float` (bars, sheets, toasts).
  - Both shadows are `none` in Auditorium, where elevation comes from a lighter surface plus the hairline.
- Floating chrome uses the `glass` utility (85% surface + 20px blur).

### Other utilities
- `skeleton`: shimmer fill.
- `image-well-fallback`: warm tinted well.
- `ticket-notch-y` and `ticket-notch-x`: perforation masks.
- `safe-top` and `safe-bottom`.
- `no-scrollbar`.
- Animations: `animate-shimmer`, `animate-pulse-ring` (dots), `animate-halo` (rectangles), `animate-breathe` (current step), `animate-dot`, `animate-fade-in-late` (loading fallbacks: invisible for 300ms so fast loads never flash).
- Motion CSS vars:
  - Durations: `--dur-instant` 100, `--dur-quick` 180, `--dur-standard` 280, `--dur-emphasis` 420, `--dur-celebrate` 800 (ms). Use as `duration-(--dur-quick)`.
  - Easings: `ease-snap`, `ease-standard`.
- `var(--chrome-bottom)`: the height of the bottom chrome (tab bar + docked slot + safe area). `<Screen>` and `ToastHost` already use it.
- `var(--screen-footer)` (published by a `<Screen footer>`) and `var(--toast-bottom)` (published by an open `<Sheet>`, above its sticky footer) keep toasts clear of footers. Nothing to do in screens.

---

## 2. Components (`src/components/ui/`)

Import each from its own file: `import { Button } from "@/components/ui/Button"`. Every component works in both themes.

### Button: `@/components/ui/Button`
`variant`: `primary` (default) · `accent` (money only) · `tonal` · `outline` · `text` (ink + chevron) · `destructive`
`size`: `lg` 52 (default) · `md` 44 · `sm` 36

| Prop | Type | Effect |
|---|---|---|
| `loading` | boolean | 3-dot pulse; width is kept; `aria-busy` |
| `amount` | number | split layout: label left, rolling ₹ amount right |
| `leadingIcon` / `trailingIcon` | LucideIcon | icons either side of the label |
| `chevron` | boolean | trailing chevron |
| `fullWidth` | boolean | full width |

Also takes all `<button>` props and forwards its ref.

```tsx
<Button variant="accent" amount={totals.total} loading={busy} onClick={pay}>Pay</Button>
<Button variant="text" onClick={() => openSheet({ type: "offers" })}>Offers & rewards</Button>
<Link to="/menu" className={buttonClasses({ variant: "accent", fullWidth: true })}>Order for the interval</Link>
```
`buttonClasses({variant, size, fullWidth, className})` comes from `@/components/ui/button-styles`. Use it to style a `<Link>` as a button.

### IconButton: `@/components/ui/IconButton`
Round, with a 44px target. Its job is the icon-only control.
- Required: `icon`, `label`.
- `variant`: `plain` · `tonal` · `chrome` · `on-hero`.
- `size`: `md` or `sm`.
- `badge`: a number shows a count; `true` shows a dot.
- `pressed`, `filled`.

```tsx
<IconButton icon={Bell} label="Notifications" badge={unread} onClick={() => navigate("/notifications")} />
```

### Card: `@/components/ui/Card`
- `tone`: `surface` (default) · `muted` · `hero` (the one navy slab) · `accent`.
- `elevation`: `0` or `1`.
- `padding`: `none` · `sm` · `md` · `lg`.
- `radius`: `md` or `lg`.
- `interactive`: press feedback. Wrap the card in a Link or button.
```tsx
<Card tone="hero" radius="lg" padding="lg">…session card…</Card>
```

### ListRow, ListGroup: `@/components/ui/ListRow`
`ListRow`:
- `title`, `subtitle`, `leading`, `trailing`, `chevron`.
- `to` renders a Link; `onClick` renders a button.
- `destructive`, `disabled`.
- 56px minimum height.

`ListGroup` takes an optional `heading` (overline), a hairline border and dividers.
```tsx
<ListGroup heading="Account">
  <ListRow leading={<Heart size={20} strokeWidth={1.75} />} title="Favourites" to="/menu" />
  <ListRow title="Seat delivery" trailing={<Switch checked={on} onChange={setOn} label="Seat delivery" />} />
</ListGroup>
```

### Chip, Tag: `@/components/ui/Chip`
`Chip`:
- `selected` (sets `aria-pressed`), `onClick`, `icon`, `count`.
- `variant`: `toggle` or `filter`; `filter` shows a tick when selected.
- 36px visual, 44px hit area. Selected = `bg-primary`.

`Tag` is a static label: `tone` is `accent` (gold fill, used for Bestseller), `neutral` (glass) or `on-hero`.
```tsx
<Chip variant="filter" selected={vegOnly} onClick={() => setVegOnly(v => !v)} icon={Leaf}>Veg</Chip>
<Tag tone="accent">Bestseller</Tag>
```

### Stepper: `@/components/ui/Stepper`
- `value`, `onChange(next)`, `label` (the item name, used in the aria labels).
- `min=0`, `max=20`.
- `size`: `md` (44) or `sm` (36 visual, 44 targets).
- `tone`: `tonal` · `primary` · `on-accent`.
- `showRemove`: when on, the − button shows a trash icon at 1 if `min` is 0.
- The number rolls and is announced politely.
```tsx
<Stepper value={line.quantity} onChange={(n) => setLineQuantity(line.key, n)} label={product.name} size="sm" />
```

### OptionGroup: `@/components/ui/OptionGroup`
- `group` (an `OptionGroup` from data), `value: string[]`, `onChange(string[])`.
- `basePrice`: tiles then show absolute prices.
- `error`: replaces the requirement label and is announced.
- `display`: overrides the data's display hint; the default comes from `group.display`.

Roles:
- Single-select: `radiogroup` with `radio` items; arrow keys move the selection.
- Multi-select: `group` with `checkbox` items; respects `max`.
```tsx
<OptionGroup group={g} value={sel[g.id] ?? []} onChange={(v) => setSel(s => ({ ...s, [g.id]: v }))}
  basePrice={g.display === "tiles" ? product.basePrice : undefined} error={errors[g.id]} />
```

### Sheet: `@/components/ui/Sheet` (vaul)
- `open`, `onOpenChange`, `title` (always required for a11y), `hideTitle`, `description`.
- `hero`: shown above the title; scrolls with the content.
- `footer`: a sticky slot.
- `snapPoints`, `size`: `auto` (hugs content, up to 92%) or `full` (92%).
- `showClose` (default true), `dismissible`.
- Portals into the phone frame and inherits the theme. Usually you use it inside a registered sheet (see §4).
```tsx
<Sheet open={open} onOpenChange={onOpenChange} title="Payment" footer={<Button variant="accent" amount={t.total}>Pay</Button>}>…</Sheet>
```

### Ticket: `@/components/ui/Ticket`
- `order`.
- `variant`: `full` (default) or `compact`.
- `to` or `onClick`: compact only.

It derives status and the live ETA itself.

**Full** has:
- a notched perforation
- the token, which counts in
- 4-step progress
- a stub with counter or seat, item count and total, a live countdown, and a mini staff-scan QR

**Compact** is the Live Order pill and the history row.

Looks by status:

| Status | Look |
|---|---|
| `awaiting_payment` | dashed outline |
| `scheduled`, `placed`, `preparing`, `on_the_way` | navy hero |
| `ready` | gold, with a pulse; flips in |
| `collected`, `delivered` | muted, with a stamp ("Collected 8:47 PM") |
| `expired`, `cancelled` | muted, with a stamp |

```tsx
<Ticket order={order} />
<Ticket order={order} variant="compact" to={`/orders/${order.id}`} />
```

### OrderProgress, OrderTimeline: `@/components/ui/OrderProgress`
- `OrderProgress` takes `order` and `surface` (`surface` · `hero` · `accent`). It renders the horizontal 4 steps and announces changes with `aria-live`.
- `OrderTimeline` takes `order` and renders a vertical list with times. Estimates read "about 8:44 PM".

### ProductCard: `@/components/ui/ProductCard`
- `product`.
- `variant`: `grid` (2-up), `row` (dense list, 88px image on the right) or `wide` (the featured "For your show" card).
- `onOpen`: overrides the default, which is `openSheet({type:"product"})`.

It handles all of these itself:
- **Add.** Quick-add items morph into a stepper bound to the default configuration. Items with `quickAdd:false` open the sheet, and the + shows a count badge once added.
- **Favourite heart.**
- **Tag chip.** "Quick" renders as "N min".
- **Veg mark.**
- **"from ₹X".**
- **Sold out.** The image dims to 40%, a "Back at 8:30 PM" chip appears and Add becomes Notify.
```tsx
<div className="grid grid-cols-2 gap-3">{productsIn("combos").map(p => <ProductCard key={p.id} product={p} />)}</div>
```

### ProductImage: `@/components/ui/ProductImage`
- `item` (a Product or OrderLine).
- `radius`: `xs` · `sm` · `md` · `lg`.
- `dimmed`.
- `eager`.
- `size` (px): fixed square thumbnail, e.g. `<ProductImage item={p} radius="xs" size={64} />`. Omit it to fill the parent's width (cards, sheet hero). Don't wrap it in a sized `div` just to size it.

A 1:1 well with `object-cover` (the photos are square studio shots, so they fill it as rounded tiles in both themes), lazy-loaded, with alt text. With no photo it shows the designed fallback: a warm tinted well with a lucide icon.

### PosterArt: `@/components/ui/PosterArt`
- `movie`.
- `showMeta`: language and certificate overline; default true.
- `className`: size it with `w-16` or `w-full`. The aspect ratio is fixed at 2:3.

A typographic SVG made from `movie.poster` (two palette tokens plus a motif).

### Feedback & display
| Component | Path | Props |
|---|---|---|
| `Skeleton`, `SkeletonGroup` | `@/components/ui/Skeleton` | `shape`: `line` / `block` / `circle`; size it with className. `SkeletonGroup` takes `label` and adds `role=status`. |
| `EmptyState` | `@/components/ui/EmptyState` | `icon`, `title` (Fraunces), `body` (one line), `action: {label, to?, onClick?}` |
| `SectionHeader` | `@/components/ui/SectionHeader` | `title`, `to` (a real "See all" link), `actionLabel`, `subtitle`, `id`, `as` |
| `StatusChip`, `OrderStatusChip` | `@/components/ui/StatusChip` | `tone`: neutral/info/accent/success/warning/danger/primary; `dot`; `live`. `OrderStatusChip` takes `status`. |
| `VegMark` | `@/components/ui/VegMark` | `veg`, `size`: sm/md (green or red square with a dot) |
| `NumberRoll`, `AnimatedPrice` | `@/components/ui/NumberRoll` | `value`, `format`; `AnimatedPrice` takes `amount` (₹, rolling digits) |
| `Countdown` | `@/components/ui/Countdown` | `to` (app-time ms), `label` (screen-reader text), `onDone`. Renders mm:ss with `role=timer`. |
| `ProgressRing` | `@/components/ui/ProgressRing` | `value` 0..1, `size`, `stroke`, `tone`: accent/primary/on-hero/on-accent; centre content goes in `children` |
| `Avatar` | `@/components/ui/Avatar` | `name`, `size`: sm/md/lg, `to` (makes it a link) |
| `QrCode` | `@/components/ui/QrCode` | `value`, `size`, `inactive` (blurred). Always dark on ivory. Build the value with `orderQrValue(id, token)` from `@/lib/qr`. |
| `SegmentedControl` | `@/components/ui/SegmentedControl` | `value`, `onChange`, `options: {value,label,icon?,detail?}[]`, `label` (radiogroup) |
| `Switch` | `@/components/ui/Switch` | `checked`, `onChange`, `label` (role=switch) |
| `TextField` | `@/components/ui/TextField` | `label`, `hideLabel`, `hint`, `error`, `leading`, `trailing`, plus input props |
| `Logo` | `@/components/ui/Logo` | `onLongPress`. Use on Home only. |

```tsx
<p className="text-headline">Interval in <Countdown to={t.intervalStart} label="until the interval" /></p>
<AnimatedPrice amount={totals.total} className="price text-title-3" />
<ProgressRing value={getOrderProgress(order, now)} size={72} tone="on-hero"><Countdown to={order.readyAt!} /></ProgressRing>
```

### Screen & NavBar (layout)
- **`Screen`** (`@/components/ui/Screen`) is required for every route.
  - It owns the scroll container and pads the bottom for the chrome.
  - Props: `footer` (sticky bottom bar for task flows), `background` (`bg` or `grouped`), `label`.
  - Scroll memory (`./scroll-memory`): tab roots return to where you left them on a tab switch, any screen restores its offset on Back, everything else starts at the top. Re-tapping the active tab scrolls to top.
- **`NavBar`** (`@/components/ui/NavBar`) renders the page `<h1>`.
  - Props: `title`, `variant`, `back`, `close`, `onBack`, `logo` (Home only), `onLogoLongPress`, `trailing`, `subtitle`, `hideTitle`, `revealTitleAt`.
  - `variant`: `large` (root tabs; the title collapses into the bar on scroll) or `inline` (pushed screens).
  - `back`: the parent route. Back pops in-app history when there is some (the previous screen keeps its scroll), else goes to this route (deep link, reload).
  - `revealTitleAt` (px, inline only): hide the bar title until the screen scrolls past this offset. Use when the screen shows its own big title in a hero (Movie).
  - `close`: a ✕ route for task flows; the ticket closes to `/home`.
```tsx
export function OrdersScreen() {
  return (
    <Screen>
      <NavBar title="Orders" variant="large" />
      <div className="space-y-8 px-5">…</div>
    </Screen>
  );
}
// pushed:   <NavBar title="Your order" back="/menu" />
// task flow: <Screen footer={<Button variant="accent" amount={t.total}>Pay</Button>}>
```

---

## 3. Store (`src/store/`)

One persisted Zustand store made of slices.
- **Storage key:** `cineflow:house-lights`, `version` 1, with `migrate`.
- **Not persisted:** toasts, the open sheet, the ready alert, the cart bump counter and whether the demo panel is open.

```ts
import { useAppStore, getNow } from "@/store";            // state + actions; app time outside render
import { useNow, useCartTotals, … } from "@/store/hooks";  // React hooks
import { getOrderStatus, … } from "@/store/selectors";     // pure functions (state, now)
import type { SheetSpec, ToastInput } from "@/store/types";
```
Select narrowly: `const addToCart = useAppStore(s => s.addToCart)`. If a selector returns a new object, wrap it in `useShallow` (from `zustand/react/shallow`), or compute it in `useMemo`. Never return a fresh object from a plain selector; Zustand v5 will loop.

### Time: `useNow` / `getNow`
- **App time** is `Date.now() + clockOffsetMs`; the demo panel shifts that offset.
- **`useNow(intervalMs = 1000)`** returns app time and re-renders every interval. Values are bucketed, so sibling components agree. Use `useNow(30_000)` for slow things.
- **`getNow()`** is for event handlers.
- **All order and session timestamps are in app time.**
- **`timeScale`** (default 0.15) multiplies kitchen durations only, so a 6-minute item is ready in about 55 seconds. Countdowns show the *real* remaining time.

### session
| State | Actions |
|---|---|
| `onboarded`, `session: SeatSession \| null`, `sessionAnchor` (show start), `clockOffsetMs`, `timeScale`, `themePreference: 'auto'\|'lobby'\|'auditorium'` | `linkSession(bookingId?)` returns the session, or null if the booking is unknown. Demo IDs are ALU48213 (default), ALU51907 and ALU30566. The first link anchors the show so it started 40 minutes ago, which puts the interval about 20 minutes away. |
| | `completeOnboarding()`, `restartShow()`, `setThemePreference(p)`, `setTimeScale(n)`, `shiftClock(ms)`, `resetClock()` |

Selectors and hooks:
- **`getSessionTimeline(state, now)`** returns `{ session, movie, phase, showStart, intervalStart, intervalEnd, showEnd, progress, intervalStartAt, intervalEndAt, msToInterval, msLeftInInterval, orderBy, canScheduleForInterval }`, or null.
  - `progress` and the two `…At` fields are 0..1 values for the show bar.
  - `orderBy` = interval start − 8 minutes.
- **`getPhase(state, now)`** returns `'pre-show'|'in-show'|'interval'|'post-show'`.
- **`getCounterLoad(timeline, now)`** returns `{level, waitMin, counter, label}`, for example "Counter 3 is busy · about 9 min".
- **`seatText(session)`** returns a string like "Screen 1 · G12".
- **Hooks:** `useSessionTimeline()`, `usePhase()`, `useResolvedTheme()`.

### cart
Lines are keyed by product + selections (`lineKeyFor`). Adding an identical configuration merges into the existing line.

| State | Actions |
|---|---|
| `cartLines: CartLine[]`, `fulfilment: 'pickup'\|'seat'`, `schedule: 'asap'\|'interval'`, `appliedVoucherId`, `promoCode`, `pointsToRedeem`, `paymentMethod` | `addToCart(productId, selections?, qty=1)`. Defaults are used if `selections` is omitted. Returns the line. Bumps the cart bar. |
| | `setLineQuantity(key, n)` (0 removes), `incrementLine`, `decrementLine`, `removeLine(key)` (returns the line, for Undo), `restoreLine(line)`, `updateLineSelections(key, sel)`, `clearCart()` |
| | `setFulfilment`, `setSchedule`, `applyVoucher(id\|null)`, `applyPromo(code)`, `removePromo()`, `setPointsToRedeem(n)`, `setPaymentMethod(m)`. Apply functions return `{ok, message}`. `applyPromo` accepts ALLU10 (10%, max ₹150). Points redeem in steps of 100, worth ₹0.25 each. |

**Totals:** `useCartTotals()` (or `computeCartTotals(state, now)`) returns `{ itemCount, subtotal, tax, deliveryFee, voucherDiscount, promoDiscount, pointsDiscount, discount, total, prepMinutes }`.
- `tax` is 5%.
- `deliveryFee` is ₹30 for seat delivery, waived for Grandeur and above.
- Discounts apply in the order voucher, then promo, then points. Each is capped, so the total never goes below 0.

**Other helpers:**
- `checkVoucher(voucher, lines, now)` returns `{ok, discount, reason}`.
- `useCartCount()`.
- `useProductCartQuantity(id)`.
- `defaultLineKey(productId)`.

**Undo pattern:**
```ts
const line = removeLine(key);
if (line) showToast({ message: "Removed", action: { label: "Undo", onAction: () => restoreLine(line) } });
```

### orders
`orders: Order[]`, newest first. Two past orders are seeded.

The `id` (`CF` + 5 digits) and `token` (`A` + 3 digits) are generated **once** at creation and reused everywhere, including the QR.

| Action | Behaviour |
|---|---|
| `placeOrder(method)` | Creates the order from the cart and returns `Order \| null`. Consumes the voucher and points, clears the cart and remembers the method. **Counter:** no `paidAt`, and `expiresAt` = now + 5 min, so the status is `awaiting_payment`. **Online:** `paidAt` = now, and the kitchen times are computed. |
| `payAndPlaceOrder(method)` | Waits about 1.4s, honours the demo `forcePaymentFailure`, then calls `placeOrder`. Returns `{ok:true, order} \| {ok:false, error}`. |
| `confirmCounterPayment(id)` | Sets `paidAt` and schedules the kitchen. |
| `markCollected(id)` | Sets `collectedAt` and calls `settleOrder`. |
| `settleOrder(id)` | Idempotent. Awards `max(20, round(total/15))` points, plus a notification and a toast. |
| `reorder(id)` | Refills the cart and returns the number of lines added. |
| `rateOrder(id, stars, tags?)` | The first rating earns +10 points. |
| `cancelOrder(id)` | Allowed only while awaiting_payment, expired, scheduled or placed. Restores the voucher and points. Returns a boolean. |
| `refreshQr(id)` | `expiresAt` = now + 5 min. The id and token stay the same. |
| `markReadyAnnounced(id)` | Used by the watcher. |

**Derived status:** `getOrderStatus(order, now)` or `useOrderStatus(order)`. It is never stored.
```
cancelledAt                                     → cancelled
no paidAt: now ≥ expiresAt ? expired : awaiting_payment
pickup: collectedAt ≤ now                       → collected
seat:   collectedAt or deliveredAt ≤ now        → delivered   (seat auto-delivers)
readyAt ≤ now                                   → ready (pickup) | on_the_way (seat)
prepStartAt ≤ now                               → preparing
else                                            → scheduled (schedule=interval) | placed
```
Kitchen timing comes from `kitchenTimes(paidAt, order)`:
- `prepStartAt` = `paidAt` + accept time (1 minute × scale). Scheduled orders start at `scheduledFor` − prep instead.
- `readyAt` = `prepStartAt` + prep (max item prep in minutes × scale).
- Seat orders: `deliveredAt` = `readyAt` + 4 minutes × scale.

| Helper | Returns |
|---|---|
| `ORDER_STATUS_META[status]` | `{label, short, tone}` |
| `getOrderEta(o, now)` | `{kind, targetAt, msLeft}` |
| `getOrderProgress(o, now)` | 0..1 |
| `getOrderSteps(o, now)` | `OrderStep[]` |
| `getQueueInfo(o, now)` | `{ordersAhead, label}`, e.g. "4 orders ahead of you" |
| `getActiveOrders(orders, now)` | active orders |
| `getLiveOrder(orders, now)` | the order for the Live pill |
| `isActiveStatus(s)` | boolean |
| `fulfilmentLabel(f)` | display string |

Hooks: `useOrder(id)`, `useOrderStatus(order)`, `useActiveOrders()`, `useLiveOrder()`.

### loyalty
| State | Actions |
|---|---|
| `points` (spendable, starts at 1240), `statusPoints` (earned only; tier comes from this), `vouchers: Voucher[]`, `loyaltyActivity` (seeded, then real events) | `redeemReward(rewardId)` returns `{ok:true, voucher} \| {ok:false, reason}`. It deducts points and creates a voucher. |
| | `addPoints(delta, label, kind, orderId?)` is low-level. |

- **Tiers** (`TIERS` in `@/data/rewards`): Blue 0, Gold 1000, Grandeur 1500, Legacy 3000.
- **`getTierInfo(statusPoints)`** or **`useTierInfo()`** returns `{tier, next, progress, pointsToNext}`.
- **`getUsableVouchers(vouchers, now)`**.
- **Catalogue:** `REWARDS`, `getReward(id)`.
- A voucher is applied with `applyVoucher(id)` and consumed by `placeOrder`.

### notifications
| State | Actions |
|---|---|
| `notifications: AppNotification[]` (`{id, kind, title, body, at, read, href?}`) | `pushNotification({kind,title,body,href?})`, `markNotificationRead(id)`, `markAllNotificationsRead()` |

Use `useUnreadCount()` for the unread count.

Notifications are generated by events:
- ready / on the way (the watcher)
- points earned (`settleOrder`)
- the interval deal, once per show (the watcher)
- seeded offers

### user
| State | Actions |
|---|---|
| `user: {status:'guest'\|'member', name, phone}`. Default: member "Arjun". `favourites: string[]` | `signIn(name, phone)`, `signOut()`, `toggleFavourite(id)` (returns the new state) |

Hooks: `useIsFavourite(id)`, and `useUsual()`, which returns `{productId, selections, count}`: the most-ordered configuration, falling back to the Classic Combo.

### group
| State | Actions |
|---|---|
| `group: GroupOrder \| null` | `startGroup()` returns the id; navigate to `/group/:id`. `addGroupItem(productId, sel?, qty)`, `removeGroupItem(itemId)`, `mergeGroupIntoCart()` (returns the number of items), `endGroup()` |

`useGroupView()` returns `{participants (with subtotal and itemCount), items, total, itemCount, stillActive, status}`.
- Scripted friends join over about 20 seconds: **Priya · G13** at 4s and **Rahul · G14** at 9s.
- Their items appear at 7, 12, 16 and 22 seconds.
- All of this is derived from `createdAt`, so it survives a reload.
- To add to the group from the product sheet: `openSheet({type:"product", productId, target:"group"})`.

### ui (not persisted)
| State | Actions |
|---|---|
| `toasts` (a queue; the host shows the head), `sheet: SheetSpec \| null`, `readyAlertOrderId`, `cartBump` | `showToast({message, tone?: 'neutral'\|'success'\|'error', action?: {label, onAction}, durationMs?})`, `dismissToast(id)`, `openSheet(spec)`, `closeSheet()`, `showReadyAlert(id)`, `dismissReadyAlert()` |

### demo
| State | Actions |
|---|---|
| `demoOpen`, `forcePaymentFailure` | `setDemoOpen(b)`, `setForcePaymentFailure(b)`, `jumpClock(ms)`, `jumpToInterval()`, `forceOrderReady(id?)`, `expireQr(id?)`, `resetEverything()` |

`forceOrderReady` and `expireQr` default to the latest relevant order.

`resetEverything()` also removes every other `cineflow:*` localStorage key (recent searches, notify-me requests, last UPI app) and dispatches `RESET_EVENT` (`"cineflow:reset"`, exported from `@/store`) on `window` so module-level caches drop their data. If you add a side list outside the store, listen for it.

In dev builds the store is on `window.__cineflow.store` (used by `e2e/journeys.mjs`; not present in production builds).

### Data & lib
| Module | Exports |
|---|---|
| `@/data/products` | `PRODUCTS` (18 items), `CATEGORIES` (ordered `{id,label}`), `getProduct`, `productsIn(cat)`, `FEATURED_PRODUCT_ID`, `POPULAR_PRODUCT_IDS`, `DEFAULT_USUAL_PRODUCT_ID` |
| `@/data/movies` | `MOVIES`, `getMovie` |
| `@/data/session` | `THEATRE`, `DEMO_BOOKINGS`, `findBooking`, `seatLabel`, `scheduleFor`, `SEAT_DELIVERY_FEE`, `TAX_RATE`, `PROMO_CODE`, `COUNTER_QR_VALID_MS`, `ORDER_BY_LEAD_MIN` |
| `@/data/rewards` | `TIERS`, `REWARDS`, `getReward`, `POINT_VALUE_INR`, `POINTS_STEP`, `pointsForOrder`, `RATING_BONUS_POINTS` |
| `@/lib/options` | `defaultSelections`, `unitPriceFor`, `lineKeyFor`, `describeSelections` ("Large · Salted · Coke"), `groupRequirementLabel`, `validateSelections`, `hasFromPrice`, `isProductAvailable(p, now, anchor)`, `backInStockAt` |
| `@/lib/format` | `formatINR` (₹1,265 or −₹30), `formatDelta` (+₹60), `formatClock` (8:47 PM; `{ seconds: true }` → 8:47:05 PM, used by the order timeline when demo-speed steps share a minute), `formatDay`, `formatCountdown` (04:12), `formatMinutes`, `formatRelative`, `formatRuntime`, `formatPoints`, `greetingFor`, `pluralise` |
| `@/lib/motion` | `instant`, `quick`, `standard`, `emphasis`, `celebrate` transitions; `DURATION`; `EASE_*`; `pushVariants`; `fadeVariants` |
| other `@/lib/*` | `fakeFetch(ms?, value?)` (300–600ms latency); `useSimulatedLoading(ms)` (a hook in `@/store/hooks`, for skeletons); `cn(...)` (clsx); `playChime`, `buzz` (from `chime`) |

**Copy conventions (keep these identical on every screen):**
- Token: `A149`, no space, Fraunces where it's the hero.
- Seat: full identity `Screen 1 · Row G · Seat 12` (session card, seat sheet, welcome); everywhere else `Seat G12`, or `Screen 1 · Seat G12` with the screen. Never a bare `G12`.
- Counter: `Counter ${THEATRE.counter}` (never hardcode the number).
- Money: always `formatINR` (₹1,265, −₹30); prices in `price` + a size.
- Offers named in copy must exist in `PROMOS` / `REWARDS` / products (no invented discounts).

Product model notes:
- Option groups are `{id, name, type: single|multi, required, min, max, display: tiles|chips|rows, options:[{id,name,priceDelta,default?}]}`.
- Cards show "from ₹X" when `hasFromPrice(p)`.
- `quickAdd:false` means Add opens the sheet. This applies to the Classic Combo and the Interval Combo.
- Chicken Hot Dog is sold out until 70 minutes after show start.

---

## 4. Sheets

Sheets are opened through the `ui` store and rendered by `SheetHost` in the shell.

```ts
const openSheet = useAppStore(s => s.openSheet);
openSheet({ type: "product", productId: "classic-popcorn-combo" });
openSheet({ type: "product", productId, lineKey });          // edit a cart line
openSheet({ type: "product", productId, target: "group" });  // add to group order
openSheet({ type: "payment" });
openSheet({ type: "offers" });
openSheet({ type: "help", orderId });
openSheet({ type: "seat" });
openSheet({ type: "sign-in" });
// close: useAppStore.getState().closeSheet()  (or the `close` prop inside a sheet)
```

| type | File (replace the stub) | Notes |
|---|---|---|
| `product` | `src/sheets/ProductSheet.tsx` | Customise: image hero, option groups, quantity + "Add to order ₹X" footer. Supports `lineKey` and `target`. |
| `payment` | `src/sheets/PaymentSheet.tsx` | Methods, hold-to-pay, processing, failure + retry (`payAndPlaceOrder`). Counter → `placeOrder("counter")` → `/orders/:id/qr`. Success → `/orders/:id` with `replace`. |
| `offers` | `src/sheets/OffersSheet.tsx` | Vouchers, points, promo, best offer. |
| `help` | `src/sheets/HelpSheet.tsx` | Late / wrong item / call staff → simulated chat. |
| `seat` | `src/sheets/SeatSheet.tsx` | Seat & show; change seat via `linkSession`. |
| `sign-in` | `src/sheets/SignInSheet.tsx` | Phone → OTP → name → `signIn`. |

Each sheet file exports a component with `SheetComponentProps<"type">` (from `@/sheets/types`), which receives `{ spec, open, onOpenChange, close }`. It must render `<Sheet open={open} onOpenChange={onOpenChange} …>`. The host keeps the last `spec` mounted, so the close animation still has content. To reset local state per item, key an inner body on the spec (see the ProductSheet stub).

**Adding a sheet:**
1. Add a variant to `SheetSpec` in `src/store/types.ts`.
2. Create `src/sheets/<Name>Sheet.tsx`.
3. Add a loader for it in `src/sheets/registry.ts` (sheets are code-split with `React.lazy`; `SheetHost` wraps each in `<Suspense>`, and the Shell prefetches every sheet chunk on idle).

---

## 5. Routes (`src/App.tsx`) and the stub file each maps to

| Route | File | Chrome |
|---|---|---|
| `/welcome` | `src/screens/WelcomeScreen.tsx` | none. First-run guard: not onboarded → redirected here. Call `completeOnboarding()` (or `linkSession(id)` then `completeOnboarding()`), then `navigate("/home", {replace:true})`. |
| `/home` | `src/screens/HomeScreen.tsx` | tab, docked. Logo (long-press opens the demo panel), avatar → `/you`, bell → `/notifications` |
| `/menu` | `src/screens/MenuScreen.tsx` | tab, docked |
| `/search` | `src/screens/SearchScreen.tsx` | task, no tab bar |
| `/cart` | `src/screens/CartScreen.tsx` | task, no tab bar. Pay opens `payment`. |
| `/orders` | `src/screens/OrdersScreen.tsx` | tab, docked |
| `/orders/:orderId` | `src/screens/OrderTicketScreen.tsx` | task. Close → `/home` (never back into payment). |
| `/orders/:orderId/qr` | `src/screens/CounterQrScreen.tsx` | task |
| `/rewards` | `src/screens/RewardsScreen.tsx` | tab, docked |
| `/you` | `src/screens/YouScreen.tsx` | tab bar. Back → `/home`. Has the discreet "Demo controls" button. |
| `/movies/:movieId` | `src/screens/MovieScreen.tsx` | tab bar. Back → `/home`. |
| `/notifications` | `src/screens/NotificationsScreen.tsx` | tab bar. Back → `/home`. |
| `/group/:groupId` | `src/screens/GroupScreen.tsx` | task. Back → `/menu`. |
| `/` | `src/screens/LauncherScreen.tsx` (outside the Shell) | Launcher linking to `/home`, `/counter` and `/admin` with full page loads. Uses hero tokens only. |
| `*` | redirect → `/home` | |

Chrome visibility lives in `src/components/shell/route-config.ts`:
- **Tab bar:** tab roots plus `/you`, `/movies/:id` and `/notifications`.
- **Docked slot:** tab roots only. It shows the gold cart bar when the cart has items, otherwise the Live Order pill.

Keep each screen's export name. Screens are code-split: `src/screens/loaders.ts` maps each to a dynamic import by name, `App.tsx` wraps them in `React.lazy`, and the Shell renders the outlet inside `<Suspense fallback={<RouteFallback/>}>` (within the route-transition layer) plus a per-route `ErrorBoundary`. After first paint the Shell prefetches every route and sheet chunk on idle, so navigation doesn't wait. **Adding a route:** add a loader, a `lazy()` const and a `<Route>`; add it to `PREFETCH_ORDER`.

Vendor chunks (`vite.config.ts` → `build.rolldownOptions.output.codeSplitting.groups`): `react` (react, react-dom, router), `motion`, `sheet` (vaul + Radix, loads with the first sheet), `qrcode`, `icons` (lucide, tree-shaken), `app` (components/ui except Sheet, store, data, lib).

### Shell (already built; don't re-implement)

| Component | What it does |
|---|---|
| `Shell` | Lays out the frame, chrome, route transitions and overlays. |
| `AppFrame` | Phone frame on desktop, full-bleed on mobile. Also the portal root. |
| `ThemeController` | Sets `data-theme` and `theme-color`. |
| `TabBar` | The four tabs. |
| `DockedSlot` | Cart bar or Live Order pill, bump animation, and the `--chrome-bottom` variable. |
| `OrderWatcher` | When an order turns ready or on the way, fires the ready alert, a notification, the chime and vibration (honouring `preferences.alertSound` / `alertVibration`, which the Welcome "Buzz me" switch and You both set). Settles points on collection. Sends the interval deal (the featured combo + ALLU10, real data only). Runs the global "back in stock" watcher for notify-me requests. |
| `ReadyAlert` | Gold flip and pulse. Buttons: "I'm on my way" / "View ticket". |
| `DemoPanel` | Opened by `?demo` (the flag is then removed from the URL), a long-press on the Home logo, or the button in You. Lazy-loaded on first open. |
| `SheetHost` | Renders the registered sheets. |
| `ToastHost` | Toasts at the bottom, above the docked slot, a Screen footer or an open sheet's footer. Tapping a toast doesn't dismiss the sheet under it. |
| `RouteFallback` | Suspense skeleton for a loading route (large-title or inline shape); hidden for its first 300ms. |
| `ErrorBoundary` | Branded crash screen ("Try again" / "Reset prototype"). One around the app, one per route (resets on navigation). Also catches failed chunk loads. |

---

## 5b. Counter dashboard (`/counter`, staff side)

A full-screen staff tool for a landscape tablet or desktop at the counter. It renders **outside** `<Shell>` (no phone frame, tab bar or sheets) and is its own lazy chunk (`CounterApp`).

- **Status:** a UI exploration. It is self-contained: `src/counter/store.ts` is a separate, **in-memory** Zustand store (`useCounter`) with seeded mock orders (`seed.ts`) and simulated arrivals from the app. It does **not** read or write the customer store yet.
- **Order model:** staff actions drive every stage (`Stage` in `src/counter/types.ts`): `unpaid → preparing`, `scheduled → new → preparing → ready → done` (pickup), and `ready → out → done` (seat). Interval pre-orders release onto the board 10 min before their interval.
- **Guest side:** every guest-facing step logs a `notify` event that uses the same copy as `OrderWatcher` (`readyNotice`, `onTheWayNotice`, `nudgeNotice` in `seed.ts`). The drawer's "What the guest sees" panel shows the guest's order status and their last or next push.
- **Time:** uses the wall clock (`useTick` in `src/counter/selectors.ts`), not the demo clock.
- **Theme:** sets `data-theme` on `<html>` itself (Lobby by default, toggle in the top bar).
- **Files:** `src/counter/**` only. The only shared edit is the `/counter` route in `App.tsx`.
- **To wire it to the customer app later:** add cross-tab sync (a `storage` listener that calls `useAppStore.persist.rehydrate()`), plus a "counter-controlled kitchen" mode so `placeOrder` and `confirmCounterPayment` stop auto-scheduling `prepStartAt`/`readyAt`. Then map the counter actions onto `confirmCounterPayment`, `forceOrderReady` and `markCollected`.

## 5c. Back office (`/admin`, manager side)

A full-screen desktop tool (1280 px and wider) for the venue manager. It renders **outside** `<Shell>` as its own lazy chunk (`AdminApp`). Plan: `design-review/ADMIN_DASHBOARD_PLAN.md`. Reference gallery: `/admin/_kit` (dev only), which renders every chart and UI component on the real dataset.

### Files and ownership
- **Foundation (F, done; additive edits only):** `src/admin/{AdminApp.tsx, shell/**, state/**, data/**, metrics/**, charts/**, ui/**, kit/**}`.
- **Stream A:** `pages/{overview,sales,operations,guests,alerts}/**`, plus `pages/shared/ItemDrawer.tsx` and `pages/shared/IntervalDrawer.tsx`.
- **Stream B:** `pages/{footfall,explore}/**`.
- **Stream C:** `pages/{menu,discounts,shows,recipes,inventory,settings}/**`, plus `pages/shared/ShowDrawer.tsx`.
- Each stub keeps its **default export** and path. Pages never edit shared files. A stream that needs a new metric **appends** a `registerMetric(...)` call in its own folder; it never edits `registry.ts`.
- Outside `src/admin`, the back office touches three things: the lazy `/admin/*` route in `App.tsx`, the `--viz-*` block in `index.css`, and this section.

### Routes (`AdminApp.tsx`)
`/admin` (Overview) · `alerts` · `sales` · `operations` · `footfall` · `guests` · `explore` · `menu` · `discounts` · `discounts/:code` · `shows` · `recipes` · `recipes/:productId` · `inventory` · `settings` · `_kit`. Unknown paths redirect to `/admin`. The nav lives in `shell/nav.ts` (`NAV`, `navItemFor`). Each item carries a filter `mode`, which decides what the FilterBar shows: `full`, `day`, `manage` or `none`.

### Tokens (chart only, `index.css`)
Charts use these tokens. UI chrome never does.
- **Categorical slots:** `--viz-1..4`, in fixed order (navy, gold, light navy, dark gold), plus `--viz-other`.
  - Lobby values: `#214f9b #c18a21 #5788da #825b00`.
  - Auditorium values: `#6b9ef2 #c78d28 #3566b8 #886108`.
- **Other ramps and roles:**
  - `--viz-seq-a-1..7`: navy sequential.
  - `--viz-seq-b-1..7`: gold sequential.
  - `--viz-ord-1..5`: ordinal.
  - `--viz-div-neg-*`, `--viz-div-mid`, `--viz-div-pos-*`: diverging.
  - `--viz-ghost`: compare marks.
  - `--viz-grid`, `--viz-axis`: gridlines and axes.
  - `--viz-surface`: the plot surface.
- **Plot well:** in Auditorium, every plot sits in `.adm-plot-well` (navy-950). Marks that sit off the well (sparklines, meters, bullets) use slots 1–2 only.
- **Colour follows the entity, never its rank:** call `slotFor` / `colorFor(dimension, id)` from `charts/palette.ts`. The dimensions are `screen`, `movie`, `channel` and `payment`. Unknown entities fold to "other".
- **Validation:** all `--viz-*` values pass `validate_palette.js`: light against `#ffffff`, dark against `#03143a`, adjacent pairs and `--pairs all`, plus both ordinal ramps.
- **Text in charts:** text uses the text inks (`fg`, `fg-2`, `fg-3`), never series colours. Gold and warning are never text on light surfaces.

### Clock, URL and filters
- **Clock (`state/clock.ts`):**
  - `appNow()` / `useAppNow()` return the demo time: the fixed `?now=` or the wall clock, plus an offset.
  - `useClock` exposes `setFixed`, `shift(ms)` and `resetOffset`. It ticks every 15 s.
  - The trading day runs from 02:00 to 02:00 (`tradingIsoOf`).
  - `?now=2026-12-11T19:42` gives a live Friday evening.
- **Global params (`state/filters.ts`):**
  - `r`: range. Presets are `today`, `yesterday`, `7d`, `28d`, `90d` and `mtd`, or a custom `YYYY-MM-DD~YYYY-MM-DD`.
  - `c`: compare mode. Values are `prev`, `4w` and `none`.
  - `s`: screens. `m`: movies. `ch`: channels.
  - `g`: grain. `now` and `seed` also ride in the URL.
  - Defaults are `r=28d`, `c=prev`, `seed=1`, and default values are omitted from the URL.
  - `const [params, update] = useGlobalParams()` reads them, and `update(patch)` writes them. `useGlobalSearch()` returns the global part of the query string, so append it to every in-admin link.
  - Page-local params (`const [v, setV] = usePageParam(key, fallback)`; set `null` to clear) never leak to other pages.
  - The global string is mirrored to sessionStorage (`cf-admin-filters`), so a bare `/admin/...` restores the filters.
- **Compare:**
  - `prev` shifts the range back by ceil(len/7)×7 days, so weekdays line up.
  - A range ending today is cut at the same time of day.
  - `4w` shifts the range back 28 days.
  - A single-day Today range compares against the usual day: the mean of the last 4 same weekdays up to the same time, with additive metrics divided by 4.

### Data → metrics → hooks
- **Dataset:** `getDataset(seed, tradingIso)` in `data/dataset.ts` returns 91 trading days, with today at index 90. It is deterministic per (seed, day).
  - Today's slice is revealed up to `now`.
  - Manage edits reprice the slice from the moment they were made (`liveStates`).
  - Products created in the admin have no history; every view tolerates that.
- **Registry (`metrics/registry.ts`, 134 metrics):** each entry is a `MetricDef`:
  ```ts
  { id, name, short?, group, definition, formula, sources: SourceId[], unit,
    format(v), direction: "up"|"down"|"neutral", epsilon?, additive, grains: Grain[],
    kind: "scalar"|"split"|"distribution"|"relationship"|"label",
    compute?(acc, ctx) => number|null, target?(settings), appears: string[],
    split?, relation?, appOnly?, venueWide?, grainNote?, estimate? }
  ```
  - Look entries up with `getMetric(id)`, `hasMetric`, `metricValue(id, acc, ctx)`, `grainReason(id, grain)` (a reason string, or null if the grain is valid), `scalarMetrics()`, `commonGrains(ids)` and `grainLabel(g)`.
  - Add a metric with `registerMetric(def)`. Ids must be unique; a duplicate id is silently ignored, so pick a fresh one.
- **Hooks (`metrics/hooks.ts`):** all read the shared `AdminData` context, which carries:
  - the data: `ds`, `ctx`, `range`, `filters`;
  - comparison: `compare`, `compareLabel`;
  - time: `grain`, `now`, `isLive`;
  - `stale`: true while a filter change is recomputing. Apply `useStaleClass()` to dim content.

  | Hook | Returns |
  |---|---|
  | `useMetrics(ids, opts?)`, `useMetric(id)` | `MetricValue {value, display, compare, delta{text,tone,dir}, spark[], na?, target?}` |
  | `useSeries(id, grain?, opts?)` | `{grain, points[{t,v}], compare[], compareLabel}` |
  | `useBreakdown(id, by, {sort, limit, includeEmpty})` | `BreakdownRow[]` (with delta) |
  | `useGrid(id, rows, cols)` | `{rows, cols, cells}` for heatmaps |
  | `usePoints(xId, yId, by)` | `ScatterPoint[]` |
  | `useAggregate(by, by2?)` | the raw `Map<key, Acc>` |
  | `useAlerts()`, `useMovers()` | from `metrics/alerts.ts` and `metrics/movers.ts` |

  - `opts.filters` patches the global filters for a single call. It is how cross-filtering and the "Interval only" view work.
  - Every hook has a pure `computeX(d, ...)` twin for code outside React.
  - Aggregates come from an LRU cache keyed on (dataset, revision, clock, filters, grain). A filter change recomputes in about 10 ms.
- **Helpers:** `metrics/derived.ts` provides `bestSph`, `itemRateAt`, `expectedSlots`, `collisionLoad`, `intervalQueuePeak`, `intervalQueueWait`, `intervalQueueWaitP90` and `guestTable`.
- **Formats:** `metrics/format.ts` provides `inr`, `inrCompact`, `pct`, `pp`, `count`, `mss` (m:ss), `clock`, `dateShort` and `dateRange`. It uses Indian grouping and `MINUS`.
- **Invariants:** `data/invariants.ts` runs 13 checks, which pass on seeds 1–3. They run in the console in dev and appear on `_kit`.

### Store (`state/store.ts`, `useAdminStore`)
- **Revisions:** every edit is a revision that folds over the seed. `undo(revId)` removes exactly that edit. Each action returns its `revId`, except `createProduct`, which returns the new id. Actions show a toast with Undo unless called with `{silent:true}`. `useStoreSnapshot()` exposes the current Draft (`catalog`, `ingredients`, `recipes`, `discounts`, `showOverrides`, `settings`).
- **Actions:**
  - **Menu:** `setPrice(id, ₹)`, `setAvailable(id, bool, {soldOutUntil?})`, `setOptionDelta(id, "group:option", ₹)`, `setPrepMinutes`, `updateProduct(id, patch)`, `createProduct(input) → id`, `archiveProduct(id, archived?)`.
  - **Costing:** `setIngredientCost(ingId, unitCost)`, `updateIngredient`, `addIngredient`, `setRecipeLine(productId, ingId, qty, optionKey?)`, `setWastage`, `setRecipe`.
  - **Discounts:** `createDiscount(def)`, `updateDiscount(code, patch)`, `setDiscountStatus(code, status)`.
  - **Shows:** `setShowOverride(showKey, patch)`.
  - **Settings and alerts:** `updateSettings(label, fn)`, `setAlertRule`, `snoozeAlert`, `dismissAlert`, `restoreAlert`.
  - **General:** `commit(kind, label, apply)`, `undo(revId)`, `undoLast()`, `resetDemo()`.
- **When edits take effect:**
  - Costs and recipes re-cost history immediately: margins are reported at today's costs.
  - Price, availability, option, product and discount edits apply to orders placed after the edit. This is visible on `_kit` → Propagation.

### Chart kit (`charts/index.ts`)
- **Forms:**
  - `LineChart`: `series`, `area`, `band`, `annotations`, `shade`, `target`, `endLabels`, `onBrush`, `hoverT`/`onHoverT` (synced crosshair), and `compareLabel`. A series point is `{t, v}`; a series with `ghost:true` is the compare period.
  - `BarChart`: `data` (`{key, label, value, compare?}`), `orientation`, `dimension`, `onSelect`/`selectedKey`, `maxBars`.
  - `StackedBar`, `SegmentedBar`.
  - `Scatter`: `points` (`{id, x, y, size?, colorKey?, label?}`), `trend`, `quadrants`, `labelIds`, `medians`, `log`, `onBrush`.
  - `Heatmap`: `rows`, `cols`, `cells`, `scale` (`seq-a`, `seq-b` or `diverging`), `mid`.
  - `Funnel`, `Histogram` (with `markers`), `Dumbbell`, `MeterList`, `Bullet`, `Sparkline`.
  - `SmallMultiples` (shared y, synced crosshair; use it instead of dual axes), `FlowDiagram`, `Timeline`, `FloorPlan`.
- **Common props on every form:**
  - `tableView`: renders an accessible table instead of the plot.
  - `ariaLabel`.
  - `well`: defaults to true.
  - A `*Format(v)` formatter from `metrics/format`.
  - Hover tooltips and keyboard navigation (arrow keys, Home and End) are built in.
- **Building blocks:**
  - `ChartFrame`: a responsive SVG plus the plot well.
  - `Legend` + `useIsolate`: click a legend entry to isolate its series.
  - `ChartTooltip`, `TipTitle`, `TipRow`, `TipNote`.
  - Text measurement: `textWidth`, `fitText`.
  - Scales: `linear`, `niceTicks`, `thinTicks`.
  - Statistics: `leastSquares`, `rWords`.
  - Takeaway helpers in `takeaways.ts` generate a panel's one-line takeaway from the data.

### UI kit (`ui/index.ts`)
- **Layout:**
  - `Panel` (`title`, `takeaway`, `sources`, `controls`, `legend`, `footnote`, `estimate`, `projection`, `preview`, `csv`, `exploreHref`, `menuItems`, `span`, `tableToggle`, `loading`, `empty`, `flush`).
  - `PanelGrid` (12 columns), `PageHeader`.
  - `KpiTile` + `KpiRow` (2, 3 or 6 columns by container width; tile labels are clamped to two lines).
- **Data and status:**
  - `DataTable` (sorting, search, column picker, CSV, totals, inline bars, a sticky first column and a scroll fade).
  - `DeltaText`, `StatusLabel`, `Badge`, `SourceBadge(s)`, `Banner` (including the CV preview), `EmptyState`.
  - Skeletons: `KpiSkeleton`, `PanelSkeleton`, `TableSkeleton`, `PageSkeleton`.
- **Overlays:** `Drawer`, `Popover`, `Menu`, `Tooltip`, `InfoPopover`, `ConfirmDialog`.
- **Inputs:**
  - `Select` and `MultiSelect` (a filter that's at its default shows only "All screens").
  - `Combobox` (grouped, with disabled reasons), `Tabs` (scroll sideways when narrow), `SearchField`, `NumberField`, `InlineEdit`, `Checkbox`, `IconBtn`, `Kbd`.
- **Toasts:** `ToastHost`, mounted once by `AdminApp`.
- **Helpers:** `downloadCsv(name, rows[][])`.

### Rules for streams
- **Type:** use the existing type utilities only, never `text-[Npx]`. Hex values belong in `index.css` alone.
- **Icons:** Lucide at stroke 1.75, sizes 16, 20 or 24.
- **Numbers:** every number comes from a registry metric through a hook. Never compute a KPI inline.
- **Honesty:** CV numbers carry the CV preview badge and banner; estimates carry `estimate`.
- **Charts:** no dual-axis charts. Use `SmallMultiples`.
- **Before reporting:** verify with Playwright at 1440×900 and 1280×800, in both themes, using `?now=2026-12-11T19:42&seed=1`.

### API added in the integration pass
- **Per-head metrics** (`sph`, `strike_rate`, `txn_per_100`, `contribution_per_head`, `sph_by_daypart`, `sph_gap`) carry `perHead: true`. Admits can't be split by channel, so under a partial channel filter `naReason()` returns "n/a for this channel" and `metricValue()` returns null (an `Acc` built under such a filter has `channelScoped = 1`).
- **Formats:** `F.ratio(v, dp, { signed })` and `F.rating(v, { signed })` take `signed`, so ratio and rating deltas show "+".
- **Store:** `updateProduct` accepts `category`. The Menu item drawer edits it.
- **Alerts:** `link()` drops the current `s`, `m` and `ch` and carries only the alert's own scope. Interval alerts set `s` to the alert's screen.
- **Charts:** `charts/ticks.ts` provides `tickLabels(values, fmt)`, which puts one axis in one compact unit (₹0.5L · ₹1L, never ₹50K · ₹1L), and `durationTicks()`. All axes go through `tickLabels`. `Scatter` gained `xTickFormat`, `yTickFormat`, `xDuration` and `yDuration` (ms per plotted unit). `LineChart` gained `marginLeft`. `timeTicks` labels spans under 2 h in 1–30 min steps.
- **Build:** `vite.config.ts` keeps only the guest app's Lucide icons in `icons`. Admin-only icons go to `admin-icons`, which only `/admin` loads.
- **Data:** each show has an app-habit draw, which links pre-order share and queue length. SPH tracks lobby dwell relative to the expected dwell. Ratings track felt wait more steeply. The CV queue join includes a 12–40 s approach, so the median wait is 0:45 rather than 0:05. The Loaded Cheese Fries recipe is trimmed, so it starts under its target. Popcorn kernels are ₹0.20/g, which keeps blended food cost around 26.6%.

### Stream B built (Footfall + Explore)
- **`pages/footfall/`:** `FootfallPage` (CV preview banner, KPI row, floor plan + time scrubber, zones table + zone profile, concession funnel, flow, queue through the day, app vs queue, dwell vs spend, zone heatmap). URL keys `ff.mode`, `ff.t` (15-minute slot), `ff.z` (zone).
- **Stream metrics** (`footfall/streamMetrics.ts`, import it for its side effect): `cv_approached`, `cv_joined`, `cv_reached`, `cv_abandoned`, `cv_purchased`, `pickups_collected`, `queue_peak_per_100`, `iv_queue_wait`, `iv_queue_wait_p90`.
- **Reusable helpers in the folder:** `footfall/align.ts` (`alignedScales` gives equal left margins to stacked `LineChart`s, and `showLabel`), and `footfall/parts.tsx` (`Segmented`).
- **`pages/explore/`:** a builder rail and a canvas with Relationship, Trend, Breakdown and Grid modes.
  - All state is in `ex.*`; see `explore/url.ts`.
  - To link to Explore from another page, use `exploreHref(state, useGlobalSearch())`.
  - Grain rules and swaps live in `explore/catalog.ts`.
  - There are 8 starter questions, saved views kept in memory, and a day/week `SliceDrawer`.

### Stream A built (Overview, Sales, Operations, Guests, Alerts, shared drawers)
- **Pages:** `pages/overview/` (Tonight band or Period strip, four pillars, trend, What changed, journey funnel, By film, Hour × weekday, Needs attention, Menu snapshot), `pages/operations/` (KPI row, Interval ledger, stages, capacity curve, load through the day, staffing fit, prep by item, issues, runners, wait vs rating), `pages/sales/`, `pages/guests/`, `pages/alerts/`.
- **Drawers:** `shared/IntervalDrawer` (640px, minute-by-minute, late orders with reasons, staff) and `shared/ItemDrawer` (480px). Open them through the URL: `useShowParam(key)` stores the stable show id, `useItemParam(key)` the product id (`overview/common/drawerParams.ts`). Keys in use: `ov.interval`, `ov.item`, `op.interval`, `op.item`, `sl.item`, `sl.show`.
- **Reusable helpers (`pages/overview/common/`):** `useAdminHref()` builds a link that keeps the global filters (`links.ts`), `MetricKpi` (a KpiTile bound to a metric id), `Segmented` (a pill toggle), `useToday()` (today vs the usual weekday, `live.ts`) and `useWide()` (viewport ≥ 90rem).
- **Stream metrics:** import `overview/common/metrics` for `sa_journey_engaged` and `sa_interval_served`. Sales registers `sl_collected`.
- **Page params:** `ov.trend`, `ov.hw`, `sl.mode`, `sl.cat`, `sl.dp`, `gu.ful`, `gu.stage` (Overview's funnel sends it), `al.cat`, `al.sev`.

### Stream C built (Manage: Menu, Discounts, Show Timings, Recipes, Inventory, Settings)
- **Pages:** `pages/menu/` (table with inline price, availability + "Back at", bulk actions, archive/restore; item drawer `mn.item`/`mn.tab`/`mn.pv` with guest-app `ProductCard` preview; New item flow `mn.new=1` → `createProduct`), `pages/discounts/` (list, `/admin/discounts/:code`, drawer `dc.new`/`dc.edit`/`dc.dup`, `dc.basis`), `pages/shows/` + `shared/ShowDrawer`, `pages/recipes/` (`rc.tab` recipes|matrix|whatif, `rc.view`, `rc.y`, What-if `rc.items`/`rc.k`/`rc.e`/`rc.sp`), `pages/inventory/` (preview), `pages/settings/`.
- **Shared Manage kit:** `pages/menu/common` (`Btn`, form fields, `withUndo` + `SILENT`, `useItemRows`, `forEachOrder`, `CostMeter`, `ItemIdentity`, `MetricTile`, `withParams`/`withoutParams`). Edits call store actions silently and toast the specific change with one Undo.
- **Stream metrics:** `sc_interval_preorders` (shows), `dc_promo_cost`, `dc_promo_rate` (discounts).

## 6. Motion conventions (`motion/react`)

- **Global:** `<MotionConfig reducedMotion="user">` is already set. The CSS turns movement into 120ms opacity changes under reduced motion.
- **Transitions:** use the tokens from `@/lib/motion`.
  - `instant`: press and toggle.
  - `quick`: chips, steppers, colour changes.
  - `standard`: push, expand, fade.
  - `emphasis`: sheets, add-to-cart, shared elements (spring 320/30).
  - `celebrate`: payment success, ready, tier-up (spring 180/16).
- **Navigation:** the shell already handles this. Push slides in from 24px with a fade while the outgoing screen recedes 8px. Tab switches cross-fade only. Don't add page-level enter animations.
- **Press:** buttons already scale to .97. For custom tappables, use `active:scale-[0.97]` or `whileTap={{ scale: 0.97 }}`.
- **Numbers:** prices, points and counts animate with `NumberRoll` / `AnimatedPrice`. Countdowns use `Countdown` (tabular).
- **Signature moments to build in your screens:**
  - Ticket "print" after payment: slides down from the top with an overshoot, using `celebrate`. The token digits already count in.
  - Card → sheet shared image (`layoutId`).
  - Thumbnail arcing into the cart bar. The bar bump is already wired to `cartBump`.
- **Lists:** use `AnimatePresence` + `layout` for insert and remove. Stagger delays are 30–40ms at most.
- **Input:** never block it while animating. Motion must never delay a hungry person.

---

## 7. Accessibility checklist
- Touch targets are at least 44px. The components handle this; check your own tappables.
- Every icon-only control has a `label` or `aria-label`.
- Option controls use radio or checkbox roles; `OptionGroup` already does.
- Status changes are announced. `OrderProgress` and `Stepper` already do this. Toasts are polite.
- Product images have alt text (`imageAlt`).
- Empty "See all" links are not allowed. `SectionHeader` only renders the link when `to` is set.
- Don't rely on colour alone: StatusChip has a dot and a label, and VegMark has an aria-label.
