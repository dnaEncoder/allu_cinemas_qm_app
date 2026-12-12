import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Heart, Search, SearchX } from "lucide-react";
import type { Product, ProductCategory } from "@/types";
import { CATEGORIES, FEATURED_PRODUCT_ID, getProduct, productsIn } from "@/data/products";
import { fakeFetch } from "@/lib/fakeFetch";
import { pluralise } from "@/lib/format";
import { cn } from "@/lib/cn";
import { useAppStore } from "@/store";
import { Screen } from "@/components/ui/Screen";
import { NavBar } from "@/components/ui/NavBar";
import { IconButton } from "@/components/ui/IconButton";
import { ProductCard } from "@/components/ui/ProductCard";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { MenuContext } from "@/features/menu/MenuContext";
import { CategoryTabs } from "@/features/menu/CategoryTabs";
import { sectionDomId } from "@/features/menu/section-id";
import { FeaturedCard } from "@/features/menu/FeaturedCard";
import { MenuSkeleton } from "@/features/menu/MenuSkeleton";
import { CATEGORY_META, FILTER_CHIPS, describeFilters, matchesFilters, type MenuFilter } from "@/features/menu/filters";
import { useNotifyMe } from "@/features/menu/notify";
import { DIM_PHOTOS_IN_DARK } from "@/features/menu/section-id";
import { GroupOrderRow } from "@/features/menu/GroupOrderRow";

/** The menu "loads" once per app session; coming back to the tab is instant. */
let menuLoaded = false;

/**
 * Filters survive tab switches for the rest of the app session. They start from the
 * saved Veg-only preference, and re-seed if that preference changes on the You screen.
 */
let sessionFilters: { filters: ReadonlySet<MenuFilter>; vegPref: boolean } | null = null;
function initialFilters(vegPref: boolean): ReadonlySet<MenuFilter> {
  if (sessionFilters && sessionFilters.vegPref === vegPref) return sessionFilters.filters;
  return new Set<MenuFilter>(vegPref ? ["veg"] : []);
}

interface MenuSection {
  id: ProductCategory;
  label: string;
  items: Product[];
}

