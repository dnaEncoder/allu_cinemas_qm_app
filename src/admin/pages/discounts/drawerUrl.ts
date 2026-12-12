/* The discount drawer's URL state (dc.new=1 · dc.edit=CODE · dc.dup=CODE), so a drawer can be linked. */
import { useLocation, useNavigate } from "react-router-dom";
import { withParams } from "../menu/common";

export const DRAWER_KEYS = ["dc.new", "dc.edit", "dc.dup"] as const;

/** Open / close the drawer through the URL. */
export function useDiscountDrawer() {
  const { search, pathname } = useLocation();
  const navigate = useNavigate();
  const go = (patch: Record<string, string | null>, replace = false) => navigate(`${pathname}${withParams(search, { "dc.new": null, "dc.edit": null, "dc.dup": null, ...patch })}`, { replace });
  return {
    openNew: () => go({ "dc.new": "1" }),
    openEdit: (code: string) => go({ "dc.edit": code }),
    openDuplicate: (code: string) => go({ "dc.dup": code }),
    close: () => go({}, true),
  };
}

