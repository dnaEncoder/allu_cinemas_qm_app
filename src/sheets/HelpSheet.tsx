import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Armchair, ArrowLeft, CircleX, Clock, CreditCard, PackageX, type LucideIcon } from "lucide-react";
import type { SheetComponentProps } from "./types";
import { useAppStore, getNow } from "@/store";
import { useLiveOrder, useOrder, useOrderStatus } from "@/store/hooks";
import { getOrderStatus, ORDER_STATUS_META } from "@/store/selectors";
import { seatLabel } from "@/data/session";
import { standard } from "@/lib/motion";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { ListGroup, ListRow } from "@/components/ui/ListRow";
import { HelpChat } from "@/features/orders/HelpChat";
import { isCancellable } from "@/features/orders/order-copy";
import type { HelpContext, TopicId } from "@/features/orders/help-scripts";

interface Topic {
  id: TopicId;
  label: string;
  hint: string;
  icon: LucideIcon;
}

const TOPICS: Topic[] = [
  { id: "late", label: "My order is late", hint: "Check where it is", icon: Clock },
  { id: "wrong", label: "Something's missing or wrong", hint: "We'll replace it", icon: PackageX },
  { id: "staff", label: "Call staff to my seat", hint: "Usually within 2 min", icon: Armchair },
  { id: "payment", label: "Payment issue", hint: "Charged twice, failed, invoice", icon: CreditCard },
  { id: "cancel", label: "Cancel order", hint: "Only before the kitchen starts", icon: CircleX },
];

/** Help: topics → a simulated support chat that knows the order. */
export function HelpSheet({ spec, open, onOpenChange, close }: SheetComponentProps<"help">) {
  // Reset to the topic list every time the sheet opens (adjust-state-during-render pattern).
  const [prevOpen, setPrevOpen] = useState(open);
  const [round, setRound] = useState(0);
  const [topic, setTopic] = useState<Topic | null>(null);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setRound((r) => r + 1);
      setTopic(null);
    }
  }

  const byId = useOrder(spec.orderId);
  const live = useLiveOrder();
  const latest = useAppStore((s) => s.orders[0]);
  const order = byId ?? live ?? latest ?? null;
  const status = useOrderStatus(order ?? undefined);

  const description = order && status ? `Order ${order.token} · ${ORDER_STATUS_META[status].short}` : "We're here during the show";

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={topic ? topic.label : "Need help?"}
      description={topic ? description : order ? `${description}. Pick a topic and we'll sort it out.` : description}
      size={topic ? "full" : "auto"}
    >
      <HelpBody key={`${spec.orderId ?? "none"}-${round}`} order={order} topic={topic} setTopic={setTopic} close={close} />
    </Sheet>
  );
}

function HelpBody({
  order,
  topic,
  setTopic,
  close,
}: {
  order: ReturnType<typeof useOrder> | null;
  topic: Topic | null;
  setTopic: (t: Topic | null) => void;
  close: () => void;
}) {
  const navigate = useNavigate();
  const status = useOrderStatus(order ?? undefined);
  const session = useAppStore((s) => s.session);
  const user = useAppStore((s) => s.user);
  const pushNotification = useAppStore((s) => s.pushNotification);
  const cancelOrder = useAppStore((s) => s.cancelOrder);
  const refreshQr = useAppStore((s) => s.refreshQr);
  const showToast = useAppStore((s) => s.showToast);
  const [resolved, setResolved] = useState(false);
  const [chatKey, setChatKey] = useState(0);

  // The chat reads the latest context when each reply arrives.
  const ctxRef = useRef<HelpContext | null>(null);
  useEffect(() => {
    const seatShort = order?.seatLabel && order.seatLabel !== "—" ? order.seatLabel : session ? seatLabel(session) : "your seat";
    const screen = order?.screen || session?.screen;
    ctxRef.current = {
      order: order ?? null,
      status,
      now: getNow(),
      seatShort,
      seat: screen && seatShort !== "your seat" ? `${screen} · Seat ${seatShort}` : seatShort,
      firstName: user.name,
      phone: user.phone,
      actions: {
        pushNotification,
        cancelOrder,
        refreshQr,
        showToast,
        go: (to) => {
          close();
          navigate(to);
        },
      },
    };
  });
  const getContext = useCallback((): HelpContext => {
    const c = ctxRef.current!;
    // Re-derive status at the moment of reading so replies are never stale.
    const now = getNow();
    const fresh = c.order ? useAppStore.getState().orders.find((o) => o.id === c.order!.id) ?? c.order : null;
    return { ...c, now, order: fresh, status: fresh ? getOrderStatus(fresh, now) : null };
  }, []);

  const topics = TOPICS.filter((t) => t.id !== "cancel" || (order && isCancellable(status)));

  return (
    <AnimatePresence mode="wait" initial={false}>
      {topic ? (
        <motion.div
          key={`chat-${chatKey}`}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 16 }}
          transition={standard}
          className="flex flex-col"
        >
          <Button
            variant="text"
            size="sm"
            chevron={false}
            leadingIcon={ArrowLeft}
            className="-ml-3 mb-3 self-start"
            onClick={() => {
              setTopic(null);
              setResolved(false);
              setChatKey((k) => k + 1);
            }}
          >
            All topics
          </Button>
          <HelpChat topic={topic.id} opener={topic.label} getContext={getContext} onResolved={() => setResolved(true)} />
          <AnimatePresence>
            {resolved && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ ...standard, delay: 0.4 }}>
                <Button variant="primary" fullWidth className="mt-6" onClick={close}>
                  Done
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ) : (
        <motion.div
          key="topics"
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={standard}
        >
          <ListGroup>
            {topics.map((t) => (
              <ListRow
                key={t.id}
                leading={
                  <span className={t.id === "cancel" ? "text-danger" : "text-fg"}>
                    <t.icon size={20} strokeWidth={1.75} aria-hidden />
                  </span>
                }
                title={t.label}
                subtitle={t.hint}
                destructive={t.id === "cancel"}
                onClick={() => setTopic(t)}
              />
            ))}
          </ListGroup>
          <p className="mt-4 px-1 text-caption text-fg-2">
            Guest support is staffed for every show. For anything urgent, any usher with a torch can help.
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
