import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { Shell } from "@/components/shell/Shell";
import { ErrorBoundary } from "@/components/shell/ErrorBoundary";
import { screenLoaders } from "@/screens/loaders";

// Every route is its own chunk. The Shell wraps the outlet in <Suspense> (inside the
// route-transition layer) and prefetches all chunks on idle after first paint.
const WelcomeScreen = lazy(screenLoaders.welcome);
const HomeScreen = lazy(screenLoaders.home);
const MenuScreen = lazy(screenLoaders.menu);
const SearchScreen = lazy(screenLoaders.search);
const CartScreen = lazy(screenLoaders.cart);
const OrdersScreen = lazy(screenLoaders.orders);
const OrderTicketScreen = lazy(screenLoaders.ticket);
const CounterQrScreen = lazy(screenLoaders.counterQr);
const RewardsScreen = lazy(screenLoaders.rewards);
const YouScreen = lazy(screenLoaders.you);
const MovieScreen = lazy(screenLoaders.movie);
const NotificationsScreen = lazy(screenLoaders.notifications);
const GroupScreen = lazy(screenLoaders.group);
// Staff-side counter dashboard: full screen, outside the phone Shell.
const CounterApp = lazy(() => import("@/counter/CounterApp"));
// Back office (admin dashboard): full screen desktop tool, outside the phone Shell.
const AdminApp = lazy(() => import("@/admin/AdminApp"));
// Front door (/): links to the guest app, counter and back office.
const LauncherScreen = lazy(() => import("@/screens/LauncherScreen"));

function App() {
  return (
    <ErrorBoundary variant="page">
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <Routes>
            <Route
              path="/counter"
              element={
                <Suspense fallback={null}>
                  <CounterApp />
                </Suspense>
              }
            />
            <Route
              path="/admin/*"
              element={
                <Suspense fallback={null}>
                  <AdminApp />
                </Suspense>
              }
            />
            <Route
              path="/"
              element={
                <Suspense fallback={null}>
                  <LauncherScreen />
                </Suspense>
              }
            />
            <Route element={<Shell />}>
              <Route path="/welcome" element={<WelcomeScreen />} />
              <Route path="/home" element={<HomeScreen />} />
              <Route path="/menu" element={<MenuScreen />} />
              <Route path="/search" element={<SearchScreen />} />
              <Route path="/cart" element={<CartScreen />} />
              <Route path="/orders" element={<OrdersScreen />} />
              <Route path="/orders/:orderId" element={<OrderTicketScreen />} />
              <Route path="/orders/:orderId/qr" element={<CounterQrScreen />} />
              <Route path="/rewards" element={<RewardsScreen />} />
              <Route path="/you" element={<YouScreen />} />
              <Route path="/movies/:movieId" element={<MovieScreen />} />
              <Route path="/notifications" element={<NotificationsScreen />} />
              <Route path="/group/:groupId" element={<GroupScreen />} />
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export default App;
