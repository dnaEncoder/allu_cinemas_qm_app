/* Settings page pieces: the section frame, the per-section draft (dirty state, validation, save with
   one Undo), the sticky save bar and field helpers. Data sections (Targets, Alert thresholds,
   Costing) save per section; Appearance and Demo apply immediately. */
import { useCallback, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import * as F from "../../metrics/format";
import { useAppNow } from "../../state/clock";
import { useGlobalSearch } from "../../state/filters";
import { Kbd } from "../../ui";
import { Btn, focusFirstInvalid } from "../menu/common";
import type { Change, SectionDraft } from "./draft";

/* ---------------- section frame ---------------- */

export function SettingsSection({ id, title, icon: Icon, detail, aside, children, className }: { id: string; title: string; icon: LucideIcon; detail: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={cn("scroll-mt-20", className)} data-settings-section>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 id={`${id}-h`} tabIndex={-1} className="flex items-center gap-2 text-title-3 text-fg outline-none">
            <Icon size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-fg-2" />
            {title}
          </h2>
          <p className="mt-1 max-w-[46rem] text-label text-fg-2">{detail}</p>
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** The card a section's rows sit in. */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-md border border-hairline bg-surface shadow-raised", className)}>{children}</div>;
}

/** A labelled group inside a card ("Sales", "Food cost by category"). */
export function GroupLabel({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-hairline px-(--adm-card-pad) pt-4 pb-2">
      <h3 className="text-overline text-fg-2">{children}</h3>
      {aside && <span className="text-caption text-fg-2">{aside}</span>}
    </div>
  );
}

/** Gold dot beside an edited label (a mark, never text) with a screen-reader word. */
export function DirtyDot({ on }: { on: boolean }) {
  if (!on) return null;
  return (
    <>
      <span aria-hidden className="inline-block size-1.5 shrink-0 rounded-full bg-mark" />
      <span className="sr-only">(unsaved)</span>
    </>
  );
}

export function UsedBy({ links }: { links: { label: string; to: string }[] }) {
  const search = useGlobalSearch();
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1 text-caption text-fg-2">
      Used by{" "}
      {links.map((l, i) => (
        <span key={l.to + l.label}>
          <Link to={`${l.to}${search}`} className="text-fg underline decoration-hairline underline-offset-2 hover:decoration-fg">
            {l.label}
          </Link>
          {i < links.length - 1 ? "," : ""}
        </span>
      ))}
    </span>
  );
}

/* ---------------- form + save bar ---------------- */

/** A section form: Enter in a field or ⌘S saves, the bar shows what's pending; after saving it points
 *  at where the change shows up. */
export function SectionForm({
  label,
  draft,
  invalid,
  onSave,
  savedNote,
  children,
}: {
  label: string;
  draft: Pick<SectionDraft<unknown>, "dirty" | "reset" | "setAttempted"> & { changes: Change[] };
  /** Any validation error (blocks save). */
  invalid: boolean;
  onSave: () => void;
  /** Shown after a save: where the change lands. */
  savedNote: { text: string; to: string; cta: string };
  children: ReactNode;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const now = useAppNow();
  const search = useGlobalSearch();
  const [justSaved, setJustSaved] = useState<number | null>(null);
  const { dirty, changes } = draft;
  // A new edit retires the "Saved" note (derived during render, no effect needed).
  if (dirty && justSaved != null) setJustSaved(null);

  const submit = useCallback(() => {
    if (!dirty) return;
    if (invalid) {
      draft.setAttempted(true);
      focusFirstInvalid(ref.current);
      return;
    }
    onSave();
    setJustSaved(now);
  }, [dirty, invalid, draft, onSave, now]);

  const onKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      submit();
    }
  };

  return (
    <form
      ref={ref}
      noValidate
      aria-label={label}
      onKeyDown={onKeyDown}
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        submit();
      }}
    >
      {children}
      <div aria-live="polite" className={cn("sticky bottom-4 z-10 mt-3 transition-opacity duration-(--dur-quick)", dirty || justSaved != null ? "opacity-100" : "pointer-events-none h-0 opacity-0")}>
        {dirty ? (
          <div className="flex items-center gap-3 rounded-md border border-hairline bg-surface-raised px-4 py-2.5 shadow-float">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-mark" />
            <p className="min-w-0 flex-1 truncate text-label text-fg">
              <span className="font-semibold">
                {changes.length} unsaved change{changes.length === 1 ? "" : "s"}
              </span>
              <span className="text-fg-2">
                {" "}
                · {changes.slice(0, 2).map((c) => `${c.what} ${c.from} → ${c.to}`).join(", ")}
                {changes.length > 2 ? `, +${changes.length - 2} more` : ""}
              </span>
            </p>
            <span className="hidden shrink-0 items-center gap-1 text-caption text-fg-2 xl:inline-flex">
              <Kbd>Enter</Kbd> save · <Kbd>Esc</Kbd> in a field reverts it
            </span>
            <Btn variant="text" onClick={() => draft.reset()}>
              Discard
            </Btn>
            <Btn variant="primary" type="submit">
              Save changes
            </Btn>
          </div>
        ) : justSaved != null ? (
          <div className="flex items-center gap-3 rounded-md border border-hairline bg-surface px-4 py-2.5">
            <Check size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-success" />
            <p className="min-w-0 flex-1 text-label text-fg">
              Saved at {F.clock(justSaved)}. <span className="text-fg-2">{savedNote.text}</span>
            </p>
            <Link to={`${savedNote.to}${search}`} className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-label text-fg hover:bg-tonal">
              {savedNote.cta}
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden />
            </Link>
          </div>
        ) : null}
      </div>
    </form>
  );
}

