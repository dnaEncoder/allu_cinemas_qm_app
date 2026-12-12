/* ==========================================================================
   Public helper for other screens: start (or resume) a group order.

     import { useStartGroupOrder } from "@/features/account/useStartGroupOrder";
     const startGroupOrder = useStartGroupOrder();
     <Button variant="tonal" leadingIcon={Users} onClick={startGroupOrder}>Start group order</Button>

   If a group is already open it navigates back to it instead of restarting,
   so the scripted friends and the host's items are never lost by accident.
   ========================================================================== */
import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAppStore } from "@/store";

/** Returns the route of the open group, starting a new one if needed. Safe outside React. */
export function ensureGroupOrder(): string {
  const st = useAppStore.getState();
  const id = st.group && st.group.status === "open" ? st.group.id : st.startGroup();
  return `/group/${id}`;
}

/** `() => void` that opens the group order screen (resuming an open group). */
export function useStartGroupOrder(): () => void {
  const navigate = useNavigate();
  return useCallback(() => navigate(ensureGroupOrder()), [navigate]);
}
