/* Help sheet: canned, context-aware support replies built from the real order.
   Pure functions; side effects are returned as `effect` and run by the chat
   when the agent's reply "arrives". */
import type { Order, OrderStatus } from "@/types";
import { formatClock, formatINR } from "@/lib/format";
import { THEATRE } from "@/data/session";
import { PAYMENT_LABEL, aboutMinutes, isCancellable, queueLine, wasCharged } from "./order-copy";

export type TopicId = "late" | "wrong" | "staff" | "payment" | "cancel";

export interface HelpActions {
  pushNotification: (n: { kind: "system" | "order"; title: string; body: string; href?: string }) => void;
  cancelOrder: (orderId: string) => boolean;
  refreshQr: (orderId: string) => void;
  showToast: (t: { message: string; tone?: "neutral" | "success" | "error" }) => void;
  /** Navigate and close the sheet. */
  go: (to: string) => void;
}

export interface HelpContext {
  order: Order | null;
  status: OrderStatus | null;
  now: number;
  /** "Screen 1 · G12" or "your seat". */
  seat: string;
  /** "G12" or "your seat". */
  seatShort: string;
  firstName: string | null;
  phone: string | null;
  actions: HelpActions;
}

export interface QuickReply {
  label: string;
  tone?: "danger";
  /** What the agent says after this chip. */
  next: (ctx: HelpContext) => AgentReply;
}

export interface AgentReply {
  text: string;
  /** A closing "it's handled" card. */
  resolution?: { title: string; body: string };
  chips?: QuickReply[];
  effect?: (ctx: HelpContext) => void;
}

const ACTIVE: OrderStatus[] = ["awaiting_payment", "scheduled", "placed", "preparing", "ready", "on_the_way"];
const DONE: OrderStatus[] = ["collected", "delivered"];

function ref(order: Order | null): string {
  return order ? `SR-${order.id.slice(2)}` : "SR-10422";
}

const thanks: QuickReply = { label: "Thanks!", next: () => ({ text: "Anytime. Enjoy the rest of the show." }) };

/* ---------- Call staff ---------- */

function callStaff(ctx: HelpContext, reason: string): AgentReply {
  return {
    text: `Done. A staff member is on the way to ${ctx.seat} now. They usually reach you within 2 minutes.`,
    resolution: { title: `A staff member is coming to ${ctx.seatShort}`, body: `${reason} · usually within 2 min` },
    effect: (c) =>
      c.actions.pushNotification({
        kind: "system",
        title: `Staff on the way to ${c.seatShort}`,
        body: `${reason}. Look out for an Allu Cinemas usher with a torch.`,
        href: c.order ? `/orders/${c.order.id}` : undefined,
      }),
    chips: [
      { label: "Bring napkins too", next: () => ({ text: "Noted. They'll bring napkins and cutlery with them.", chips: [thanks] }) },
      { label: "It's about a spill", next: () => ({ text: "Got it. They'll bring a cleaning kit, so please mind your step.", chips: [thanks] }) },
      thanks,
    ],
  };
}

/* ---------- Something missing / wrong ---------- */

function replacement(item: string, ctx: HelpContext): AgentReply {
  return {
    text: `Sorry about that. We're making a fresh ${item} now and a staff member will bring it to ${ctx.seatShort}, about 4 minutes. No charge.`,
    resolution: { title: "Replacement on its way", body: `${item} · to ${ctx.seatShort} · about 4 min` },
    effect: (c) =>
      c.actions.pushNotification({
        kind: "order",
        title: "Replacement on its way",
        body: `A fresh ${item} is coming to ${c.seatShort}. Ref ${ref(c.order)}.`,
        href: c.order ? `/orders/${c.order.id}` : undefined,
      }),
    chips: [thanks],
  };
}

function wrongItem(ctx: HelpContext): AgentReply {
  const o = ctx.order;
  if (!o) {
    return {
      text: "I can't find a recent order on your account. A supervisor can help in person.",
      chips: [{ label: "Send someone to my seat", next: (c) => callStaff(c, "Order problem") }],
    };
  }
  if (ctx.status && !DONE.includes(ctx.status) && ctx.status !== "ready") {
    return {
      text: `${o.token} hasn't reached you yet, so nothing can be missing so far. If anything's off when it arrives, come back here and I'll sort it straight away.`,
      chips: [{ label: "I'd like to change my order", next: (c) => callStaff(c, "Change an order") }, thanks],
    };
  }
  const chips: QuickReply[] = o.items.slice(0, 3).map((l) => ({ label: l.name, next: (c) => replacement(l.name, c) }));
  chips.push({ label: "Something else", next: (c) => callStaff(c, "Order problem") });
  return { text: `Sorry, ${ctx.firstName ?? "that's not good"}. Which item from ${o.token} isn't right?`, chips };
}

