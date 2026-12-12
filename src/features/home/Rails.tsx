import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { POPULAR_PRODUCT_IDS, getProduct } from "@/data/products";
import { MOVIES } from "@/data/movies";
import type { Product } from "@/types";
import { formatRuntime } from "@/lib/format";
import { useAppStore } from "@/store";
import { ProductCard } from "@/components/ui/ProductCard";
import { PosterArt } from "@/components/ui/PosterArt";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton";
import { Tag } from "@/components/ui/Chip";
import { useFirstLoad } from "./useFirstLoad";

/** Horizontal scroller that bleeds to the screen edges but aligns with the gutter. */
function Rail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 no-scrollbar">
      {children}
    </ul>
  );
}

const POPULAR: Product[] = POPULAR_PRODUCT_IDS.map((id) => getProduct(id)).filter((p): p is Product => !!p);

export function PopularRail() {
  const loading = useFirstLoad("home:popular", 550);
  if (loading) {
    return (
      <SkeletonGroup label="Loading popular items" className="-mx-5 flex gap-3 overflow-hidden px-5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="w-42 shrink-0 rounded-md border border-hairline p-2">
            <Skeleton className="aspect-square w-full rounded-xs" />
            <Skeleton shape="line" className="mt-3 w-28" />
            <Skeleton shape="line" className="mt-2 w-16" />
            <Skeleton shape="line" className="mb-2 mt-5 w-12" />
          </div>
        ))}
      </SkeletonGroup>
    );
  }
  return (
    <Rail label="Popular right now">
      {POPULAR.map((p) => (
        <li key={p.id} className="flex w-42 shrink-0 snap-start">
          <ProductCard product={p} className="w-full" />
        </li>
      ))}
    </Rail>
  );
}

export function NowShowingRail() {
  const linkedMovieId = useAppStore((s) => s.session?.movieId);
  const loading = useFirstLoad("home:movies", 650);
  if (loading) {
    return (
      <SkeletonGroup label="Loading films" className="-mx-5 flex gap-3 overflow-hidden px-5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="w-28 shrink-0">
            <Skeleton className="aspect-[2/3] w-full rounded-xs" />
            <Skeleton shape="line" className="mt-2.5 w-20" />
          </div>
        ))}
      </SkeletonGroup>
    );
  }
  // Your film first.
  const movies = [...MOVIES].sort((a, b) => Number(b.id === linkedMovieId) - Number(a.id === linkedMovieId));
  return (
    <Rail label="Now showing">
      {movies.map((m) => (
        <li key={m.id} className="w-28 shrink-0 snap-start">
          <Link to={`/movies/${m.id}`} className="group block rounded-xs active:scale-[0.97] transition-transform duration-(--dur-instant)">
            <div className="relative">
              <PosterArt movie={m} showMeta={false} className="w-full shadow-raised ring-1 ring-hairline" />
              {m.id === linkedMovieId && <Tag tone="accent" className="absolute left-1.5 top-1.5">Your show</Tag>}
            </div>
            <p className="mt-2 line-clamp-1 text-label text-fg">{m.title}</p>
            <p className="text-caption text-fg-2">
              {m.language} · {formatRuntime(m.runtimeMin)}
            </p>
          </Link>
        </li>
      ))}
    </Rail>
  );
}
