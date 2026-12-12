import { ChevronRight, Users } from "lucide-react";
import { useGroupView } from "@/store/hooks";
import { useStartGroupOrder } from "@/features/account/useStartGroupOrder";

/** "Order with friends" entry: starts a group order, or resumes the open one. */
export function GroupOrderRow() {
  const start = useStartGroupOrder();
  const view = useGroupView();
  const open = view?.status === "open";
  const friends = open ? view.participants.filter((p) => !p.isHost).length : 0;

  const title = open ? "Back to your group order" : "Order with friends";
  const detail = open
    ? friends > 0
      ? `${friends} ${friends === 1 ? "friend has" : "friends have"} joined · ${view.itemCount} ${view.itemCount === 1 ? "item" : "items"} so far`
      : "Waiting for friends to join"
    : "Everyone adds from their seat · one bill";

  return (
    <button
      type="button"
      onClick={start}
      className="flex min-h-16 w-full items-center gap-3 rounded-md border border-hairline bg-surface px-4 py-3 text-left transition-colors duration-(--dur-instant) active:bg-tonal"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-mark">
        <Users size={20} strokeWidth={1.75} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-card-title text-fg">{title}</span>
        <span className="block text-caption text-fg-2">{detail}</span>
      </span>
      <ChevronRight size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-fg-2" />
    </button>
  );
}
