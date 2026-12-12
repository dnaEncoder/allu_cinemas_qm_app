import { cn } from "@/lib/cn";

/** Focus the first invalid control inside a container (after a failed submit). */
export function focusFirstInvalid(root: HTMLElement | null) {
  requestAnimationFrame(() => {
    const el = root?.querySelector<HTMLElement>('[aria-invalid="true"]');
    el?.focus();
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  });
}

export const inputCls = (error?: string | null, disabled?: boolean) =>
  cn(
    "w-full rounded-xs border bg-surface px-2.5 text-label font-medium text-fg outline-none placeholder:text-fg-3 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus",
    error ? "border-danger" : "border-hairline",
    disabled && "opacity-50",
  );
