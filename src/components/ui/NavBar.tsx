import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { Link, useNavigate, type NavigateFunction } from "react-router-dom";
import { ChevronLeft, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useScrollContainer } from "./scroll-context";
import { Logo } from "./Logo";

export interface NavBarProps {
  title: string;
  /** large: root tabs, big Fraunces title that collapses into the bar on scroll · inline: pushed screens */
  variant?: "large" | "inline";
  /** Explicit parent route for the back chevron. Every pushed screen declares its parent. */
  back?: string;
  /** Close (✕) target route, for task flows (ticket → /home). */
  close?: string;
  /** Optional handler for the back/close control (e.g. return to the previous screen). The route stays as the link's href. */
  onBack?: () => void;
  /** Logo in the leading slot (Home only). */
  logo?: boolean;
  /** Long-press handler for the logo (opens the demo panel on Home). */
  onLogoLongPress?: () => void;
  /** Right-side actions (IconButtons, Avatar). */
  trailing?: ReactNode;
  /** Content under the large title (e.g. seat pill, greeting line). */
  subtitle?: ReactNode;
  /** Visually hide the title in the bar (still the page h1). */
  hideTitle?: boolean;
  /** Inline variant only: keep the bar title hidden until the screen scrolls past this offset (px).
   *  Use when the screen shows its own big title in a hero (Movie), so the title isn't duplicated. */
  revealTitleAt?: number;
  className?: string;
}

/**
 * Back on a pushed screen is a real "back": pop in-app history when there is some
 * (so the previous screen keeps its place), else go to the declared parent route
 * (deep link / reload). Close (task flows) always goes to its explicit target.
 */
function goBack(e: MouseEvent, navigate: NavigateFunction, onBack?: () => void) {
  if (onBack) {
    e.preventDefault();
    onBack();
    return;
  }
  const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
  if (idx > 0) {
    e.preventDefault();
    navigate(-1);
  }
}

/**
 * Top navigation. Sticky, glass once scrolled. Large title on root tabs collapses
 * to an inline 17px title. Pushed screens: inline title with back or close.
 * Renders the page <h1>.
 */
export function NavBar({
  title,
  variant = "inline",
  back,
  close,
  onBack,
  logo,
  onLogoLongPress,
  trailing,
  subtitle,
  hideTitle,
  revealTitleAt,
  className,
}: NavBarProps) {
  const scroller = useScrollContainer();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [revealed, setRevealed] = useState(revealTitleAt == null);

  useEffect(() => {
    const el = scroller?.current;
    if (!el) return;
    const onScroll = () => {
      setScrolled(el.scrollTop > 2);
      setCollapsed(el.scrollTop > 44);
      if (revealTitleAt != null) setRevealed(el.scrollTop > revealTitleAt);
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [scroller, revealTitleAt]);

  const large = variant === "large";
  const showInlineTitle = !hideTitle && (large ? collapsed : revealed);

  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-30 safe-top transition-[background-color,border-color] duration-(--dur-quick)",
          scrolled ? "glass border-b border-hairline" : "border-b border-transparent bg-transparent",
          className,
        )}
      >
        <div className="relative flex h-13 items-center gap-1 px-2">
          <div className="flex min-w-11 items-center">
            {back && (
              <Link to={back} onClick={(e) => goBack(e, navigate, onBack)} aria-label="Back" className="flex size-11 items-center justify-center rounded-full text-fg active:bg-tonal">
                <ChevronLeft size={26} strokeWidth={1.75} aria-hidden />
              </Link>
            )}
            {close && (
              <Link to={close} onClick={onBack ? (e) => { e.preventDefault(); onBack(); } : undefined} aria-label="Close" className="flex size-11 items-center justify-center rounded-full text-fg active:bg-tonal">
                <X size={24} strokeWidth={1.75} aria-hidden />
              </Link>
            )}
            {logo && <Logo className="ml-3" onLongPress={onLogoLongPress} />}
          </div>
          <div
            aria-hidden={large}
            className={cn(
              "pointer-events-none absolute inset-x-16 truncate text-center text-headline text-fg transition-opacity duration-(--dur-quick)",
              showInlineTitle ? "opacity-100" : "opacity-0",
            )}
          >
            {!large ? <h1 className="truncate">{title}</h1> : title}
          </div>
          <div className="ml-auto flex items-center gap-1">{trailing}</div>
        </div>
      </header>
      {large && (
        <div className="px-5 pb-2 pt-1">
          <h1 className={cn("text-title-1 text-fg", hideTitle && "sr-only")}>{title}</h1>
          {subtitle && <div className="mt-1">{subtitle}</div>}
        </div>
      )}
      {!large && subtitle && <div className="px-5 pb-2">{subtitle}</div>}
    </>
  );
}
