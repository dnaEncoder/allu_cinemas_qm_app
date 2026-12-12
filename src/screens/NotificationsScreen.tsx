/* /notifications: inbox grouped Today / Earlier, unread dots, mark all read, rows deep-link. */
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { BellOff, BellRing, Info, ReceiptText, Sparkles, TicketPercent, type LucideIcon } from "lucide-react";
import type { AppNotification, NotificationKind } from "@/types";
import { cn } from "@/lib/cn";
import { formatDay, formatRelative } from "@/lib/format";
import { standard } from "@/lib/motion";
import { useAppStore } from "@/store";
import { useNow, useUnreadCount } from "@/store/hooks";
import { Screen } from "@/components/ui/Screen";
import { NavBar } from "@/components/ui/NavBar";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton";
import { useFirstLoad } from "@/features/home/useFirstLoad";

const KIND_ICON: Record<NotificationKind, LucideIcon> = {
  order: ReceiptText,
  ready: BellRing,
  points: Sparkles,
  offer: TicketPercent,
  system: Info,
};

const KIND_LABEL: Record<NotificationKind, string> = {
  order: "Order update",
  ready: "Order ready",
  points: "Points",
  offer: "Offer",
  system: "CineFlow",
};

export function NotificationsScreen() {
  const now = useNow(30_000);
  const items = useAppStore((s) => s.notifications);
  const markAll = useAppStore((s) => s.markAllNotificationsRead);
  const unread = useUnreadCount();
  const loading = useFirstLoad("notifications", 450);

  const groups = useMemo(() => {
    const sorted = [...items].sort((a, b) => b.at - a.at);
    const today = sorted.filter((n) => formatDay(n.at, now) === "Today");
    const earlier = sorted.filter((n) => formatDay(n.at, now) !== "Today");
    return [
      { id: "today", title: "Today", items: today },
      { id: "earlier", title: "Earlier", items: earlier },
    ].filter((g) => g.items.length > 0);
  }, [items, now]);

  return (
    <Screen>
      <NavBar
        title="Notifications"
        back="/home"
        trailing={
          unread > 0 ? (
            <Button variant="text" size="sm" chevron={false} className="mr-1" onClick={markAll}>
              Mark all read
            </Button>
          ) : undefined
        }
      />
      <p className="sr-only" aria-live="polite">
        {unread > 0 ? `${unread} unread` : "All caught up"}
      </p>
      <div className="px-5 pt-2">
        {loading ? (
          <SkeletonGroup label="Loading notifications" className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-3 rounded-md border border-hairline p-4">
                <Skeleton shape="circle" className="size-10" />
                <div className="flex-1">
                  <Skeleton shape="line" className="w-40" />
                  <Skeleton shape="line" className="mt-2.5 w-full" />
                  <Skeleton shape="line" className="mt-2 w-24" />
                </div>
              </div>
            ))}
          </SkeletonGroup>
        ) : items.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title="All quiet"
            body="Order updates, ready alerts and offers will land here."
            action={{ label: "Back to Tonight", to: "/home" }}
          />
        ) : (
          <div className="space-y-8">
            {groups.map((g) => (
              <section key={g.id} aria-labelledby={`notif-${g.id}`}>
                <h2 id={`notif-${g.id}`} className="mb-2 px-1 text-overline text-fg-2">
                  {g.title}
                </h2>
                <ul className="overflow-hidden rounded-md border border-hairline bg-surface">
                  <AnimatePresence initial={false}>
                    {g.items.map((n, i) => (
                      <motion.li
                        key={n.id}
                        layout
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={standard}
                        className={cn(i > 0 && "border-t border-hairline")}
                      >
                        <NotificationRow n={n} now={now} />
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </Screen>
  );
}

function NotificationRow({ n, now }: { n: AppNotification; now: number }) {
  const navigate = useNavigate();
  const markRead = useAppStore((s) => s.markNotificationRead);
  const Icon = KIND_ICON[n.kind] ?? Info;
  const highlight = n.kind === "ready" || n.kind === "offer";

  const open = () => {
    markRead(n.id);
    if (n.href) navigate(n.href);
  };

  return (
    <button
      type="button"
      onClick={open}
      aria-label={`${n.read ? "" : "Unread. "}${KIND_LABEL[n.kind]}: ${n.title}. ${n.body}. ${formatRelative(n.at, now)}`}
      className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors duration-(--dur-quick) active:bg-tonal"
    >
      <span
        aria-hidden
        className={cn(
          "relative mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full",
          highlight ? "bg-accent-soft text-fg" : "bg-tonal text-fg",
        )}
      >
        <Icon size={20} strokeWidth={1.75} className={highlight ? "text-mark" : undefined} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-3">
          <span className={cn("text-card-title", n.read ? "font-medium text-fg-2" : "text-fg")}>{n.title}</span>
          <span className="mt-0.5 shrink-0 text-caption text-fg-2 tnum">{formatRelative(n.at, now)}</span>
        </span>
        <span className="mt-0.5 line-clamp-2 block text-caption text-fg-2">{n.body}</span>
      </span>
      <span aria-hidden className="mt-2 flex size-2 shrink-0 items-center justify-center">
        {!n.read && <span className="size-2 rounded-full bg-mark" />}
      </span>
    </button>
  );
}
