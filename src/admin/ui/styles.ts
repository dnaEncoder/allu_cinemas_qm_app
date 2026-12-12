/* Shared class helpers (kept out of component files for fast refresh). */
import { cn } from "@/lib/cn";

export type Span = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

/** Static col-span map so Tailwind sees every span. */
export const SPAN: Record<Span, string> = {
  1: "col-span-1",
  2: "col-span-2",
  3: "col-span-3",
  4: "col-span-4",
  5: "col-span-5",
  6: "col-span-6",
  7: "col-span-7",
  8: "col-span-8",
  9: "col-span-9",
  10: "col-span-10",
  11: "col-span-11",
  12: "col-span-12",
};

/** Shared dropdown-trigger look: 36px (var(--adm-control-h)), hairline, surface. */
export function selectTriggerClasses(active?: boolean, className?: string): string {
  return cn(
    "inline-flex h-(--adm-control-h) max-w-full min-w-0 items-center gap-1.5 rounded-xs border px-3 text-label whitespace-nowrap transition-colors duration-(--dur-instant)",
    active ? "border-fg-3 bg-tonal text-fg" : "border-hairline bg-surface text-fg hover:bg-tonal",
    className,
  );
}
