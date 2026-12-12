import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/lib/cn";

export interface QrCodeProps {
  value: string;
  /** Rendered size in px (square). */
  size?: number;
  /** Dim + blur (expired). */
  inactive?: boolean;
  className?: string;
  label?: string;
}

/**
 * QR on an ivory tile. The modules use `currentColor`, which is set from the
 * --color-navy-950 CSS variable (text-navy-950), so no hex lives in TS.
 * Always dark-on-light in both themes so scanners can read it.
 */
export function QrCode({ value, size = 160, inactive, className, label = "Order QR code" }: QrCodeProps) {
  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-sm bg-ivory-50 p-2 text-navy-950 transition-[filter,opacity] duration-(--dur-standard)",
        inactive && "opacity-40 blur-[3px]",
        className,
      )}
    >
      <QRCodeSVG value={value} size={size} fgColor="currentColor" bgColor="transparent" level="M" marginSize={0} />
    </div>
  );
}
