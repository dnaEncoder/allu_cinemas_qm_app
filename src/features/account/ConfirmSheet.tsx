/* Small local confirmation sheet (sign out, reset). */
import type { ReactNode } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";

export interface ConfirmSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  destructive?: boolean;
  children?: ReactNode;
}

export function ConfirmSheet({ open, onOpenChange, title, description, confirmLabel, onConfirm, destructive, children }: ConfirmSheetProps) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <div className="flex flex-col gap-2">
          <Button
            fullWidth
            variant={destructive ? "destructive" : "primary"}
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmLabel}
          </Button>
          <Button fullWidth variant="tonal" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </div>
      }
    >
      {children}
    </Sheet>
  );
}
