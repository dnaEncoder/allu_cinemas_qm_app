/* Source health dots (sidebar foot): APP, CTR, BO live; CV hollow = simulated preview. */
import { cn } from "@/lib/cn";
import { useAdminData } from "../metrics/hooks";
import * as F from "../metrics/format";
import { SOURCE_META, Tooltip } from "../ui";
import type { SourceId } from "../data/types";

const SOURCES: { id: SourceId; preview?: boolean; lagMs: number }[] = [
  { id: "APP", lagMs: 15_000 },
  { id: "CTR", lagMs: 15_000 },
  { id: "BO", lagMs: 5 * 60_000 },
  { id: "CV", preview: true, lagMs: 60_000 },
];

export function SourceDots({ collapsed }: { collapsed: boolean }) {
  const { now } = useAdminData();
  return (
    <ul className={cn("flex items-center", collapsed ? "flex-col gap-1.5" : "gap-2")} aria-label="Data sources">
      {SOURCES.map((s) => (
        <li key={s.id}>
          <Tooltip
            placement={collapsed ? "right" : "top"}
            content={
              <span className="block max-w-56">
                <span className="block font-semibold">{SOURCE_META[s.id].name}</span>
                <span className="block text-fg-2">
                  {s.preview ? "Simulated preview · " : "Live · "}last sync {F.clock(now - s.lagMs)}
                </span>
              </span>
            }
          >
            <span tabIndex={0} className="flex items-center gap-1 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus" aria-label={`${SOURCE_META[s.id].name}: ${s.preview ? "preview" : "live"}`}>
              <span aria-hidden className={cn("size-2 rounded-full", s.preview ? "border-[1.5px] border-fg-2 bg-transparent" : "bg-success")} />
              {!collapsed && <span className="text-caption font-semibold text-fg-2">{s.id}</span>}
            </span>
          </Tooltip>
        </li>
      ))}
    </ul>
  );
}
