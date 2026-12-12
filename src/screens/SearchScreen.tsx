import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, Search, SearchX, TrendingUp, X } from "lucide-react";
import type { Product } from "@/types";
import { getProduct, POPULAR_PRODUCT_IDS } from "@/data/products";
import { cn } from "@/lib/cn";
import { pluralise } from "@/lib/format";
import { useAppStore } from "@/store";
import { Screen } from "@/components/ui/Screen";
import { NavBar } from "@/components/ui/NavBar";
import { TextField } from "@/components/ui/TextField";
import { Chip } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { useScrollContainer } from "@/components/ui/scroll-context";
import { SearchResultRow } from "@/features/menu/SearchResultRow";
import { didYouMean, recentSearches, rememberSearch, searchProducts } from "@/features/menu/search";
import { DIM_PHOTOS_IN_DARK } from "@/features/menu/section-id";

const SUGGESTIONS = [
  { label: "Popcorn", q: "popcorn" },
  { label: "Combos", q: "combo" },
  { label: "Cold coffee", q: "cold coffee" },
  { label: "Chicken", q: "chicken" },
  { label: "Something sweet", q: "sweet" },
];

export function SearchScreen() {
  return (
    <Screen label="Search the menu">
      <NavBar title="Search" back="/menu" className="border-transparent! bg-bg!" />
      <SearchBody />
    </Screen>
  );
}

function SearchBody() {
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const openSheet = useAppStore((s) => s.openSheet);
  const recents = recentSearches.useList();
  const scroller = useScrollContainer();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const el = scroller?.current;
    if (!el) return;
    const on = () => setScrolled(el.scrollTop > 2);
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, [scroller]);

  const query = q.trim();
  const hits = useMemo(() => searchProducts(query), [query]);
  const suggestion = useMemo(() => (query && hits.length === 0 ? didYouMean(query) : null), [query, hits.length]);
  const popular = useMemo(() => POPULAR_PRODUCT_IDS.map(getProduct).filter((p): p is Product => !!p), []);

  const openProduct = (p: Product) => {
    if (query) rememberSearch(query);
    openSheet({ type: "product", productId: p.id });
  };

  const runSearch = (term: string) => {
    setQ(term);
    rememberSearch(term);
    input.current?.focus();
  };

  return (
    <>
      <div
        style={{ top: "calc(52px + env(safe-area-inset-top))" }}
        className={cn(
          "sticky z-20 border-b bg-bg px-5 pb-3 pt-1 transition-colors duration-(--dur-quick)",
          scrolled ? "border-hairline" : "border-transparent",
        )}
      >
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            rememberSearch(query);
            input.current?.blur();
          }}
        >
          <TextField
            ref={input}
            label="Search the menu"
            hideLabel
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
            leading={<Search size={20} strokeWidth={1.75} aria-hidden />}
            trailing={
              q ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setQ("");
                    input.current?.focus();
                  }}
                  className="-mr-2 flex size-11 items-center justify-center rounded-full text-fg-2 active:bg-tonal"
                >
                  <span className="flex size-5 items-center justify-center rounded-full bg-fg-3/30 text-fg">
                    <X size={14} strokeWidth={2.25} aria-hidden />
                  </span>
                </button>
              ) : undefined
            }
            placeholder="Popcorn, nachos, cold coffee…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="[&_input::-webkit-search-cancel-button]:appearance-none"
          />
        </form>
      </div>

      <div className={cn("px-5 pt-3", DIM_PHOTOS_IN_DARK)}>
        <p aria-live="polite" className="sr-only">
          {query ? (hits.length ? `${pluralise(hits.length, "result")} for ${query}` : `No results for ${query}`) : ""}
        </p>

        {!query ? (
          <div className="space-y-8">
            {recents.length > 0 && (
              <section aria-labelledby="recent-h">
                <div className="mb-1 flex items-center justify-between">
                  <h2 id="recent-h" className="text-title-3 text-fg">
                    Recent
                  </h2>
                  <button
                    type="button"
                    onClick={() => recentSearches.write([])}
                    className="-mr-2 inline-flex h-11 items-center rounded-sm px-2 text-label text-fg active:bg-tonal"
                  >
                    Clear
                  </button>
                </div>
                <ul className="divide-y divide-hairline">
                  {recents.map((term) => (
                    <li key={term} className="flex items-center">
                      <button
                        type="button"
                        onClick={() => runSearch(term)}
                        className="flex min-h-12 flex-1 items-center gap-3 text-left text-body text-fg active:opacity-70"
                      >
                        <Clock size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-fg-2" />
                        <span className="truncate">{term}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${term} from recent searches`}
                        onClick={() => recentSearches.write(recentSearches.read().filter((t) => t !== term))}
                        className="-mr-3 flex size-11 shrink-0 items-center justify-center rounded-full text-fg-2 active:bg-tonal"
                      >
                        <X size={18} strokeWidth={1.75} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="try-h">
              <h2 id="try-h" className="mb-3 text-title-3 text-fg">
                Try searching
              </h2>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <Chip key={s.q} onClick={() => runSearch(s.q)}>
                    {s.label}
                  </Chip>
                ))}
              </div>
            </section>

            <section aria-labelledby="popular-h">
              <h2 id="popular-h" className="flex items-center gap-2 text-title-3 text-fg">
                <TrendingUp size={20} strokeWidth={1.75} aria-hidden className="text-mark" />
                Popular right now
              </h2>
              <ul className="divide-y divide-hairline">
                {popular.map((p) => (
                  <SearchResultRow key={p.id} product={p} onOpen={openProduct} />
                ))}
              </ul>
            </section>
          </div>
        ) : hits.length > 0 ? (
          <section aria-label="Results">
            <p className="text-label text-fg-2">{pluralise(hits.length, "result")}</p>
            <ul className="divide-y divide-hairline" onClickCapture={() => rememberSearch(query)}>
              {hits.map((h) => (
                <SearchResultRow key={h.product.id} product={h.product} query={query} field={h.field} onOpen={openProduct} />
              ))}
            </ul>
          </section>
        ) : (
          <div className="flex flex-col items-center pb-6 pt-8 text-center">
            <span className="mb-5 flex size-18 items-center justify-center rounded-full image-well-fallback text-mark">
              <SearchX size={32} strokeWidth={1.5} aria-hidden />
            </span>
            <h2 className="text-title-2 text-fg">Nothing for “{query}”</h2>
            <p className="mt-2 max-w-72 text-body text-fg-2">
              {suggestion ? "Close, though. Did you mean:" : "Check the spelling, or try one of these."}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {suggestion ? (
                <Button size="sm" leadingIcon={Search} onClick={() => runSearch(suggestion)}>
                  {suggestion}
                </Button>
              ) : (
                SUGGESTIONS.slice(0, 4).map((s) => (
                  <Chip key={s.q} onClick={() => runSearch(s.q)}>
                    {s.label}
                  </Chip>
                ))
              )}
            </div>
            <section aria-labelledby="popular-none-h" className="mt-12 w-full text-left">
              <h2 id="popular-none-h" className="text-title-3 text-fg">
                Popular right now
              </h2>
              <ul className="divide-y divide-hairline">
                {popular.slice(0, 3).map((p) => (
                  <SearchResultRow key={p.id} product={p} onOpen={openProduct} />
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </>
  );
}
