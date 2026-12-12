/* Explore canvas chrome: editable title, subtitle (range, filters, n), honesty badges, the insight
   strip and the always-visible data card. The four mode views compose these. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Cctv, Check, Link2, Lightbulb, MousePointerSquareDashed, Pencil, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Badge, IconBtn, SourceBadges } from "../../ui";
import type { SourceId } from "../../data/types";
import { showToast } from "../../state/toast";

export interface HeadProps {
  title: string;
  autoTitle: string;
  onTitle: (t: string | null) => void;
  /** "14 Nov – 11 Dec · All screens, all films, all channels". */
  subtitle: string;
  sources: SourceId[];
  preview: boolean;
  estimate: boolean;
}

export function CanvasHeader({ head, n, extra }: { head: HeadProps; n?: string; extra?: ReactNode }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(head.title);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);
  const custom = head.title !== head.autoTitle;
  const commit = () => {
    const t = draft.trim();
    head.onTitle(!t || t === head.autoTitle ? null : t);
    setEditing(false);
  };
  return (
    <header className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        {editing ? (
          <form
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              commit();
            }}
          >
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setEditing(false);
                }
              }}
              aria-label="Chart title"
              maxLength={120}
              className="h-9 min-w-0 flex-1 rounded-xs border border-fg-3 bg-surface px-2 text-title-3 text-fg outline-none focus-visible:border-primary"
            />
            <IconBtn icon={Check} label="Save title" type="submit" variant="tonal" size="sm" />
            <IconBtn icon={X} label="Cancel" size="sm" onClick={() => setEditing(false)} />
          </form>
        ) : (
          <div className="group flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1">
            <h2 className="min-w-0 text-title-3 text-fg">{head.title}</h2>
            <IconBtn
              icon={Pencil}
              label="Edit title"
              size="sm"
              onClick={() => {
                setDraft(head.title);
                setEditing(true);
              }}
              className="opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
            />
            {custom && <IconBtn icon={RotateCcw} label="Use the automatic title" size="sm" onClick={() => head.onTitle(null)} />}
            {head.estimate && (
              <Badge tone="outline" dashed title="Estimated from related measurements" className="ml-1">
                Estimate
              </Badge>
            )}
          </div>
        )}
        <p className="mt-0.5 text-label text-fg-2">
          {head.subtitle}
          {n && (
            <>
              <span aria-hidden> · </span>
              <span className="tnum font-semibold text-fg">{n}</span>
            </>
          )}
        </p>
        {head.preview && (
          <p className="mt-2 inline-flex items-center gap-2 rounded-xs border border-dashed border-mark/60 bg-accent-soft px-2.5 py-1 text-caption text-fg">
            <Cctv size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
            <span>
              <span className="font-semibold">CV preview:</span> camera figures here are simulated. Shapes are representative; the values are not measurements.
            </span>
          </p>
        )}
        {extra}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <SourceBadges sources={head.sources} dataOnly />
        <IconBtn
          icon={Link2}
          label="Copy link to this view"
          size="sm"
          onClick={() => {
            void navigator.clipboard?.writeText(window.location.href).catch(() => undefined);
            showToast({ tone: "success", title: "Link copied", detail: "Anyone with the link sees this exact view." });
          }}
        />
      </div>
    </header>
  );
}

export function CanvasCard({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("min-w-0 rounded-md border border-hairline bg-surface p-(--adm-card-pad) shadow-raised", className)}>{children}</section>;
}

/** The finding in words. `selection` adds the brush comparison with a clear action. */
export function InsightStrip({ lead, detail, selection, onClearSelection, hint }: { lead: ReactNode; detail?: ReactNode; selection?: ReactNode; onClearSelection?: () => void; hint?: ReactNode }) {
  return (
    <div className="mt-4 space-y-2">
      <div className="flex items-start gap-2.5 rounded-sm bg-tonal px-3.5 py-3">
        <Lightbulb size={20} strokeWidth={1.75} aria-hidden className="mt-px shrink-0 text-fg-2" />
        <p className="min-w-0 flex-1 text-body text-fg" aria-live="polite">
          <span className="font-semibold">{lead}</span>
          {detail && <> {detail}</>}
        </p>
      </div>
      {selection ? (
        <div className="flex items-start gap-2.5 rounded-sm border border-dashed border-mark/70 px-3.5 py-3">
          <MousePointerSquareDashed size={20} strokeWidth={1.75} aria-hidden className="mt-px shrink-0 text-fg-2" />
          <p className="min-w-0 flex-1 text-body text-fg" aria-live="polite">
            {selection}
          </p>
          {onClearSelection && (
            <button type="button" onClick={onClearSelection} className="shrink-0 rounded-full px-2.5 py-1 text-caption font-semibold text-fg hover:bg-tonal">
              Clear <span className="font-normal text-fg-2">Esc</span>
            </button>
          )}
        </div>
      ) : (
        hint && <p className="px-1 text-caption text-fg-2">{hint}</p>
      )}
    </div>
  );
}

export function DataCard({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <CanvasCard>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-headline text-fg">{title}</h3>
        {note && <p className="text-caption text-fg-2">{note}</p>}
      </div>
      {children}
    </CanvasCard>
  );
}

/** Message in place of a chart (zero variance, too few points, nothing chosen). */
export function CanvasMessage({ title, body, icon: Icon, height = 360 }: { title: string; body?: ReactNode; icon?: typeof Lightbulb; height?: number }) {
  return (
    <div className="mt-4 flex flex-col items-center justify-center rounded-xs bg-surface-muted px-6 text-center" style={{ minHeight: height }}>
      {Icon && <Icon size={24} strokeWidth={1.75} aria-hidden className="text-fg-3" />}
      <p className="mt-2 text-label text-fg">{title}</p>
      {body && <p className="mt-0.5 max-w-md text-caption text-fg-2">{body}</p>}
    </div>
  );
}
