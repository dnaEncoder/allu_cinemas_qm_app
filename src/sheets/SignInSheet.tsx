/* Simulated sign-in: phone (+91) → 6-box OTP auto-read from "SMS" → name (new numbers) → success. */
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, MessageSquareText } from "lucide-react";
import type { SheetComponentProps } from "./types";
import { getNow, useAppStore } from "@/store";
import { useNow, useTierInfo } from "@/store/hooks";
import { fakeFetch } from "@/lib/fakeFetch";
import { cn } from "@/lib/cn";
import { formatPoints } from "@/lib/format";
import { celebrate, standard } from "@/lib/motion";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { formatPhone, isValidMobile, phoneDigits } from "@/features/account/account-utils";

type Step = "phone" | "otp" | "name" | "done";
const RESEND_SECONDS = 30;
const OTP_LENGTH = 6;

interface FlowState {
  step: Step;
  digits: string;
  code: string;
  otp: string;
  sentAt: number;
  name: string;
  busy: boolean;
  error: string | null;
  autoFilled: boolean;
  returning: boolean;
}

const fresh = (): FlowState => ({ step: "phone", digits: "", code: "", otp: "", sentAt: 0, name: "", busy: false, error: null, autoFilled: false, returning: false });
const newCode = () => String(Math.floor(100000 + Math.random() * 900000));

const COPY: Record<Step, { title: string; description?: string }> = {
  phone: { title: "Sign in", description: "Save your points, vouchers and favourites to your number." },
  otp: { title: "Enter the code" },
  name: { title: "What should we call you?", description: "So the counter knows whose popcorn it is." },
  done: { title: "You're in" },
};

export function SignInSheet({ open, onOpenChange, close }: SheetComponentProps<"sign-in">) {
  const signIn = useAppStore((s) => s.signIn);
  const knownMembers = useAppStore((s) => s.knownMembers);
  const [f, setF] = useState<FlowState>(fresh);
  const [wasOpen, setWasOpen] = useState(open);
  const reduce = useReducedMotion();

  // Start over every time the sheet opens (adjust state during render).
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setF(fresh());
  }

  const patch = (p: Partial<FlowState>) => setF((s) => ({ ...s, ...p }));

  async function sendCode() {
    if (!isValidMobile(f.digits)) {
      patch({ error: "Enter a 10-digit mobile number starting with 6, 7, 8 or 9" });
      return;
    }
    patch({ busy: true, error: null });
    await fakeFetch(650);
    patch({ busy: false, step: "otp", code: newCode(), otp: "", sentAt: getNow(), autoFilled: false });
  }

  async function verify(otp: string) {
    if (f.busy || f.step !== "otp") return;
    patch({ busy: true, error: null });
    await fakeFetch(600);
    if (otp !== f.code) {
      patch({ busy: false, error: "That code doesn't match. Check the SMS and try again.", otp: "", autoFilled: false });
      return;
    }
    const name = knownMembers[f.digits];
    if (name) {
      signIn(name, formatPhone(f.digits));
      patch({ busy: false, step: "done", name, returning: true });
    } else {
      patch({ busy: false, step: "name" });
    }
  }

  function finishName() {
    const name = f.name.trim();
    if (name.length < 2) {
      patch({ error: "Add at least two letters" });
      return;
    }
    signIn(name, formatPhone(f.digits));
    patch({ step: "done", error: null });
  }

  const footer = {
    phone: (
      <Button fullWidth loading={f.busy} disabled={f.digits.length < 10} onClick={sendCode}>
        Send code
      </Button>
    ),
    otp: (
      <Button fullWidth loading={f.busy} disabled={f.otp.length < OTP_LENGTH} onClick={() => verify(f.otp)}>
        Verify
      </Button>
    ),
    name: (
      <Button fullWidth disabled={f.name.trim().length < 2} onClick={finishName}>
        Continue
      </Button>
    ),
    done: (
      <Button fullWidth onClick={close}>
        Done
      </Button>
    ),
  }[f.step];

  const copy = COPY[f.step];
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={copy.title}
      description={f.step === "otp" ? `Sent by SMS to +91 ${formatPhone(f.digits)}` : copy.description}
      footer={footer}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={f.step}
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, x: -12 }}
          transition={standard}
        >
          {f.step === "phone" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendCode();
              }}
            >
              <TextField
                label="Mobile number"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="98480 12345"
                leading={<span className="text-body font-semibold text-fg">+91</span>}
                value={formatPhone(f.digits)}
                onChange={(e) => patch({ digits: phoneDigits(e.target.value), error: null })}
                error={f.error ?? undefined}
                hint={f.error ? undefined : "We'll text a 6-digit code. Standard SMS rates don't apply in this prototype."}
                className="tnum"
              />
            </form>
          )}
          {f.step === "otp" && <OtpStep f={f} active={open} patch={patch} onComplete={verify} />}
          {f.step === "name" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                finishName();
              }}
            >
              <TextField
                label="Your name"
                autoComplete="given-name"
                placeholder="First name"
                value={f.name}
                maxLength={30}
                onChange={(e) => patch({ name: e.target.value, error: null })}
                error={f.error ?? undefined}
                hint={f.error ? undefined : "New number. Welcome to Allu Cinemas rewards."}
              />
            </form>
          )}
          {f.step === "done" && <Success name={f.name || "there"} returning={f.returning} phone={f.digits} />}
        </motion.div>
      </AnimatePresence>
    </Sheet>
  );
}

