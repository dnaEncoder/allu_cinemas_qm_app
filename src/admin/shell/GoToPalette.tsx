/* Go-to palette (⌘K / Ctrl K / "/"): pages, menu items, today's shows and promo codes. Keyboard-first:
   type to filter, ↑/↓ to move, Enter to open, Esc to close. Links keep the global filters. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarClock, CornerDownLeft, Percent, Search, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { movieShort, screenName } from "../data/entities";
import { useAdminData } from "../metrics/hooks";
import * as F from "../metrics/format";
import { useGlobalSearch } from "../state/filters";
import { useLayer } from "../ui/layers";
import { Kbd, Portal } from "../ui";
import { NAV_ITEMS } from "./nav";

interface Entry {
  id: string;
  group: "Pages" | "Items" | "Shows today" | "Promo codes";
  label: string;
  detail: string;
  icon: LucideIcon;
  to: string;
  keywords: string;
}

export function GoToPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return <PaletteDialog onClose={onClose} />;
}

function PaletteDialog({ onClose }: { onClose: () => void }) {
  const { ds, ctx } = useAdminData();
  const search = useGlobalSearch();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const panel = useRef<HTMLDivElement | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const layer = useLayer(true, panel);

  const entries = useMemo<Entry[]>(() => {
    const out: Entry[] = NAV_ITEMS.map((n) => ({ id: `p:${n.path}`, group: "Pages", label: n.label, detail: n.job, icon: n.icon, to: `${n.path}${search}`, keywords: n.label }));
    for (const c of ctx.catalog) {
      if (c.archived) continue;
      out.push({ id: `i:${c.product.id}`, group: "Items", label: c.product.name, detail: `${F.inr(c.price)} · ${c.available ? "available" : "unavailable"}${c.createdInAdmin ? " · new" : ""}`, icon: UtensilsCrossed, to: `/admin/menu${search}${search ? "&" : "?"}mn.item=${c.product.id}`, keywords: `${c.product.name} ${c.product.category}` });
    }
    for (let i = ds.index.showsByDayStart[ds.today]; i < ds.index.showsByDayStart[ds.today + 1]; i++) {
      const sh = ds.shows[i];
      out.push({ id: `s:${sh.id}`, group: "Shows today", label: `${movieShort(sh.movieId)} ${F.clock(sh.startAt)}`, detail: `${screenName(sh.screen)} · interval ${F.clock(ctx.intervalOf(i).start)}${sh.cancelled ? " · cancelled" : ""}`, icon: CalendarClock, to: `/admin/shows${search}${search ? "&" : "?"}sh.show=${sh.id}`, keywords: `${movieShort(sh.movieId)} ${screenName(sh.screen)} ${F.clock(sh.startAt)}` });
    }
    for (const d of ctx.discounts) out.push({ id: `d:${d.code}`, group: "Promo codes", label: d.code, detail: `${d.title} · ${d.status}`, icon: Percent, to: `/admin/discounts/${d.code}${search}`, keywords: `${d.code} ${d.title}` });
    return out;
  }, [ds, ctx, search]);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return entries.filter((e) => e.group === "Pages" || e.group === "Shows today").slice(0, 20);
    const words = t.split(/\s+/);
    return entries
      .map((e) => {
        const hay = e.keywords.toLowerCase();
        if (!words.every((w) => hay.includes(w))) return null;
        const score = (hay.startsWith(words[0]) ? 0 : 1) + (e.group === "Pages" ? 0 : 0.5);
        return { e, score };
      })
      .filter((x): x is { e: Entry; score: number } => x != null)
      .sort((a, b) => a.score - b.score)
      .slice(0, 24)
      .map((x) => x.e);
  }, [q, entries]);

  useEffect(() => {
    input.current?.focus();
    const prev = document.activeElement as HTMLElement | null;
    return () => prev?.focus?.();
  }, []);
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = (e: Entry | undefined) => {
    if (!e) return;
    onClose();
    navigate(e.to);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      if (layer.isTop()) {
        e.stopPropagation();
        onClose();
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(results.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(results[active]);
    }
  };

  return (
    <Portal>
      <div className="fixed inset-0 z-60 flex items-start justify-center bg-scrim pt-[12vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <motion.div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-label="Go to"
          initial={{ opacity: 0, y: -6, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.14, ease: "easeOut" }}
          onKeyDown={onKey}
          className="flex max-h-[min(36rem,72vh)] w-[40rem] flex-col overflow-hidden rounded-lg border border-hairline bg-surface-raised shadow-float"
        >
          <div className="flex h-14 shrink-0 items-center gap-3 border-b border-hairline px-4">
            <Search size={20} strokeWidth={1.75} className="text-fg-2" aria-hidden />
            <input
              ref={input}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              placeholder="Go to a page, item, show or promo code"
              className="h-full flex-1 bg-transparent text-body text-fg outline-none placeholder:text-fg-3"
              role="combobox"
              aria-expanded="true"
              aria-controls="goto-list"
              aria-activedescendant={results[active] ? `goto-${results[active].id}` : undefined}
            />
            <Kbd>Esc</Kbd>
          </div>
          <ul ref={listRef} id="goto-list" role="listbox" className="adm-scroll flex-1 overflow-y-auto p-2">
            {results.length === 0 && <li className="px-3 py-8 text-center text-label text-fg-2">Nothing matches “{q}”.</li>}
            {results.map((r, i) => {
              const head = i === 0 || results[i - 1].group !== r.group;
              const Icon = r.icon;
              return (
                <li key={r.id} role="presentation">
                  {head && <p className={cn("px-3 pb-1 text-overline text-fg-3", i > 0 && "mt-2")}>{r.group}</p>}
                  <div
                    id={`goto-${r.id}`}
                    role="option"
                    aria-selected={i === active}
                    data-idx={i}
                    onMouseMove={() => setActive(i)}
                    onClick={() => go(r)}
                    className={cn("flex h-11 cursor-pointer items-center gap-3 rounded-sm px-3", i === active && "bg-tonal")}
                  >
                    <Icon size={20} strokeWidth={1.75} className="shrink-0 text-fg-2" aria-hidden />
                    <span className="truncate text-label font-semibold text-fg">{r.label}</span>
                    <span className="min-w-0 flex-1 truncate text-caption text-fg-2">{r.detail}</span>
                    {i === active && <CornerDownLeft size={16} strokeWidth={1.75} className="shrink-0 text-fg-2" aria-hidden />}
                  </div>
                </li>
              );
            })}
          </ul>
        </motion.div>
      </div>
    </Portal>
  );
}
