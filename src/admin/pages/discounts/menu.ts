/* The ⋯ menu for a code (list rows): Open, Edit, Duplicate, Pause / Resume, End. */
import { Copy, Eye, Pause, Pencil, Play, Square } from "lucide-react";
import type { DiscountDef } from "../../data/types";
import type { MenuItem } from "../../ui";

export interface CodeActions {
  onEdit: () => void;
  onDuplicate: () => void;
  onPause: () => void;
  onResume: () => void;
  onEnd: () => void;
  onOpen?: () => void;
}

export function codeMenuItems(d: DiscountDef, a: CodeActions): MenuItem[] {
  const ended = d.status === "ended";
  const items: MenuItem[] = [];
  if (a.onOpen) items.push({ key: "open", label: "Open performance", icon: Eye, onSelect: a.onOpen });
  items.push({ key: "edit", label: "Edit", icon: Pencil, onSelect: a.onEdit, disabled: ended, reason: ended ? "Ended codes are read-only" : undefined });
  items.push({ key: "dup", label: "Duplicate", icon: Copy, onSelect: a.onDuplicate, detail: ended ? "Run it again under a new code" : undefined });
  if (!ended) {
    items.push({ kind: "separator", key: "sep" });
    if (d.status === "paused") items.push({ key: "resume", label: "Resume", icon: Play, onSelect: a.onResume });
    else if (d.status === "active") items.push({ key: "pause", label: "Pause", icon: Pause, onSelect: a.onPause });
    items.push({ key: "end", label: "End code…", icon: Square, onSelect: a.onEnd, danger: true });
  }
  return items;
}

