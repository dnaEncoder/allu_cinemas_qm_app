import type { GroupItem, GroupParticipant } from "@/types";

/** Scripted friends who "join" a group order after it is created. */
export const GROUP_SCRIPT_PARTICIPANTS: GroupParticipant[] = [
  { id: "p-priya", name: "Priya", seat: "G13", isHost: false, joinAfterMs: 4_000 },
  { id: "p-rahul", name: "Rahul", seat: "G14", isHost: false, joinAfterMs: 9_000 },
];

/** Items the scripted friends "add" over time (unitPrice filled in at creation). */
export const GROUP_SCRIPT_ITEMS: Omit<GroupItem, "id" | "unitPrice">[] = [
  { participantId: "p-priya", productId: "caramel-popcorn", selections: { size: ["regular"] }, quantity: 1, addAfterMs: 7_000 },
  { participantId: "p-rahul", productId: "nachos-combo", selections: { drink: ["coke"], dip: [] }, quantity: 1, addAfterMs: 12_000 },
  { participantId: "p-priya", productId: "coke", selections: { size: ["regular"], variant: ["coke-zero"] }, quantity: 1, addAfterMs: 16_000 },
  { participantId: "p-rahul", productId: "kulfi-stick", selections: {}, quantity: 2, addAfterMs: 22_000 },
];
