/**
 * Route-level code splitting. Each screen is its own chunk, loaded with React.lazy
 * in App.tsx. `prefetchScreens()` warms every chunk when the browser is idle after
 * first paint, so in practice navigation never waits on the network and the
 * Suspense fallback (RouteFallback) almost never shows.
 */
export const screenLoaders = {
  welcome: () => import("./WelcomeScreen").then((m) => ({ default: m.WelcomeScreen })),
  home: () => import("./HomeScreen").then((m) => ({ default: m.HomeScreen })),
  menu: () => import("./MenuScreen").then((m) => ({ default: m.MenuScreen })),
  search: () => import("./SearchScreen").then((m) => ({ default: m.SearchScreen })),
  cart: () => import("./CartScreen").then((m) => ({ default: m.CartScreen })),
  orders: () => import("./OrdersScreen").then((m) => ({ default: m.OrdersScreen })),
  ticket: () => import("./OrderTicketScreen").then((m) => ({ default: m.OrderTicketScreen })),
  counterQr: () => import("./CounterQrScreen").then((m) => ({ default: m.CounterQrScreen })),
  rewards: () => import("./RewardsScreen").then((m) => ({ default: m.RewardsScreen })),
  you: () => import("./YouScreen").then((m) => ({ default: m.YouScreen })),
  movie: () => import("./MovieScreen").then((m) => ({ default: m.MovieScreen })),
  notifications: () => import("./NotificationsScreen").then((m) => ({ default: m.NotificationsScreen })),
  group: () => import("./GroupScreen").then((m) => ({ default: m.GroupScreen })),
};

/** Most likely next screens first. */
const PREFETCH_ORDER: (keyof typeof screenLoaders)[] = [
  "home",
  "menu",
  "cart",
  "ticket",
  "orders",
  "rewards",
  "counterQr",
  "search",
  "you",
  "notifications",
  "movie",
  "group",
  "welcome",
];

/** Run `task` when the main thread is idle (falls back to a short timeout in Safari). */
export function whenIdle(task: () => void, timeout = 1500): void {
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(task, { timeout });
  else window.setTimeout(task, 200);
}

let prefetched = false;

/** Warm every route chunk, one per idle slot, so the first paint isn't competing with them. */
export function prefetchScreens(): void {
  if (prefetched) return;
  prefetched = true;
  const queue = [...PREFETCH_ORDER];
  const next = () => {
    const key = queue.shift();
    if (!key) return;
    screenLoaders[key]()
      .catch(() => {
        /* offline or a deploy changed hashes: the route will retry on navigation */
      })
      .finally(() => whenIdle(next));
  };
  whenIdle(next);
}
