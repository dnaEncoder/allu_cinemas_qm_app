/* Routed placeholder used until a stream replaces a page (Phase 2). Title lives in the TopBar. */
import { Construction } from "lucide-react";
import { EmptyState } from "../ui";
import { NAV_ITEMS } from "./nav";

export function StubPage({ path, detail }: { path: string; detail?: string }) {
  const item = NAV_ITEMS.find((n) => n.path === path);
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <EmptyState icon={Construction} title="Coming up" body={detail ?? item?.job ?? "This page is being built."} />
    </div>
  );
}
