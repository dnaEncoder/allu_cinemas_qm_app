import { Link } from "react-router-dom";
import { UserRound } from "lucide-react";
import { cn } from "@/lib/cn";

export interface AvatarProps {
  name?: string | null;
  size?: "sm" | "md" | "lg";
  /** Make it a link (e.g. "/you"). */
  to?: string;
  /** Accessible label when interactive. */
  label?: string;
  className?: string;
}

const SIZES = { sm: "size-8 text-caption", md: "size-11 text-label", lg: "size-18 text-title-3" };

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/** Initials in a tonal disc with a gold foil ring. Guest → person icon. */
export function Avatar({ name, size = "md", to, label, className }: AvatarProps) {
  const body = (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-tonal font-semibold text-fg ring-1 ring-mark/40",
        SIZES[size],
        className,
      )}
      aria-hidden={to ? true : undefined}
      role={to ? undefined : "img"}
      aria-label={to ? undefined : (name ?? "Guest")}
    >
      {name ? initials(name) : <UserRound size={size === "lg" ? 28 : 18} strokeWidth={1.75} />}
    </span>
  );
  if (!to) return body;
  return (
    <Link
      to={to}
      aria-label={label ?? `Open profile${name ? ` for ${name}` : ""}`}
      className="inline-flex size-11 items-center justify-center rounded-full"
    >
      {body}
    </Link>
  );
}