export function MenuScreen() {
  const navigate = useNavigate();
  const favourites = useAppStore((s) => s.favourites);
  const [loading, setLoading] = useState(!menuLoaded);
  const vegPref = useAppStore((s) => s.preferences?.vegOnly ?? false);
  const [filters, setFilterState] = useState<ReadonlySet<MenuFilter>>(() => initialFilters(vegPref));
  const setFilters = (update: (prev: ReadonlySet<MenuFilter>) => ReadonlySet<MenuFilter>) =>
    setFilterState((prev) => {
      const next = update(prev);
      sessionFilters = { filters: next, vegPref };
      return next;
    });
  const notify = useNotifyMe();

  useEffect(() => {
    if (menuLoaded) return;
    let alive = true;
    fakeFetch(700).then(() => {
      menuLoaded = true;
      if (alive) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const toggleFilter = (f: MenuFilter) =>
    setFilters((prev) => {
      const next = new Set(prev);
      if (next.has(f)) next.delete(f);
      else next.add(f);
      return next;
    });
  const clearFilters = () => setFilters(() => new Set());

  const filtering = filters.size > 0;
  const featured = getProduct(FEATURED_PRODUCT_ID);
  // Veg-only keeps the (veg) featured combo; time, price and favourites filters hide it.
  const showFeatured = !!featured && matchesFilters(featured, filters, favourites) && !filters.has("saved");

  const sections = useMemo<MenuSection[]>(
    () =>
      CATEGORIES.map((c) => ({
        ...c,
        items: productsIn(c.id).filter((p) => matchesFilters(p, filters, favourites) && !(showFeatured && p.id === FEATURED_PRODUCT_ID)),
      })).filter((s) => s.items.length > 0),
    [filters, favourites, showFeatured],
  );
  const tabs = useMemo(() => sections.map(({ id, label }) => ({ id, label })), [sections]);
  const matchCount = sections.reduce((n, s) => n + s.items.length, 0);
  const savedOnly = filters.has("saved");

  return (
    <Screen>
      <NavBar
        title="Menu"
        variant="large"
        className="border-transparent!"
        subtitle={<MenuContext />}
        trailing={
          <>
            <IconButton
              icon={Heart}
              label="Show favourites only"
              pressed={savedOnly}
              filled={savedOnly}
              iconClassName={savedOnly ? "text-danger" : undefined}
              onClick={() => toggleFilter("saved")}
            />
            <IconButton icon={Search} label="Search the menu" onClick={() => navigate("/search")} />
          </>
        }
      />

      {!loading && sections.length > 0 && <CategoryTabs items={tabs} />}

      <div className={cn("px-5 pt-4", DIM_PHOTOS_IN_DARK)}>
        <div role="group" aria-label="Filters" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 py-1">
          {savedOnly && (
            <Chip variant="filter" selected onClick={() => toggleFilter("saved")}>
              Favourites
            </Chip>
          )}
          {FILTER_CHIPS.map((f) => (
            <Chip key={f.id} variant="filter" icon={f.icon} selected={filters.has(f.id)} onClick={() => toggleFilter(f.id)}>
              {f.label}
            </Chip>
          ))}
        </div>

        <p aria-live="polite" className={filtering ? "mt-3 flex items-center gap-1 text-label text-fg-2" : "sr-only"}>
          {filtering && !loading && (
            <>
              <span>
                {pluralise(matchCount, "item")} {matchCount === 1 ? "matches" : "match"}
              </span>
              {matchCount > 0 && (
                <>
                  <span aria-hidden>·</span>
                  <button type="button" onClick={clearFilters} className="relative h-8 px-1 text-label text-fg underline-offset-4 before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] active:underline">
                    Clear
                  </button>
                </>
              )}
            </>
          )}
        </p>

        <div className="mt-5">
          {loading ? (
            <MenuSkeleton />
          ) : sections.length === 0 ? (
            savedOnly && filters.size === 1 ? (
              <EmptyState
                icon={Heart}
                title="No favourites yet"
                body="Tap the heart on anything you love and it will wait for you here."
                action={{ label: "Show the full menu", onClick: clearFilters }}
              />
            ) : (
              <EmptyState
                icon={SearchX}
                title="Nothing matches"
                body={`Nothing on tonight's menu is ${describeFilters(filters)}.`}
                action={{ label: "Clear filters", onClick: clearFilters }}
              />
            )
          ) : (
            <div className="space-y-8">
              {showFeatured && featured && (
                <div className="space-y-3">
                  <FeaturedCard product={featured} />
                  <GroupOrderRow />
                </div>
              )}
              {sections.map((s) => (
                <section key={s.id} id={sectionDomId(s.id)} aria-labelledby={`${sectionDomId(s.id)}-h`} className="scroll-mt-28">
                  <div className="mb-3">
                    <h2 id={`${sectionDomId(s.id)}-h`} data-section-heading tabIndex={-1} className="text-title-3 text-fg focus:outline-none">
                      {s.label}
                    </h2>
                    <p className="mt-0.5 text-caption text-fg-2">{CATEGORY_META[s.id].subtitle}</p>
                  </div>
                  {CATEGORY_META[s.id].layout === "grid" ? (
                    <div className="grid grid-cols-2 gap-3">
                      {s.items.map((p, i) => {
                        // An odd one out at the end spans the row as a wide card instead of leaving a hole.
                        const lone = s.items.length % 2 === 1 && i === s.items.length - 1;
                        return (
                          <ProductCard
                            key={p.id}
                            product={p}
                            variant={lone ? "wide" : "grid"}
                            className={lone ? "col-span-2" : undefined}
                            onNotify={() => notify.toggle(p)}
                            notifying={notify.isNotifying(p.id)}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div className="divide-y divide-hairline rounded-md border border-hairline bg-surface px-4">
                      {s.items.map((p) => (
                        <ProductCard
                          key={p.id}
                          product={p}
                          variant="row"
                          onNotify={() => notify.toggle(p)}
                          notifying={notify.isNotifying(p.id)}
                        />
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </Screen>
  );
}
