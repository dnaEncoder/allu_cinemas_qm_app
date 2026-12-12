import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, Headset } from "lucide-react";
import { cn } from "@/lib/cn";
import { quick, standard } from "@/lib/motion";
import { Chip } from "@/components/ui/Chip";
import { firstReply, type AgentReply, type HelpContext, type QuickReply, type TopicId } from "./help-scripts";

interface Message {
  id: number;
  from: "user" | "agent";
  text: string;
  resolution?: AgentReply["resolution"];
}

function typingDelay(text: string): number {
  return Math.min(1600, 700 + text.length * 9);
}

function TypingBubble() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.1 } }}
      transition={quick}
      className="flex w-fit items-center gap-1.5 rounded-md rounded-bl-xs bg-tonal px-4 py-3.5"
      aria-label="Support is typing"
      role="status"
    >
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1.5 rounded-full bg-fg-2 animate-dot" style={{ animationDelay: `${i * 0.16}s` }} />
      ))}
    </motion.div>
  );
}

export interface HelpChatProps {
  topic: TopicId;
  /** What the guest "said" to open the chat. */
  opener: string;
  /** Latest context; read when each reply arrives so it reflects live order state. */
  getContext: () => HelpContext;
  onResolved?: () => void;
}

/**
 * Simulated support chat: the guest's message, a typing indicator, a canned
 * reply built from the real order, quick-reply chips, and a resolution card.
 */
export function HelpChat({ topic, opener, getContext, onResolved }: HelpChatProps) {
  const [messages, setMessages] = useState<Message[]>([{ id: 0, from: "user", text: opener }]);
  const [typing, setTyping] = useState(true);
  const [chips, setChips] = useState<QuickReply[]>([]);
  const nextId = useRef(1);
  const timers = useRef<number[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const resolvedRef = useRef(false);

  const schedule = (make: () => AgentReply, delayFrom: string) => {
    const t = window.setTimeout(() => {
      const ctx = getContext();
      const reply = make();
      setTyping(false);
      setMessages((m) => [...m, { id: nextId.current++, from: "agent", text: reply.text, resolution: reply.resolution }]);
      setChips(reply.chips ?? []);
      reply.effect?.(ctx);
      if (reply.resolution && !resolvedRef.current) {
        resolvedRef.current = true;
        onResolved?.();
      }
    }, typingDelay(delayFrom));
    timers.current.push(t);
  };

  // First reply (typing is already showing). Cleared on unmount.
  useEffect(() => {
    schedule(() => firstReply(topic, getContext()), opener);
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages, typing, chips]);

  const choose = (chip: QuickReply) => {
    setMessages((m) => [...m, { id: nextId.current++, from: "user", text: chip.label }]);
    setTyping(true);
    setChips([]);
    schedule(() => chip.next(getContext()), chip.label);
  };

  return (
    <div className="flex flex-col">
      <p className="mb-4 flex items-center justify-center gap-2 text-caption text-fg-2">
        <span className="flex size-6 items-center justify-center rounded-full bg-accent-soft text-mark">
          <Headset size={16} strokeWidth={1.75} aria-hidden />
        </span>
        Sana from Allu Cinemas guest support
      </p>
      <div role="log" aria-live="polite" aria-label="Support chat" className="flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <motion.div
              key={m.id}
              layout="position"
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={standard}
              className={cn("flex flex-col gap-2", m.from === "user" ? "items-end" : "items-start")}
            >
              <p
                className={cn(
                  "max-w-[85%] rounded-md px-4 py-2.5 text-body",
                  m.from === "user" ? "rounded-br-xs bg-primary text-on-primary" : "rounded-bl-xs bg-tonal text-fg",
                )}
              >
                <span className="sr-only">{m.from === "user" ? "You: " : "Sana: "}</span>
                {m.text}
              </p>
              {m.resolution && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...standard, delay: 0.15 }}
                  className="flex w-full items-start gap-3 rounded-md border border-success/30 bg-success-soft px-4 py-3"
                >
                  <CircleCheck size={20} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-success" />
                  <div className="min-w-0">
                    <p className="text-label text-fg">{m.resolution.title}</p>
                    <p className="text-caption text-fg-2">{m.resolution.body}</p>
                  </div>
                </motion.div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        <AnimatePresence>{typing && <TypingBubble key="typing" />}</AnimatePresence>
      </div>

      <AnimatePresence>
        {!typing && chips.length > 0 && (
          <motion.div
            key={messages.length}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={quick}
            role="group"
            aria-label="Quick replies"
            className="mt-4 flex flex-wrap justify-end gap-2"
          >
            {chips.map((c) => (
              <Chip key={c.label} onClick={() => choose(c)} className={c.tone === "danger" ? "border-danger/40 text-danger" : undefined}>
                {c.label}
              </Chip>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <div ref={endRef} className="h-px" />
    </div>
  );
}
