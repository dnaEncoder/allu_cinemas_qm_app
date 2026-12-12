/* /you: profile (from the Home avatar). Identity, favourites, shortcuts,
   real preferences, help & legal, sign out, and the discreet demo controls. */
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Heart,
  Info,
  Languages,
  Leaf,
  LifeBuoy,
  LogOut,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  Users,
  Vibrate,
  Volume2,
  Wand2,
} from "lucide-react";
import type { ThemePreference } from "@/types";
import { getProduct } from "@/data/products";
import { getMovie } from "@/data/movies";
import { useAppStore } from "@/store";
import { useResolvedTheme, useTierInfo } from "@/store/hooks";
import { getUsableVouchers, seatText } from "@/store/selectors";
import { playChime, buzz } from "@/lib/chime";
import { cn } from "@/lib/cn";
import { formatPoints, pluralise } from "@/lib/format";
import { standard } from "@/lib/motion";
import { Screen } from "@/components/ui/Screen";
import { NavBar } from "@/components/ui/NavBar";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ListGroup, ListRow } from "@/components/ui/ListRow";
import { ProductCard } from "@/components/ui/ProductCard";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet } from "@/components/ui/Sheet";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/Switch";
import { ConfirmSheet } from "@/features/account/ConfirmSheet";
import { formatPhone } from "@/features/account/account-utils";
import { useStartGroupOrder } from "@/features/account/useStartGroupOrder";
import { useNow } from "@/store/hooks";

const ICON = { size: 20, strokeWidth: 1.75, "aria-hidden": true } as const;

