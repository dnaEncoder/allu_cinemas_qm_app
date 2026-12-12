import { createContext, useContext } from "react";

/** The phone-frame element. Sheets, toasts and overlays portal into it so they stay inside the frame on desktop. */
export const FrameContext = createContext<HTMLElement | null>(null);

export function useFrameElement(): HTMLElement | null {
  return useContext(FrameContext);
}
