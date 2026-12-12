import type { GroupItem, GroupOrder } from "@/types";
import type { GroupSlice, SliceCreator } from "../types";
import { getProduct } from "@/data/products";
import { GROUP_SCRIPT_ITEMS, GROUP_SCRIPT_PARTICIPANTS } from "@/data/group";
import { seatLabel } from "@/data/session";
import { defaultSelections, unitPriceFor } from "@/lib/options";
import { uid } from "@/lib/ids";
import { getGroupView } from "../selectors";
import { appNow } from "../clock";

export const HOST_PARTICIPANT_ID = "p-host";

export const groupInitial = () => ({ group: null as GroupOrder | null });

export const createGroupSlice: SliceCreator<GroupSlice> = (set, get) => ({
  ...groupInitial(),

  startGroup: () => {
    const state = get();
    const now = appNow(state);
    const id = `grp-${Math.random().toString(36).slice(2, 7)}`;
    const items: GroupItem[] = GROUP_SCRIPT_ITEMS.flatMap((it, i) => {
      const p = getProduct(it.productId);
      return p ? [{ ...it, id: `gi-script-${i}`, unitPrice: unitPriceFor(p, it.selections) }] : [];
    });
    const group: GroupOrder = {
      id,
      createdAt: now,
      status: "open",
      participants: [
        {
          id: HOST_PARTICIPANT_ID,
          name: state.user.name ?? "You",
          seat: state.session ? seatLabel(state.session) : "—",
          isHost: true,
          joinAfterMs: 0,
        },
        ...GROUP_SCRIPT_PARTICIPANTS,
      ],
      items,
      removedItemIds: [],
    };
    set({ group });
    return id;
  },

  addGroupItem: (productId, selections, quantity = 1) => {
    const g = get().group;
    const p = getProduct(productId);
    if (!g || !p || g.status !== "open") return;
    const sel = selections ?? defaultSelections(p);
    const item: GroupItem = {
      id: uid("gi"),
      participantId: HOST_PARTICIPANT_ID,
      productId,
      selections: sel,
      quantity,
      unitPrice: unitPriceFor(p, sel),
      addedAt: appNow(get()),
    };
    set({ group: { ...g, items: [...g.items, item] } });
  },

  removeGroupItem: (itemId) => {
    const g = get().group;
    if (!g) return;
    const scripted = g.items.find((i) => i.id === itemId)?.addAfterMs != null;
    set({
      group: scripted
        ? { ...g, removedItemIds: [...g.removedItemIds, itemId] }
        : { ...g, items: g.items.filter((i) => i.id !== itemId) },
    });
  },

  mergeGroupIntoCart: () => {
    const state = get();
    const view = getGroupView(state, appNow(state));
    if (!view || !state.group) return 0;
    let merged = 0;
    for (const item of view.items) {
      if (state.addToCart(item.productId, item.selections, item.quantity)) merged += item.quantity;
    }
    set({ group: { ...state.group, status: "merged" } });
    return merged;
  },

  endGroup: () => set({ group: null }),

  setGroupSplit: (mode) => {
    const g = get().group;
    if (!g || g.status !== "open") return;
    set({ group: { ...g, split: mode, splitRequestedAt: mode === "even" ? g.splitRequestedAt : undefined } });
  },

  sendSplitRequests: () => {
    const g = get().group;
    if (!g || g.status !== "open") return;
    set({ group: { ...g, split: "even", splitRequestedAt: appNow(get()) } });
  },
});