export function YouScreen() {
  const navigate = useNavigate();
  const user = useAppStore((s) => s.user);
  const signOut = useAppStore((s) => s.signOut);
  const showToast = useAppStore((s) => s.showToast);
  const openSheet = useAppStore((s) => s.openSheet);
  const setDemoOpen = useAppStore((s) => s.setDemoOpen);
  const resetEverything = useAppStore((s) => s.resetEverything);
  const session = useAppStore((s) => s.session);
  const startGroupOrder = useStartGroupOrder();
  const [confirm, setConfirm] = useState<null | "sign-out" | "reset">(null);
  const isGuest = user.status === "guest";
  const movie = session ? getMovie(session.movieId) : undefined;

  return (
    <Screen background="grouped">
      <NavBar title="You" back="/home" />
      <div className="space-y-8 px-5 pt-2">
        {isGuest ? <GuestCard onSignIn={() => openSheet({ type: "sign-in" })} /> : <ProfileCard name={user.name} phone={user.phone} />}

        <Favourites />

        <ListGroup heading="Shortcuts">
          <ListRow leading={<ReceiptText {...ICON} />} title="Order history" subtitle="Receipts and one-tap reorder" to="/orders" />
          {movie && session ? (
            <ListRow
              leading={<Clapperboard {...ICON} />}
              title="My ticket"
              subtitle={`${movie.title} · ${seatText(session)}`}
              to={`/movies/${movie.id}`}
            />
          ) : (
            <ListRow
              leading={<Clapperboard {...ICON} />}
              title="My ticket"
              subtitle="Link your seat to see tonight's show"
              onClick={() => openSheet({ type: "seat" })}
            />
          )}
          <ListRow leading={<Users {...ICON} />} title="Order with friends" subtitle="One order for your row, split if you like" onClick={startGroupOrder} />
        </ListGroup>

        <Preferences />

        <HelpAndLegal />

        {!isGuest && (
          <ListGroup>
            <ListRow leading={<LogOut {...ICON} className="text-danger" />} title="Sign out" destructive chevron={false} onClick={() => setConfirm("sign-out")} />
          </ListGroup>
        )}

        <div className="flex items-center justify-center gap-1 pb-2">
          <button
            type="button"
            onClick={() => setDemoOpen(true)}
            className="flex h-11 items-center gap-1.5 rounded-full px-3 text-caption text-fg-2 active:bg-tonal"
          >
            <Wand2 size={16} strokeWidth={1.75} aria-hidden /> Demo controls
          </button>
          <span aria-hidden className="text-fg-3">·</span>
          <button
            type="button"
            onClick={() => setConfirm("reset")}
            className="flex h-11 items-center gap-1.5 rounded-full px-3 text-caption text-fg-2 active:bg-tonal"
          >
            <RotateCcw size={16} strokeWidth={1.75} aria-hidden /> Reset prototype
          </button>
        </div>
      </div>

      <ConfirmSheet
        open={confirm === "sign-out"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Sign out?"
        description="Your points and vouchers stay with your number. Sign in again any time to use them."
        confirmLabel="Sign out"
        destructive
        onConfirm={() => {
          signOut();
          showToast({ message: "Signed out" });
        }}
      />
      <ConfirmSheet
        open={confirm === "reset"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Reset the prototype?"
        description="This clears orders, points, vouchers and your seat on this device, and starts again from the welcome screen."
        confirmLabel="Reset everything"
        destructive
        onConfirm={() => {
          resetEverything();
          navigate("/welcome", { replace: true });
        }}
      />
    </Screen>
  );
}

/* ---------- Identity ---------- */

function ProfileCard({ name, phone }: { name: string | null; phone: string | null }) {
  const points = useAppStore((s) => s.points);
  const vouchers = useAppStore((s) => s.vouchers);
  const now = useNow(60_000);
  const tier = useTierInfo();
  const usable = getUsableVouchers(vouchers, now).length;
  return (
    <section aria-label="Your profile" className="overflow-hidden rounded-md border border-hairline bg-surface">
      <div className="flex items-center gap-4 p-4">
        <Avatar name={name} size="lg" className="ring-2" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-title-2 text-fg">{name ?? "Member"}</p>
          {phone && <p className="tnum text-body text-fg-2">+91 {formatPhone(phone)}</p>}
          <StatusChip tone="accent" className="mt-1.5">
            {tier.tier.name} member
          </StatusChip>
        </div>
      </div>
      <Link
        to="/rewards"
        className="flex min-h-12 items-center gap-2 border-t border-hairline px-4 text-label text-fg active:bg-tonal"
      >
        <span className="flex-1">
          <span className="tnum">{formatPoints(points)}</span> points
          {usable > 0 && <span className="text-fg-2"> · {pluralise(usable, "voucher")} ready</span>}
          {tier.next && <span className="text-fg-2"> · {formatPoints(tier.pointsToNext)} to {tier.next.name}</span>}
        </span>
        <ChevronRight size={16} strokeWidth={2} aria-hidden className="text-fg-3" />
      </Link>
    </section>
  );
}

function GuestCard({ onSignIn }: { onSignIn: () => void }) {
  const points = useAppStore((s) => s.points);
  return (
    <section aria-label="Sign in" className="rounded-md border border-mark/30 bg-accent-soft p-5">
      <div className="flex items-center gap-4">
        <Avatar size="lg" />
        <div className="min-w-0">
          <p className="text-title-2 text-fg">Sign in to save rewards</p>
          <p className="mt-1 text-body text-fg-2">
            Keep your {formatPoints(points)} points, vouchers and favourites with your number.
          </p>
        </div>
      </div>
      <Button fullWidth className="mt-4" onClick={onSignIn}>
        Sign in with phone
      </Button>
    </section>
  );
}

/* ---------- Favourites ---------- */

function Favourites() {
  const favourites = useAppStore((s) => s.favourites);
  const products = favourites.map(getProduct).filter((p) => p != null);
  return (
    <section aria-labelledby="fav-heading">
      <SectionHeader
        id="fav-heading"
        title="Favourites"
        subtitle={products.length ? "Add straight to your order" : undefined}
        to={products.length ? "/menu" : undefined}
        actionLabel="Menu"
      />
      {products.length === 0 ? (
        <Link
          to="/menu"
          className="flex items-center gap-3 rounded-md border border-dashed border-hairline bg-surface px-4 py-4 active:bg-tonal"
        >
          <Heart size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-mark" />
          <span className="flex-1 text-body text-fg-2">Tap the heart on anything in the menu and it lives here.</span>
          <ChevronRight size={16} strokeWidth={2} aria-hidden className="text-fg-3" />
        </Link>
      ) : (
        <ul className="divide-y divide-hairline overflow-hidden rounded-md border border-hairline bg-surface px-4">
          <AnimatePresence initial={false}>
            {products.map((p) => (
              <motion.li key={p.id} className="py-4" layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} transition={standard}>
                <ProductCard product={p} variant="row" />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}

/* ---------- Preferences ---------- */

function Preferences() {
  const pref = useAppStore((s) => s.themePreference);
  const setPref = useAppStore((s) => s.setThemePreference);
  const prefs = useAppStore((s) => s.preferences);
  const setPreference = useAppStore((s) => s.setPreference);
  const showToast = useAppStore((s) => s.showToast);
  const resolved = useResolvedTheme();
  const resolvedName = resolved === "auditorium" ? "Auditorium" : "Lobby";

  const themeHint =
    pref === "auto"
      ? `Dims to Auditorium during the show and interval. ${resolvedName} right now.`
      : pref === "lobby"
        ? "Always light. Bright in a dark hall, so mind your neighbours."
        : "Always dark. Easy on the eyes, and on the row behind you.";

  return (
    <>
      <section>
        <h3 className="mb-2 px-1 text-overline text-fg-2">Appearance</h3>
        <div className="rounded-md border border-hairline bg-surface p-4">
          <SegmentedControl<ThemePreference>
            label="Appearance"
            value={pref}
            onChange={setPref}
            options={[
              { value: "auto", label: "Auto" },
              { value: "lobby", label: "Lobby" },
              { value: "auditorium", label: "Auditorium" },
            ]}
          />
          <p className="mt-3 text-caption text-fg-2" aria-live="polite">
            {themeHint}
          </p>
        </div>
      </section>

      <ListGroup heading="Order-ready alerts">
        <ListRow
          leading={<Volume2 {...ICON} />}
          title="Sound"
          subtitle="A soft chime when your order is ready"
          trailing={
            <Switch
              label="Sound"
              checked={prefs.alertSound}
              onChange={(on) => {
                setPreference("alertSound", on);
                if (on) playChime();
              }}
            />
          }
        />
        <ListRow
          leading={<Vibrate {...ICON} />}
          title="Vibration"
          subtitle="On phones that support it"
          trailing={
            <Switch
              label="Vibration"
              checked={prefs.alertVibration}
              onChange={(on) => {
                setPreference("alertVibration", on);
                if (on) buzz([60]);
              }}
            />
          }
        />
      </ListGroup>

      <ListGroup heading="Food & language">
        <ListRow
          leading={<Leaf {...ICON} />}
          title="Veg only"
          subtitle="Open the menu with the Veg filter on"
          trailing={<Switch label="Veg only" checked={prefs.vegOnly} onChange={(on) => setPreference("vegOnly", on)} />}
        />
        <div className="flex items-center gap-3 px-4 py-3">
          <span className="flex shrink-0 text-fg-2">
            <Languages {...ICON} />
          </span>
          <span className="flex-1 text-body font-medium text-fg">Language</span>
          <SegmentedControl
            label="Language"
            value="en"
            onChange={(v) => {
              if (v === "te") showToast({ message: "Telugu coming soon. We're translating the menu." });
            }}
            options={[
              { value: "en", label: "English" },
              { value: "te", label: "తెలుగు" },
            ]}
            className="w-48"
          />
        </div>
      </ListGroup>
    </>
  );
}

/* ---------- Help & legal ---------- */

function HelpAndLegal() {
  const openSheet = useAppStore((s) => s.openSheet);
  const [about, setAbout] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  return (
    <>
      <ListGroup heading="Help & legal">
        <ListRow leading={<LifeBuoy {...ICON} />} title="Help & support" subtitle="Late order, wrong item, call staff" onClick={() => openSheet({ type: "help" })} />
        <ListRow leading={<ShieldCheck {...ICON} />} title="Privacy & your data" onClick={() => setPrivacy(true)} />
        <div>
          <button
            type="button"
            onClick={() => setAbout((a) => !a)}
            aria-expanded={about}
            className="flex min-h-14 w-full items-center gap-3 px-4 text-left active:bg-tonal"
          >
            <span className="flex shrink-0 text-fg-2">
              <Info {...ICON} />
            </span>
            <span className="flex-1 text-body font-medium text-fg">About CineFlow</span>
            <ChevronDown
              size={18}
              strokeWidth={1.75}
              aria-hidden
              className={cn("text-fg-3 transition-transform duration-(--dur-quick)", about && "rotate-180")}
            />
          </button>
          <AnimatePresence initial={false}>
            {about && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={standard}
                className="overflow-hidden"
              >
                <div className="px-4 pb-4 pl-12">
                  <p className="text-label text-fg">CineFlow 2.0 · Prototype</p>
                  <p className="mt-1 text-caption text-fg-2">
                    Interval food ordering for Allu Cinemas, Kokapet, Hyderabad. Orders, payments and SMS codes here are
                    simulated; nothing is charged.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </ListGroup>

      <Sheet
        open={privacy}
        onOpenChange={setPrivacy}
        title="Privacy & your data"
        footer={
          <Button fullWidth variant="tonal" onClick={() => setPrivacy(false)}>
            Got it
          </Button>
        }
      >
        <div className="space-y-3 text-body text-fg-2">
          <p>
            <span className="font-semibold text-fg">What we keep.</span> Your name, number, seat, orders, points and favourites,
            stored in this browser only.
          </p>
          <p>
            <span className="font-semibold text-fg">Why.</span> To bring food to the right seat, alert you when it's ready, and
            keep your rewards.
          </p>
          <p>
            <span className="font-semibold text-fg">Your control.</span> Sign out any time. "Reset prototype" at the bottom of
            this screen wipes everything on this device.
          </p>
        </div>
      </Sheet>
    </>
  );
}
