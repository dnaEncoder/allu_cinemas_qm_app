import { Suspense, useState, type ComponentType } from "react";
import type { SheetSpec, SheetType } from "@/store/types";
import { useAppStore } from "@/store";
import { SHEETS } from "@/sheets/registry";
import type { SheetComponentProps } from "@/sheets/types";

/**
 * Renders registered sheets. The `ui.sheet` spec decides which one is open.
 * Each sheet stays mounted after its first open (with its last spec) so vaul
 * can animate it closed.
 */
export function SheetHost() {
  const spec = useAppStore((s) => s.sheet);
  const closeSheet = useAppStore((s) => s.closeSheet);
  const [last, setLast] = useState<Partial<Record<SheetType, SheetSpec>>>({});

  if (spec && last[spec.type] !== spec) {
    setLast((prev) => ({ ...prev, [spec.type]: spec }));
  }

  return (
    <>
      {(Object.keys(last) as SheetType[]).map((type) => {
        const Comp = SHEETS[type] as unknown as ComponentType<SheetComponentProps>;
        const s = last[type];
        if (!s) return null;
        return (
          // Per-sheet boundary: a sheet whose chunk is still loading doesn't blank the others.
          <Suspense key={type} fallback={null}>
            <Comp
              spec={s}
              open={spec?.type === type}
              onOpenChange={(o) => {
                if (!o && useAppStore.getState().sheet?.type === type) closeSheet();
              }}
              close={closeSheet}
            />
          </Suspense>
        );
      })}
    </>
  );
}