/* ---------- My order is late ---------- */

function lateOrder(ctx: HelpContext): AgentReply {
  const o = ctx.order;
  const s = ctx.status;
  if (!o || !s) {
    return {
      text: "I can't see an active order on your account. If you ordered at the counter, show your token there.",
      chips: [{ label: "Call staff to my seat", next: (c) => callStaff(c, "Order enquiry") }],
    };
  }
  const flag: QuickReply = {
    label: "Send someone to check",
    next: (c) => ({
      text: `I've flagged ${o.token} with the Counter ${o.counter} supervisor. If it isn't ready by ${formatClock(c.now + 5 * 60_000)}, they'll bring it to ${c.seatShort} themselves.`,
      resolution: { title: `${o.token} flagged as priority`, body: `Counter ${o.counter} supervisor · ref ${ref(o)}` },
      effect: (cc) =>
        cc.actions.pushNotification({
          kind: "order",
          title: `${o.token} flagged as priority`,
          body: `The Counter ${o.counter} supervisor is checking on your order.`,
          href: `/orders/${o.id}`,
        }),
      chips: [thanks],
    }),
  };
  const wait: QuickReply = {
    label: "I'll wait",
    next: (c) => ({ text: `Thanks for your patience${c.firstName ? `, ${c.firstName}` : ""}. We'll buzz you the moment it's ready.` }),
  };
  switch (s) {
    case "awaiting_payment":
      return {
        text: `${o.token} hasn't been paid yet, so the kitchen hasn't started. Pay at Counter ${o.counter} and it goes straight in.`,
        chips: [{ label: "Show my payment QR", next: () => ({ text: "Opening it now.", effect: (cc) => cc.actions.go(`/orders/${o.id}/qr`) }) }],
      };
    case "scheduled":
      return {
        text: `${o.token} is scheduled, not late. The kitchen starts at ${formatClock(o.prepStartAt ?? ctx.now)} so it's hot when the interval begins at ${formatClock(o.readyAt ?? ctx.now)}.`,
        chips: [wait],
      };
    case "placed":
    case "preparing": {
      const left = o.readyAt ? `${aboutMinutes(o.readyAt - ctx.now)} left` : "a few minutes left";
      const q = queueLine(o, ctx.now);
      return {
        text: `Your order ${o.token} is ${s === "placed" ? "in the queue" : "being prepared"}, ${left}.${q ? ` ${q}.` : ""}`,
        chips: [flag, wait],
      };
    }
    case "ready":
      return {
        text: `Good news: ${o.token} is ready at Counter ${o.counter}. Show your token or QR there.`,
        chips: [
          {
            label: "Bring it to my seat",
            next: (c) => ({
              text: `No problem. A staff member is bringing ${o.token} to ${c.seat}, about 3 minutes. No delivery fee this time.`,
              resolution: { title: `A staff member is coming to ${c.seatShort}`, body: `With ${o.token} · about 3 min` },
              effect: (cc) =>
                cc.actions.pushNotification({
                  kind: "order",
                  title: `${o.token} is coming to ${cc.seatShort}`,
                  body: "A staff member is bringing your order to your seat.",
                  href: `/orders/${o.id}`,
                }),
              chips: [thanks],
            }),
          },
          { label: "On my way", next: () => ({ text: "Perfect. It's kept warm at the pass until you get there." }) },
        ],
      };
    case "on_the_way": {
      const left = o.deliveredAt ? aboutMinutes(o.deliveredAt - ctx.now) : "a couple of minutes";
      return {
        text: `${o.token} is on its way to ${o.seatLabel}, ${left} away. The runner will find you, so please stay seated.`,
        chips: [wait],
      };
    }
    case "collected":
    case "delivered":
      return {
        text: `${o.token} was ${s} at ${formatClock(o.collectedAt ?? o.deliveredAt ?? ctx.now)}. Was something wrong with it?`,
        chips: [
          { label: "Yes, report a problem", next: (c) => wrongItem(c) },
          { label: "No, all good", next: () => ({ text: "Great. Enjoy the show!" }) },
        ],
      };
    case "expired":
    case "cancelled":
      return {
        text: `${o.token} was ${s === "expired" ? "never paid, so the QR expired" : "cancelled"}, so it won't be prepared. Nothing more is owed.`,
        chips: [thanks],
      };
  }
}

/* ---------- Payment ---------- */

