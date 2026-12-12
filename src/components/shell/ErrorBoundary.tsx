import { Component, type ErrorInfo, type ReactNode } from "react";
import { RotateCcw, RefreshCw } from "lucide-react";
import { useAppStore } from "@/store";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";

interface Props {
  children: ReactNode;
  /** Changing this clears a caught error (the Shell passes the route path). */
  resetKey?: string;
  /** "page": fills the viewport (outermost boundary) · "frame": fills the phone frame. */
  variant?: "page" | "frame";
}

interface State {
  error: Error | null;
  key: string | undefined;
}

/** Wipe the prototype and start from Welcome. Works even if the store itself is what broke. */
function resetPrototype() {
  try {
    useAppStore.getState().resetEverything();
  } catch {
    /* fall through to a manual wipe */
  }
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith("cineflow:")) localStorage.removeItem(k);
  } catch {
    /* storage unavailable */
  }
  window.location.assign("/welcome");
}

/**
 * Branded crash screen. Offers "Try again" (reload) and "Reset prototype"
 * (wipe local data, back to Welcome). Also catches failed lazy chunk loads.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, key: this.props.resetKey };

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    // Navigating away from a crashed route gives the next route a clean slate.
    if (props.resetKey !== state.key) return { error: null, key: props.resetKey };
    return null;
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("CineFlow crashed:", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const chunk = /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(error.message);
    return (
      <div
        data-theme="auditorium"
        role="alert"
        className={
          this.props.variant === "page"
            ? "flex min-h-dvh flex-col items-center justify-center bg-bg px-8 text-center text-fg"
            : "absolute inset-0 z-[70] flex flex-col items-center justify-center bg-bg px-8 text-center text-fg"
        }
      >
        <Logo className="h-9" />
        <span aria-hidden className="mt-6 block h-px w-16 bg-hero-accent opacity-80" />
        <h1 className="mt-6 text-title-1 text-fg">{chunk ? "We lost the signal" : "Intermission, unplanned"}</h1>
        <p className="mt-3 max-w-72 text-body text-fg-2">
          {chunk
            ? "Part of the app didn't load. Check your connection and try again."
            : "Something went wrong on our side. Your order is safe with the kitchen. Try again, or reset the prototype to start fresh."}
        </p>
        <div className="mt-8 w-full max-w-72 space-y-2">
          <Button fullWidth leadingIcon={RefreshCw} onClick={() => window.location.reload()}>
            Try again
          </Button>
          <Button fullWidth variant="tonal" leadingIcon={RotateCcw} onClick={resetPrototype}>
            Reset prototype
          </Button>
        </div>
      </div>
    );
  }
}
