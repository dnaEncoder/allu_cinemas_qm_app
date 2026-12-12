/* /group/:groupId: host view of a group order. Share card (QR + link), live
   seat strip as friends join, per-person lists, split summary, lock & checkout. */
import { useMemo, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Copy, Plus, Share2, ShoppingBag, Trash2, Users } from "lucide-react";
import type { GroupItem } from "@/types";
import { getProduct, POPULAR_PRODUCT_IDS } from "@/data/products";
import { useAppStore } from "@/store";
import { useGroupView, useNow } from "@/store/hooks";
import type { GroupView } from "@/store/selectors";
import { describeSelections } from "@/lib/options";
import { cn } from "@/lib/cn";
import { formatINR, formatRelative, pluralise } from "@/lib/format";
import { celebrate, standard } from "@/lib/motion";
import { Screen } from "@/components/ui/Screen";
import { NavBar } from "@/components/ui/NavBar";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { ProductImage } from "@/components/ui/ProductImage";
import { QrCode } from "@/components/ui/QrCode";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { ConfirmSheet } from "@/features/account/ConfirmSheet";
import { ensureGroupOrder } from "@/features/account/useStartGroupOrder";

type Participant = GroupView["participants"][number];

export function GroupScreen() {
  const navigate = useNavigate();
  const { groupId } = useParams();
  const view = useGroupView();
  const group = useAppStore((s) => s.group);
  const merge = useAppStore((s) => s.mergeGroupIntoCart);
  const endGroup = useAppStore((s) => s.endGroup);
  const showToast = useAppStore((s) => s.showToast);
  const [confirmEnd, setConfirmEnd] = useState(false);

  if (!view || !group || view.id !== groupId) {
    return (
      <Screen>
        <NavBar title="Group order" back="/menu" />
        <EmptyState
          icon={Users}
          title={group ? "This group has moved on" : "Order together"}
          body={group ? "That link is from an older group. Open your current one." : "Friends in your row add to one order. You check out once."}
          action={{ label: group ? "Open my group" : "Start a group order", onClick: () => navigate(ensureGroupOrder(), { replace: true }) }}
        />
      </Screen>
    );
  }

  if (view.status !== "open") {
    return (
      <Screen>
        <NavBar title="Group order" back="/menu" />
        <EmptyState
          icon={ShoppingBag}
          title="In your order"
          body={`Everyone's items moved to your cart. ${formatINR(view.total)} for ${pluralise(view.participants.length, "person", "people")}.`}
          action={{ label: "Go to checkout", to: "/cart" }}
        />
        <div className="flex justify-center">
          <Button
            variant="text"
            onClick={() => {
              endGroup();
              navigate(ensureGroupOrder(), { replace: true });
            }}
          >
            Start another group
          </Button>
        </div>
      </Screen>
    );
  }

  function lockAndCheckout() {
    const n = merge();
    showToast({ message: `${pluralise(n, "item")} from ${pluralise(view!.participants.length, "person", "people")} added to your order`, tone: "success" });
    navigate("/cart");
  }

  return (
    <Screen
      footer={
        <Button variant="accent" fullWidth amount={view.total} disabled={view.itemCount === 0} onClick={lockAndCheckout}>
          Lock & checkout
        </Button>
      }
    >
      <NavBar
        title="Group order"
        back="/menu"
        trailing={
          <Button variant="text" size="sm" chevron={false} onClick={() => setConfirmEnd(true)}>
            End
          </Button>
        }
      />
      <div className="space-y-8 px-5 pt-2">
        <ShareCard groupId={view.id} />
        <SeatStrip view={view} createdAt={group.createdAt} />
        <PeopleLists view={view} />
        <SplitSummary view={view} />
      </div>
      <ConfirmSheet
        open={confirmEnd}
        onOpenChange={setConfirmEnd}
        title="End the group order?"
        description="Everyone's picks are cleared and the link stops working. Nothing is added to your cart."
        confirmLabel="End group order"
        destructive
        onConfirm={() => {
          endGroup();
          navigate("/menu", { replace: true });
        }}
      />
    </Screen>
  );
}

/* ---------- Share card (the screen's navy slab) ---------- */

