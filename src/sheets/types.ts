import type { SheetSpec, SheetType } from "@/store/types";

/** Props every registered sheet receives from <SheetHost>. Render a <Sheet open={open} onOpenChange={onOpenChange}>. */
export interface SheetComponentProps<T extends SheetType = SheetType> {
  /** The spec passed to openSheet (kept after close so the exit animation has content). */
  spec: Extract<SheetSpec, { type: T }>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Close this sheet. */
  close: () => void;
}
