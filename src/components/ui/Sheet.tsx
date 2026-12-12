import { useEffect, useId, useRef, type ReactNode } from "react";
import { Drawer } from "vaul";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useFrameElement } from "@/components/shell/frame-context";

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Title (title-2, Fraunces). Always present for a11y; hide visually with hideTitle. */
  title: string;
  hideTitle?: boolean;
  /** Short description under the title (also the accessible description). */
  description?: string;
  children: ReactNode;
  /** Sticky footer slot (CTA row). Sits above the safe area. */
  footer?: ReactNode;
  /** Optional element above the title (e.g. product image). Scrolls with content. */
  hero?: ReactNode;
  /** vaul snap points, e.g. [0.6, 1]. Use with size="full". */
  snapPoints?: (number | string)[];
  /** auto: hugs content up to 92% · full: always 92% tall */
  size?: "auto" | "full";
  /** Show a close (✕) button in the header. Default true. */
  showClose?: boolean;
  dismissible?: boolean;
  className?: string;
}

function keepOpenForToasts(e: { target: EventTarget | null; preventDefault: () => void }) {
  if (e.target instanceof Element && e.target.closest("[data-toast-host]")) e.preventDefault();
}

/**
 * Bottom sheet (vaul). Grabber, title, scrollable body, sticky footer.
 * Portals into the phone frame and inherits the active theme.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  hideTitle,
  description,
  children,
  footer,
  hero,
  snapPoints,
  size = "auto",
  showClose = true,
  dismissible = true,
  className,
}: SheetProps) {
  const frame = useFrameElement();
  const footerRef = useRef<HTMLDivElement>(null);
  const ownerId = useId();
  const hasFooter = !!footer;

  // While open, lift toasts above this sheet's sticky footer (or the safe area) via --toast-bottom.
  useEffect(() => {
    if (!frame || !open) return;
    let ro: ResizeObserver | undefined;
    const publish = () => {
      const h = hasFooter ? (footerRef.current?.offsetHeight ?? 0) : 0;
      frame.setAttribute("data-toast-owner", ownerId);
      frame.style.setProperty("--toast-bottom", h > 0 ? `${h + 12}px` : "calc(max(env(safe-area-inset-bottom), 16px) + 12px)");
    };
    // The footer mounts with the portal content; measure after it lands.
    const raf = requestAnimationFrame(() => {
      publish();
      if (footerRef.current) {
        ro = new ResizeObserver(publish);
        ro.observe(footerRef.current);
      }
    });
    publish();
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      if (frame.getAttribute("data-toast-owner") === ownerId) {
        frame.style.removeProperty("--toast-bottom");
        frame.removeAttribute("data-toast-owner");
      }
    };
  }, [frame, open, hasFooter, ownerId]);

  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      snapPoints={snapPoints}
      container={frame}
      dismissible={dismissible}
      repositionInputs={false}
    >
      <Drawer.Portal container={frame}>
        <Drawer.Overlay className="absolute inset-0 z-40 bg-scrim" />
        <Drawer.Content
          // Toasts float above the sheet: tapping "Undo" on one must not dismiss the sheet.
          onPointerDownOutside={keepOpenForToasts}
          onInteractOutside={keepOpenForToasts}
          className={cn(
            "absolute inset-x-0 bottom-0 z-50 flex flex-col rounded-t-xl border-t border-hairline bg-surface-raised text-fg shadow-float outline-none",
            size === "full" ? "h-[92%]" : "max-h-[92%]",
            className,
          )}
        >
          <div aria-hidden className="flex shrink-0 justify-center pb-1 pt-2.5">
            <span className="h-1.25 w-10 rounded-full bg-fg-3/40" />
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain no-scrollbar">
            {hero}
            <header className={cn("flex items-start gap-3 px-5 pb-2 pt-2", hideTitle && !showClose && "sr-only")}>
              <div className={cn("min-w-0 flex-1", hideTitle && "sr-only")}>
                <Drawer.Title className="text-title-2 text-fg">{title}</Drawer.Title>
                {description ? (
                  <Drawer.Description className="mt-1 text-body text-fg-2">{description}</Drawer.Description>
                ) : (
                  <Drawer.Description className="sr-only">{title}</Drawer.Description>
                )}
              </div>
              {showClose && (
                <Drawer.Close
                  aria-label="Close"
                  className="-mr-2 -mt-1 ml-auto flex size-11 shrink-0 items-center justify-center rounded-full text-fg-2 active:bg-tonal"
                >
                  <X size={22} strokeWidth={1.75} aria-hidden />
                </Drawer.Close>
              )}
            </header>
            <div className="px-5 pb-6">{children}</div>
          </div>
          {footer && (
            <div ref={footerRef} className="shrink-0 border-t border-hairline bg-surface-raised px-5 pt-3 pb-[max(env(safe-area-inset-bottom),16px)]">
              {footer}
            </div>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