function ShareCard({ groupId }: { groupId: string }) {
  const showToast = useAppStore((s) => s.showToast);
  const session = useAppStore((s) => s.session);
  const url = `${window.location.origin}/group/${groupId}`;
  const shortUrl = url.replace(/^https?:\/\//, "");

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      showToast({ message: "Link copied. Send it to your row.", tone: "success" });
    } catch {
      showToast({ message: "Couldn't copy here. Let them scan the QR instead.", tone: "error" });
    }
  }
  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Join my interval order", text: "Add your snacks to our order at Allu Cinemas", url });
      } catch {
        /* dismissed */
      }
    } else {
      void copy();
    }
  }

  return (
    <section aria-label="Invite friends" className="rounded-lg border border-hero-hairline bg-hero p-5 text-on-hero shadow-raised">
      <div className="flex gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-overline text-on-hero-2">{session ? `${session.screen} · Row ${session.row}` : "Your row"}</p>
          <p className="mt-1 text-title-2 text-on-hero">Order together</p>
          <p className="mt-1 text-body text-on-hero-2">Friends scan or open the link to add their snacks. You check out once.</p>
        </div>
        <QrCode value={url} size={88} label="Group order QR code" className="self-start" />
      </div>
      <div className="mt-4 flex items-center gap-2 rounded-sm bg-on-hero/8 py-1 pl-3 pr-1">
        <span className="min-w-0 flex-1 truncate tnum text-label text-on-hero-2">{shortUrl}</span>
        <button
          type="button"
          onClick={copy}
          className="flex h-11 items-center gap-1.5 rounded-sm px-3 text-label text-on-hero active:bg-on-hero/10"
        >
          <Copy size={16} strokeWidth={1.75} aria-hidden /> Copy link
        </button>
        <IconButton icon={Share2} label="Share link" variant="on-hero" onClick={share} />
      </div>
    </section>
  );
}

/* ---------- Seat strip + live line ---------- */

function useLatestEvent(view: GroupView, createdAt: number): { text: string; at: number } | null {
  return useMemo(() => {
    const events: { text: string; at: number }[] = [];
    for (const p of view.participants) if (!p.isHost) events.push({ text: `${p.name} joined from ${p.seat}`, at: createdAt + p.joinAfterMs });
    const names = new Map(view.participants.map((p) => [p.id, p.isHost ? "You" : p.name]));
    for (const it of view.items) {
      const at = it.addAfterMs != null ? createdAt + it.addAfterMs : (it.addedAt ?? createdAt);
      const who = names.get(it.participantId) ?? "Someone";
      events.push({ text: `${who} added ${getProduct(it.productId)?.name ?? "an item"}`, at });
    }
    return events.sort((a, b) => b.at - a.at)[0] ?? null;
  }, [view.participants, view.items, createdAt]);
}

function SeatStrip({ view, createdAt }: { view: GroupView; createdAt: number }) {
  const reduce = useReducedMotion();
  const now = useNow(5000);
  const latest = useLatestEvent(view, createdAt);
  const hostName = useAppStore((s) => s.user.name);
  return (
    <section aria-labelledby="row-heading">
      <SectionHeader id="row-heading" title="In your row" subtitle={pluralise(view.participants.length, "person", "people") + " ordering"} />
      <ul className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
        <AnimatePresence initial={false}>
          {view.participants.map((p) => (
            <motion.li
              key={p.id}
              layout
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={celebrate}
              className="flex w-20 shrink-0 flex-col items-center"
            >
              <Seat label={p.seat} filled host={p.isHost}>
                <Avatar name={p.isHost ? (hostName ?? "You") : p.name} size="md" />
              </Seat>
              <span className="mt-1.5 text-label text-fg">{p.isHost ? "You" : p.name}</span>
              <span className="text-caption text-fg-2">{p.seat}</span>
            </motion.li>
          ))}
          {view.stillActive && (
            <motion.li key="waiting" layout exit={{ opacity: 0 }} className="flex w-20 shrink-0 flex-col items-center">
              <Seat label="Waiting">
                <span className="flex gap-1" aria-hidden>
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="size-1.5 rounded-full bg-fg-3 animate-dot" style={{ animationDelay: `${i * 160}ms` }} />
                  ))}
                </span>
              </Seat>
              <span className="mt-1.5 text-label text-fg-2">Inviting</span>
              <span className="text-caption text-fg-2">Row G</span>
            </motion.li>
          )}
        </AnimatePresence>
      </ul>
      <p aria-live="polite" className="mt-3 flex min-h-6 items-center gap-2 text-caption text-fg-2">
        {!latest && <span>Share the link. Friends show up here as they join.</span>}
        {latest && (
          <>
            <span className="relative flex size-1.5">
              {view.stillActive && <span className="absolute inset-0 rounded-full bg-success animate-pulse-ring" />}
              <span className="relative size-1.5 rounded-full bg-success" />
            </span>
            <span>
              {latest.text} · {formatRelative(latest.at, now)}
            </span>
          </>
        )}
      </p>
    </section>
  );
}