function payment(ctx: HelpContext): AgentReply {
  const o = ctx.order;
  const s = ctx.status;
  if (!o || !s) {
    return {
      text: `I can't see a recent payment on your account. Counter ${THEATRE.counter} can look it up with your phone number.`,
      chips: [{ label: "Call staff to my seat", next: (c) => callStaff(c, "Payment question") }],
    };
  }
  if (s === "awaiting_payment") {
    return {
      text: `${o.token} is waiting for payment at Counter ${o.counter}. Your QR is valid until ${formatClock(o.expiresAt ?? ctx.now)}.`,
      chips: [
        { label: "Show my payment QR", next: () => ({ text: "Opening it now.", effect: (c) => c.actions.go(`/orders/${o.id}/qr`) }) },
        {
          label: "Can I pay online?",
          next: () => ({
            text: "Counter orders are paid at the counter. To pay by UPI instead, cancel this one and order again. Your cart is saved.",
          }),
        },
      ],
    };
  }
  if (s === "expired") {
    return {
      text: `The QR for ${o.token} expired before payment, so nothing was charged.`,
      chips: [
        {
          label: "Get a fresh QR",
          next: () => ({
            text: "Done. Here's a new one, valid for 5 minutes.",
            effect: (c) => {
              c.actions.refreshQr(o.id);
              c.actions.go(`/orders/${o.id}/qr`);
            },
          }),
        },
      ],
    };
  }
  const method = PAYMENT_LABEL[o.paymentMethod];
  const refund = (label: string): QuickReply => ({
    label,
    next: () => ({
      text: `I've raised a payment check for ${o.id}. If an extra amount went through, it returns to your ${method} in 3 to 5 working days. You don't need to do anything else.`,
      resolution: { title: "Payment check raised", body: `Ref ${ref(o)} · update by SMS within 24 hours` },
      effect: (cc) =>
        cc.actions.pushNotification({
          kind: "system",
          title: "Payment check raised",
          body: `We're checking ${o.id} (${formatINR(o.totals.total)}). Ref ${ref(o)}.`,
          href: `/orders/${o.id}`,
        }),
      chips: [thanks],
    }),
  });
  const paidLine = o.paidAt
    ? `${o.token} was paid ${formatINR(o.totals.total)} by ${method} at ${formatClock(o.paidAt)}.`
    : `${o.token} came to ${formatINR(o.totals.total)}.`;
  return {
    text: `${paidLine}${s === "cancelled" && wasCharged(o) ? " The refund is already on its way." : ""} What went wrong?`,
    chips: [
      refund("I was charged twice"),
      refund("Money left my account but it failed"),
      {
        label: "I need a GST invoice",
        next: (c) => ({
          text: `It's under Receipt on this order screen.${c.phone ? ` I've also sent a copy by SMS to +91 ${c.phone}.` : ""}`,
          chips: [thanks],
        }),
      },
    ],
  };
}

/* ---------- Cancel ---------- */

function cancel(ctx: HelpContext): AgentReply {
  const o = ctx.order;
  if (!o || !isCancellable(ctx.status)) {
    return { text: "This order is already with the kitchen, so it can't be cancelled now. It'll be ready soon." };
  }
  const money = wasCharged(o)
    ? `The ${formatINR(o.totals.total)} you paid by ${PAYMENT_LABEL[o.paymentMethod]} comes back in 3 to 5 working days.`
    : "Nothing has been charged yet.";
  return {
    text: `Cancel ${o.token}? ${money}`,
    chips: [
      {
        label: "Yes, cancel it",
        tone: "danger",
        next: (c) => {
          const ok = c.actions.cancelOrder(o.id);
          if (!ok) {
            return { text: `Sorry, the kitchen has just started on ${o.token}, so it can't be cancelled now. It'll be ready soon.` };
          }
          return {
            text: `Done. ${o.token} is cancelled. ${
              wasCharged(o)
                ? `${formatINR(o.totals.total)} will be back on your ${PAYMENT_LABEL[o.paymentMethod]} in 3 to 5 working days.`
                : "Nothing was charged."
            }`,
            resolution: { title: "Order cancelled", body: `${o.id} · ${wasCharged(o) ? "refund started" : "nothing charged"}` },
            effect: (cc) => cc.actions.showToast({ message: `Order ${o.token} cancelled`, tone: "success" }),
          };
        },
      },
      { label: "Keep my order", next: () => ({ text: `No problem. ${o.token} stays in the queue.` }) },
    ],
  };
}

export function firstReply(topic: TopicId, ctx: HelpContext): AgentReply {
  switch (topic) {
    case "late":
      return lateOrder(ctx);
    case "wrong":
      return wrongItem(ctx);
    case "staff":
      return callStaff(ctx, "Assistance requested");
    case "payment":
      return payment(ctx);
    case "cancel":
      return cancel(ctx);
  }
}

export function isActive(status: OrderStatus | null): boolean {
  return status != null && ACTIVE.includes(status);
}
