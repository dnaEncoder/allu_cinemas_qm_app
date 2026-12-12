/* /admin/recipes and /admin/recipes/:productId: Recipes & Costing (plan §4.11). Three tabs: Recipes
   (with the ingredient library), Menu engineering and What-if pricing. Tab state lives in `rc.tab`. */
import { useStaleClass } from "../../metrics/hooks";
import { usePageParam } from "../../state/filters";
import { TabPanel, Tabs } from "../../ui";
import { RecipesTab } from "./RecipesTab";
import { MatrixTab } from "./MatrixTab";
import { WhatIfTab } from "./WhatIfTab";

type Tab = "recipes" | "matrix" | "whatif";

export function RecipesView({ productId }: { productId?: string }) {
  const [tab, setTab] = usePageParam("rc.tab", "recipes");
  const t = (["recipes", "matrix", "whatif"].includes(tab) ? tab : "recipes") as Tab;
  const stale = useStaleClass();
  return (
    <div className={stale}>
      <Tabs<Tab>
        idBase="rc"
        label="Recipes and costing"
        value={t}
        onChange={(v) => setTab(v)}
        className="mb-(--adm-gap)"
        tabs={[
          { value: "recipes", label: "Recipes" },
          { value: "matrix", label: "Menu engineering" },
          { value: "whatif", label: "What-if pricing" },
        ]}
      />
      <TabPanel idBase="rc" value={t}>
        {t === "recipes" && <RecipesTab productId={productId} />}
        {t === "matrix" && <MatrixTab />}
        {t === "whatif" && <WhatIfTab />}
      </TabPanel>
    </div>
  );
}

export default function RecipesPage() {
  return <RecipesView />;
}
