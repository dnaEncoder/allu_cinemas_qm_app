import { createContext, useContext, type RefObject } from "react";

/** The current <Screen>'s scroll container. NavBar listens to it to collapse its large title. */
export const ScrollContainerContext = createContext<RefObject<HTMLDivElement | null> | null>(null);

export function useScrollContainer(): RefObject<HTMLDivElement | null> | null {
  return useContext(ScrollContainerContext);
}
