/* Portal into <body>, re-applying the admin root's density variables (popovers, drawers,
   toasts and tooltips live outside .adm-root in the DOM). */
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDisplay } from "../state/theme";

export function Portal({ children }: { children: ReactNode }) {
  const density = useDisplay((s) => s.density);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="adm-root contents text-fg" data-density={density}>
      {children}
    </div>,
    document.body,
  );
}
