import { clsx, type ClassValue } from "clsx";

/** Join class names conditionally. `cn("a", cond && "b", { c: flag })`. */
export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}
