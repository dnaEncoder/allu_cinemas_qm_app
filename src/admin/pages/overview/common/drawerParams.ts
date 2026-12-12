/* Stream A shared: drawer targets live in the URL (plan §9.1 Shareability: "drawer targets where
   specified"), so a pasted link reopens the same interval or item. Show drawers key on the stable
   show id ("20261211-S1-1930"), not the dataset index. */
import { useCallback, useMemo } from "react";
import { usePageParam } from "../../../state/filters";
import { useAdminData } from "../../../metrics/hooks";

export function useShowParam(key: string): [number | null, (showIdx: number | null) => void] {
  const { ds } = useAdminData();
  const [v, setV] = usePageParam(key, "");
  const idx = useMemo(() => (v ? (ds.index.showIdx.get(v) ?? null) : null), [v, ds]);
  const set = useCallback((i: number | null) => setV(i == null ? null : ds.shows[i].id), [setV, ds]);
  return [idx, set];
}

export function useItemParam(key: string): [string | null, (id: string | null) => void] {
  const { ctx } = useAdminData();
  const [v, setV] = usePageParam(key, "");
  const id = v && ctx.catalog.some((c) => c.product.id === v) ? v : null;
  return [id, setV];
}
