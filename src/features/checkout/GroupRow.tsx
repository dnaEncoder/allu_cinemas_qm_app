import { ChevronRight, Users } from "lucide-react";
import { formatINR } from "@/lib/format";
import { useAppStore } from "@/store";
import { useGroupView } from "@/store/hooks";
import { useStartGroupOrder } from "@/features/account/useStartGroupOrder";

function names(list: string[]): string {
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/**
 * Group ordering in the cart: a quiet "Order with friends" entry, a "Resume" row while a
 * group is open, or a note when the cart came from a merged group order.
 */
export function GroupRow({ total }: { total: number }) {
  const startGroupOrder = useStartGroupOrder();
  const group = useAppStore((s) => s.group);
  // A merged group belongs to this cart only until the next order is placed.
  const lastPlacedAt = useAppStore((s) => s.orders.find((o) => !o.seeded)?.placedAt ?? 0);
  const view = useGroupView();

  if (group && view && group.status === "merged" && group.createdAt > lastPlacedAt) {
    const people = view.participants.length;
    const others = view.participants.filter((p) => !p.isHost).map((p) => p.name.split(" ")[0]);
    const even = group.split === "even" && people > 1;
    return (
      <div className="flex items-center gap-3 rounded-md border border-hairline bg-surface px-4 py-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-tonal text-fg">
          <Users size={20} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-body font-medium text-fg">Group order · {people} people</p>
          <p className="text-caption text-fg-2">
            {others.length ? `Includes items from ${names([...others, "you"])}` : "Everyone's items are in this cart"}
            {even && <span className="price"> · split evenly, {formatINR(Math.ceil(total / people))} each</span>}
          </p>
        </div>
      </div>
    );
  }

  const resuming = group?.status === "open";
  return (
    <button
      type="button"
      onClick={startGroupOrder}
      className="flex min-h-14 w-full items-center gap-3 rounded-md border border-hairline bg-surface px-4 py-3 text-left transition-colors duration-(--dur-instant) active:bg-tonal"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-tonal text-fg">
        <Users size={20} strokeWidth={1.75} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-medium text-fg">{resuming ? "Group order in progress" : "Order with friends"}</span>
        <span className="block text-caption text-fg-2">
          {resuming ? `${view?.participants.length ?? 1} people · tap to resume` : "Friends in your row add to one order"}
        </span>
      </span>
      <ChevronRight size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-fg-3" />
    </button>
  );
}