function OtpStep({ f, active, patch, onComplete }: { f: FlowState; active: boolean; patch: (p: Partial<FlowState>) => void; onComplete: (otp: string) => void }) {
  const now = useNow(1000);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const left = Math.min(RESEND_SECONDS, Math.max(0, RESEND_SECONDS - Math.floor((now - f.sentAt) / 1000)));

  // "Read" the code from SMS after ~1.2s, digit by digit, then verify.
  useEffect(() => {
    if (!f.code || !active) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    timers.push(
      setTimeout(() => {
        for (let i = 1; i <= OTP_LENGTH; i++) {
          timers.push(
            setTimeout(() => {
              patch({ otp: f.code.slice(0, i), autoFilled: true, error: null });
              if (i === OTP_LENGTH) timers.push(setTimeout(() => onComplete(f.code), 250));
            }, i * 70),
          );
        }
      }, 1200),
    );
    return () => timers.forEach(clearTimeout);
    // Re-run only when a new code is sent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.code, f.sentAt, active]);

  function setAt(i: number, ch: string) {
    const arr = f.otp.padEnd(OTP_LENGTH, " ").split("");
    arr[i] = ch || " ";
    const next = arr.join("").replace(/\s+$/, "");
    patch({ otp: next.replace(/\s/g, ""), error: null });
    const full = next.replace(/\s/g, "");
    if (ch && i < OTP_LENGTH - 1) refs.current[i + 1]?.focus();
    if (full.length === OTP_LENGTH) onComplete(full);
  }

  function onKey(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !f.otp[i] && i > 0) {
      refs.current[i - 1]?.focus();
      setAt(i - 1, "");
    }
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const d = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!d) return;
    e.preventDefault();
    patch({ otp: d, error: null });
    if (d.length === OTP_LENGTH) onComplete(d);
  }

  return (
    <div>
      <div className="flex justify-between gap-2" role="group" aria-label="6-digit code">
        {Array.from({ length: OTP_LENGTH }, (_, i) => {
          const ch = f.otp[i] ?? "";
          return (
            <motion.input
              key={i}
              ref={(el) => {
                refs.current[i] = el;
              }}
              value={ch}
              onChange={(e) => setAt(i, e.target.value.replace(/\D/g, "").slice(-1))}
              onKeyDown={(e) => onKey(i, e)}
              onPaste={onPaste}
              inputMode="numeric"
              autoComplete={i === 0 ? "one-time-code" : "off"}
              aria-label={`Digit ${i + 1}`}
              animate={ch ? { scale: [1, 1.06, 1] } : { scale: 1 }}
              transition={{ duration: 0.18 }}
              className={cn(
                "h-14 w-full min-w-0 rounded-sm border-[1.5px] bg-surface text-center text-title-3 tnum text-fg outline-none transition-colors duration-(--dur-quick) focus:border-focus",
                f.error ? "border-danger" : ch ? "border-mark/60 bg-accent-soft" : "border-hairline",
              )}
            />
          );
        })}
      </div>
      <p aria-live="polite" className={cn("mt-3 flex items-center gap-2 text-caption", f.error ? "text-danger" : "text-fg-2")}>
        {f.error ? (
          f.error
        ) : f.autoFilled ? (
          <>
            <Check size={16} strokeWidth={2} aria-hidden className="text-success" /> Code filled from SMS
          </>
        ) : (
          <>
            <MessageSquareText size={16} strokeWidth={1.75} aria-hidden className="animate-pulse" /> Waiting for the SMS…
          </>
        )}
      </p>
      <div className="mt-4 flex items-center justify-between">
        <Button variant="text" size="sm" chevron={false} onClick={() => patch({ step: "phone", otp: "", code: "", error: null })}>
          Change number
        </Button>
        {left > 0 ? (
          <span className="tnum text-caption text-fg-2" role="timer">
            Resend in 0:{String(left).padStart(2, "0")}
          </span>
        ) : (
          <Button
            variant="text"
            size="sm"
            chevron={false}
            onClick={() => patch({ code: newCode(), otp: "", sentAt: getNow(), autoFilled: false, error: null })}
          >
            Resend code
          </Button>
        )}
      </div>
    </div>
  );
}

function Success({ name, returning, phone }: { name: string; returning: boolean; phone: string }) {
  const reduce = useReducedMotion();
  const points = useAppStore((s) => s.points);
  const tier = useTierInfo();
  return (
    <div className="flex flex-col items-center pb-2 pt-2 text-center" aria-live="polite">
      <motion.span
        initial={reduce ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={celebrate}
        className="flex size-16 items-center justify-center rounded-full bg-primary text-on-primary"
      >
        <Check size={32} strokeWidth={2.5} aria-hidden />
      </motion.span>
      <p className="mt-4 text-title-2 text-fg">
        {returning ? "Welcome back" : "Welcome"}, {name}
      </p>
      <p className="mt-1 text-body text-fg-2">
        {tier.tier.name} member · <span className="tnum">{formatPoints(points)}</span> points
      </p>
      <p className="mt-0.5 tnum text-caption text-fg-2">Saved to +91 {formatPhone(phone)}</p>
    </div>
  );
}
