/* Search input: icon, clear button, Esc clears, optional shortcut hint. */
import { forwardRef } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Kbd } from "./Kbd";

export interface SearchFieldProps {
  value: string;
  onChange: (v: string) => void;
  /** Accessible label (also the placeholder unless one is given). */
  label: string;
  placeholder?: string;
  shortcut?: string;
  autoFocus?: boolean;
  size?: "sm" | "md";
  className?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}

export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  { value, onChange, label, placeholder, shortcut, autoFocus, size = "md", className, onKeyDown },
  ref,
) {
  return (
    <label
      className={cn(
        "relative flex min-w-0 items-center gap-2 rounded-xs border border-hairline bg-surface px-2.5 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus",
        size === "md" ? "h-9" : "h-8",
        className,
      )}
    >
      <Search size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-fg-2" />
      <span className="sr-only">{label}</span>
      <input
        ref={ref}
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.stopPropagation();
            onChange("");
          }
          onKeyDown?.(e);
        }}
        placeholder={placeholder ?? label}
        className="min-w-0 flex-1 bg-transparent text-label font-medium text-fg outline-none placeholder:text-fg-3 [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button type="button" onClick={() => onChange("")} aria-label="Clear search" className="-mr-1 inline-flex size-6 items-center justify-center rounded-full text-fg-2 hover:bg-tonal">
          <X size={16} strokeWidth={1.75} />
        </button>
      ) : (
        shortcut && <Kbd>{shortcut}</Kbd>
      )}
    </label>
  );
});