function Seat({ children, label, filled, host }: { children: ReactNode; label: string; filled?: boolean; host?: boolean }) {
  return (
    <span
      aria-label={label}
      className={cn(
        "relative flex h-18 w-18 items-center justify-center rounded-t-lg rounded-b-sm border-[1.5px]",
        filled ? "border-hairline bg-surface" : "border-dashed border-hairline bg-transparent",
        host && "border-mark/50 bg-accent-soft",
      )}
    >
      {children}
    </span>
  );
}

/* ---------- Per-person lists ---------- */

function PeopleLists({ view }: { view: GroupView }) {
  const openSheet = useAppStore((s) => s.openSheet);
  const removeGroupItem = useAppStore((s) => s.removeGroupItem);
  const showToast = useAppStore((s) => s.showToast);

  return (
    <section aria-labelledby="who-heading">
      <SectionHeader id="who-heading" title="Who's having what" subtitle={`${pluralise(view.itemCount, "item")} · ${formatINR(view.total)}`} />
      <ul className="space-y-3">
        <AnimatePresence initial={false}>
          {view.participants.map((p) => {
            const mine = view.items.filter((i) => i.participantId === p.id);
            return (
              <motion.li
                key={p.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={standard}
                className="overflow-hidden rounded-md border border-hairline bg-surface"
              >
                <PersonHeader p={p} />
                <ul className="divide-y divide-hairline border-t border-hairline">
                  <AnimatePresence initial={false}>
                    {mine.map((it) => (
                      <motion.li
                        key={it.id}
                        layout
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={standard}
                      >
                        <ItemRow
                          item={it}
                          onRemove={
                            p.isHost
                              ? () => {
                                  removeGroupItem(it.id);
                                  showToast({ message: `Removed ${getProduct(it.productId)?.name ?? "item"}` });
                                }
                              : undefined
                          }
                        />
                      </motion.li>
                    ))}
                  </AnimatePresence>
                  {mine.length === 0 && !p.isHost && (
                    <li className="flex items-center gap-2 px-4 py-3 text-caption text-fg-2">
                      <span className="flex gap-1" aria-hidden>
                        {[0, 1, 2].map((i) => (
                          <span key={i} className="size-1 rounded-full bg-fg-3 animate-dot" style={{ animationDelay: `${i * 160}ms` }} />
                        ))}
                      </span>
                      Still choosing
                    </li>
                  )}
                </ul>
                {p.isHost && <HostPicker hasItems={mine.length > 0} onPick={(productId) => openSheet({ type: "product", productId, target: "group" })} />}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </section>
  );
}

function PersonHeader({ p }: { p: Participant }) {
  const hostName = useAppStore((s) => s.user.name);
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Avatar name={p.isHost ? (hostName ?? "You") : p.name} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-headline text-fg">
          {p.isHost ? "You" : p.name} <span className="text-body text-fg-2">· {p.seat}</span>
        </p>
        <p className="text-caption text-fg-2">{p.itemCount ? pluralise(p.itemCount, "item") : p.isHost ? "Add your snacks below" : "Joined"}</p>
      </div>
      <span className="price tnum text-headline text-fg">{formatINR(p.subtotal)}</span>
    </div>
  );
}

function ItemRow({ item, onRemove }: { item: GroupItem; onRemove?: () => void }) {
  const product = getProduct(item.productId);
  if (!product) return null;
  const desc = describeSelections(product, item.selections);
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <ProductImage item={product} radius="xs" size={56} />
      <div className="min-w-0 flex-1">
        <p className="text-body text-fg">
          <span className="tnum text-fg-2">{item.quantity} × </span>
          {product.name}
        </p>
        {desc && <p className="truncate text-caption text-fg-2">{desc}</p>}
      </div>
      <span className="price tnum text-body text-fg">{formatINR(item.unitPrice * item.quantity)}</span>
      {onRemove && <IconButton icon={Trash2} label={`Remove ${product.name}`} size="sm" onClick={onRemove} className="-mr-2" />}
    </div>
  );
}

function HostPicker({ hasItems, onPick }: { hasItems: boolean; onPick: (productId: string) => void }) {
  const products = POPULAR_PRODUCT_IDS.map(getProduct).filter((p) => p != null);
  return (
    <div className="border-t border-hairline bg-surface-muted/60 py-3">
      <p className="px-4 text-label text-fg">{hasItems ? "Add more" : "Pick yours"}</p>
      <ul className="mt-2 flex gap-3 overflow-x-auto px-4 no-scrollbar">
        {products.map((p) => (
          <li key={p.id} className="w-24 shrink-0">
            <button
              type="button"
              onClick={() => onPick(p.id)}
              className="group block w-full text-left active:scale-[0.97] transition-transform duration-(--dur-instant)"
              aria-label={`Add ${p.name} to the group order`}
            >
              <span className="relative block">
                <ProductImage item={p} radius="sm" />
                <span className="absolute bottom-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-primary text-on-primary shadow-raised">
                  <Plus size={16} strokeWidth={2.25} aria-hidden />
                </span>
              </span>
              <span className="mt-1.5 line-clamp-2 text-caption font-semibold text-fg">{p.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Split summary ---------- */

function SplitSummary({ view }: { view: GroupView }) {
  const group = useAppStore((s) => s.group);
  const setSplit = useAppStore((s) => s.setGroupSplit);
  const sendRequests = useAppStore((s) => s.sendSplitRequests);
  const showToast = useAppStore((s) => s.showToast);
  const hostName = useAppStore((s) => s.user.name);
  const mode = group?.split ?? "host";
  const people = view.participants.length;
  const share = people ? Math.ceil(view.total / people) : 0;
  const friends = view.participants.filter((p) => !p.isHost);
  const sentAt = group?.splitRequestedAt;
  const names = friends.map((f) => f.name).join(" & ");

  return (
    <section aria-labelledby="split-heading">
      <SectionHeader id="split-heading" title="Settle up" subtitle="Food prices only. Tax and fees are added at checkout." />
      <div className="rounded-md border border-hairline bg-surface p-4">
        <SegmentedControl
          label="How to pay"
          value={mode}
          onChange={setSplit}
          options={[
            { value: "host", label: "I'll pay for all" },
            { value: "even", label: "Split evenly" },
          ]}
        />
        <AnimatePresence mode="wait" initial={false}>
          {mode === "host" ? (
            <motion.div key="host" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={standard} className="mt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-body text-fg">You pay</span>
                <span className="price tnum text-title-3 text-fg">{formatINR(view.total)}</span>
              </div>
              <p className="mt-1 text-caption text-fg-2">Your treat. Friends don't need to do anything.</p>
            </motion.div>
          ) : (
            <motion.div key="even" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={standard} className="mt-4">
              <ul className="divide-y divide-hairline">
                {view.participants.map((p) => (
                  <li key={p.id} className="flex min-h-12 items-center gap-3">
                    <Avatar name={p.isHost ? (hostName ?? "You") : p.name} size="sm" />
                    <span className="flex-1 text-body text-fg">{p.isHost ? "You" : p.name}</span>
                    {!p.isHost && sentAt && (
                      <StatusChip tone="success" dot={false}>
                        <Check size={12} strokeWidth={2.5} aria-hidden className="-ml-0.5" />
                        Request sent
                      </StatusChip>
                    )}
                    <span className="price tnum text-body text-fg">{formatINR(share)}</span>
                  </li>
                ))}
              </ul>
              {friends.length === 0 ? (
                <p className="mt-2 text-caption text-fg-2">Waiting for friends to join before you can split.</p>
              ) : sentAt ? (
                <p className="mt-2 text-caption text-fg-2" aria-live="polite">
                  UPI requests sent to {names}. You'll still pay the full bill at checkout (simulated).
                </p>
              ) : (
                <Button
                  variant="tonal"
                  fullWidth
                  size="md"
                  className="mt-3"
                  disabled={view.total === 0}
                  onClick={() => {
                    sendRequests();
                    showToast({ message: `Requested ${formatINR(share)} each from ${names}`, tone: "success" });
                  }}
                >
                  Request {formatINR(share)} from {names}
                </Button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
