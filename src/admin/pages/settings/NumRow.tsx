/* One editable number in a settings card: label + why it matters on the left, the field, then a live
   preview of where the value lands (current figure against the draft). */
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { NumberField } from "../../ui";
import { DirtyDot } from "./kit";
import { numError, type Num, type NumRule } from "./draft";

export interface NumRowProps {
  label: string;
  detail?: ReactNode;
  value: Num;
  saved: number;
  onChange: (v: Num) => void;
  rule: NumRule;
  attempted: boolean;
  prefix?: string;
  suffix?: string;
  decimals: number;
  step?: number;
  /** Shown under the field while it's edited. */
  savedText: string;
  preview?: ReactNode;
  disabled?: boolean;
  className?: string;
}

export function NumRow({ label, detail, value, saved, onChange, rule, attempted, prefix, suffix, decimals, step, savedText, preview, disabled, className }: NumRowProps) {
  const dirty = value !== saved;
  return (
    <div className={cn("grid grid-cols-[minmax(0,1fr)_10rem_minmax(0,16rem)] items-start gap-x-6 border-b border-hairline px-(--adm-card-pad) py-3.5 last:border-b-0", className)}>
      <div className="min-w-0 pt-1.5">
        <p className="flex items-center gap-1.5 text-label font-medium text-fg">
          {label}
          <DirtyDot on={dirty} />
        </p>
        {detail && <div className="mt-0.5 text-caption text-fg-2">{detail}</div>}
      </div>
      <NumberField
        label={label}
        hideLabel
        value={value}
        onChange={onChange}
        prefix={prefix}
        suffix={suffix}
        decimals={decimals}
        step={step ?? (decimals ? 10 ** -decimals : 1)}
        min={rule.min}
        max={rule.max}
        error={numError(value, rule, attempted)}
        hint={dirty ? `Saved: ${savedText}` : undefined}
        onEscape={() => onChange(saved)}
        disabled={disabled}
      />
      <div className="min-w-0 pt-1">{preview}</div>
    </div>
  );
}
