/* Ingredient library (plan §4.11 sub-view): every ingredient with an editable unit cost and supplier,
   where it is used, and when it last changed. A unit-cost edit reaches every recipe and combo. */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Plus } from "lucide-react";
import type { Ingredient } from "../../data/types";
import * as F from "../../metrics/format";
import { useAdminData } from "../../metrics/hooks";
import { useAdminStore } from "../../state/store";
import { ConfirmDialog, DataTable, InlineEdit, NumberField, Panel, Tooltip, type Column } from "../../ui";
import { Btn, SILENT, Segmented, TextInput, focusFirstInvalid, withUndo } from "../menu/common";
import { editIngredientCost, unitCostText } from "./ingredientEdit";

interface Row {
  ing: Ingredient;
  usedIn: string[];
  lastChange: number | null;
  value: number;
}

export function IngredientsLibrary() {
  const { ctx } = useAdminData();
  const { search } = useLocation();
  const ingredients = useAdminStore((s) => s.ingredients);
  const revisions = useAdminStore((s) => s.revisions);
  const [adding, setAdding] = useState(false);
  const names = useMemo(() => new Map(ctx.catalog.map((c) => [c.product.id, c.product.name])), [ctx.catalog]);
  const isCombo = (id: string) => ctx.catalog.find((c) => c.product.id === id)?.product.category === "combos";
  const recipeSearch = useMemo(() => {
    const sp = new URLSearchParams(search);
    sp.delete("rc.view");
    const s = sp.toString();
    return s ? `?${s}` : "";
  }, [search]);

  // Theoretical usage value in range: Σ over recipes of qty × units sold is heavy; value per unit is enough for ranking.
  const rows: Row[] = useMemo(
    () =>
      ingredients.map((ing) => {
        const last = [...revisions].reverse().find((r) => r.kind === "ingredient" && r.label.startsWith(ing.name));
        return { ing, usedIn: ctx.cost.usedIn(ing.id), lastChange: last?.at ?? null, value: ing.unitCost };
      }),
    [ingredients, revisions, ctx.cost],
  );

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: "Ingredient",
      sticky: true,
      width: "15rem",
      value: (r) => r.ing.name,
      render: (r) => <span className="font-medium text-fg">{r.ing.name}</span>,
    },
    { key: "unit", header: "Unit", width: "5rem", value: (r) => r.ing.unit },
    {
      key: "cost",
      header: "Unit cost",
      unit: "₹",
      numeric: true,
      width: "10rem",
      value: (r) => r.ing.unitCost,
      render: (r) => (
        <InlineEdit
          value={r.ing.unitCost}
          label={`Unit cost of ${r.ing.name}`}
          prefix="₹"
          suffix={r.ing.unit === "each" ? "" : `/${r.ing.unit}`}
          min={0.001}
          max={9999}
          decimals={3}
          inputWidth="8rem"
          format={(v) => unitCostText(Number(v), r.ing.unit)}
          onCommit={(v) => editIngredientCost(r.ing, Number(v), r.usedIn, isCombo)}
        />
      ),
    },
    {
      key: "supplier",
      header: "Supplier",
      width: "12rem",
      value: (r) => r.ing.supplier,
      render: (r) => (
        <InlineEdit
          kind="text"
          align="left"
          value={r.ing.supplier}
          label={`Supplier of ${r.ing.name}`}
          inputWidth="11rem"
          validate={(v) => (String(v).trim().length < 2 ? "At least 2 characters" : String(v).length > 40 ? "40 characters at most" : null)}
          onCommit={(v) => void withUndo(() => useAdminStore.getState().updateIngredient(r.ing.id, { supplier: String(v).trim() }, SILENT), `${r.ing.name}: supplier set to ${String(v).trim()}`)}
        />
      ),
    },
    {
      key: "used",
      header: "Used in",
      numeric: true,
      width: "8rem",
      value: (r) => r.usedIn.length,
      render: (r) =>
        r.usedIn.length ? (
          <Tooltip content={r.usedIn.map((id) => names.get(id) ?? id).join(", ")}>
            <span tabIndex={0} className="tnum text-fg underline decoration-dotted underline-offset-4">
              {r.usedIn.length} {r.usedIn.length === 1 ? "item" : "items"}
            </span>
          </Tooltip>
        ) : (
          <span className="text-fg-3">Unused</span>
        ),
      csv: (r) => r.usedIn.map((id) => names.get(id) ?? id).join("; "),
    },
    {
      key: "first",
      header: "Example recipe",
      width: "13rem",
      value: (r) => (r.usedIn[0] ? (names.get(r.usedIn[0]) ?? "") : ""),
      render: (r) =>
        r.usedIn[0] ? (
          <Link to={`/admin/recipes/${r.usedIn[0]}${recipeSearch}`} onClick={(e) => e.stopPropagation()} className="truncate text-fg underline-offset-2 hover:underline">
            {names.get(r.usedIn[0])}
          </Link>
        ) : (
          <span className="text-fg-3">{F.DASH}</span>
        ),
    },
    {
      key: "last",
      header: "Last change",
      width: "9rem",
      value: (r) => r.lastChange ?? 0,
      format: (_, r) => (r.lastChange ? `Today ${F.clock(r.lastChange)}` : "Seed price"),
      render: (r) => (r.lastChange ? <span className="text-fg">Today {F.clock(r.lastChange)}</span> : <span className="text-fg-2">Seed price</span>),
    },
  ];

  const costliest = [...rows].filter((r) => r.usedIn.length).sort((a, b) => b.usedIn.length - a.usedIn.length)[0];
  return (
    <Panel
      title="Ingredient library"
      takeaway={`${rows.length} ingredients from ${new Set(ingredients.map((i) => i.supplier)).size} suppliers${costliest ? `; ${costliest.ing.name} reaches the most items (${costliest.usedIn.length}), so its price moves the most margins` : ""}.`}
      sources={["RCP"]}
      flush
      controls={
        <Btn variant="primary" icon={Plus} onClick={() => setAdding(true)}>
          Add ingredient
        </Btn>
      }
    >
      <DataTable<Row> label="Ingredient library" rows={rows} columns={columns} rowKey={(r) => r.ing.id} itemLabel={["ingredient", "ingredients"]} search={{ placeholder: "Search ingredients or suppliers", match: (r, q) => `${r.ing.name} ${r.ing.supplier}`.toLowerCase().includes(q.toLowerCase()) }} defaultSort={{ key: "used", dir: "desc" }} csvFilename="ingredient-library" />
      <AddIngredientDialog open={adding} onClose={() => setAdding(false)} existing={ingredients} />
    </Panel>
  );
}

function AddIngredientDialog({ open, onClose, existing }: { open: boolean; onClose: () => void; existing: Ingredient[] }) {
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<Ingredient["unit"]>("g");
  const [cost, setCost] = useState<number | null>(null);
  const [supplier, setSupplier] = useState("");
  const [tried, setTried] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  // ConfirmDialog focuses its OK button on open; move focus to the first field a frame later.
  useEffect(() => {
    if (!open) return;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => (r2 = requestAnimationFrame(() => ref.current?.querySelector("input")?.focus())));
    return () => (cancelAnimationFrame(r1), cancelAnimationFrame(r2));
  }, [open]);
  const clean = name.trim();
  const dup = existing.some((i) => i.name.toLowerCase() === clean.toLowerCase());
  const errs = {
    name: !clean ? "Enter a name" : clean.length < 2 ? "At least 2 characters" : dup ? "An ingredient with this name exists" : null,
    cost: cost == null ? "Enter a unit cost" : cost <= 0 ? "Must be more than ₹0" : cost > 9999 ? "Maximum ₹9,999" : null,
    supplier: supplier.trim().length < 2 ? "Enter a supplier" : null,
  };
  const reset = () => {
    setName("");
    setUnit("g");
    setCost(null);
    setSupplier("");
    setTried(false);
  };
  const submit = () => {
    setTried(true);
    if (errs.name || errs.cost || errs.supplier) return focusFirstInvalid(ref.current);
    const base = clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ingredient";
    let id = base;
    for (let k = 2; existing.some((i) => i.id === id); k++) id = `${base}-${k}`;
    withUndo(() => useAdminStore.getState().addIngredient({ id, name: clean, unit, unitCost: cost!, supplier: supplier.trim() }, SILENT), `${clean} added to the library`, `${unitCostText(cost!, unit)} · ${supplier.trim()}`);
    reset();
    onClose();
  };
  return (
    <ConfirmDialog
      open={open}
      title="Add ingredient"
      body="It becomes available to every recipe."
      confirmLabel="Add ingredient"
      onCancel={() => {
        reset();
        onClose();
      }}
      onConfirm={submit}
    >
      <div ref={ref} className="space-y-4" onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && (e.preventDefault(), submit())}>
        <TextInput label="Name" value={name} onChange={setName} maxLength={40} required error={tried || dup ? errs.name : null} placeholder="e.g. Jalapeño cheese sauce" />
        <div className="flex items-start gap-4">
          <Segmented label="Unit" value={unit} onChange={setUnit} options={[{ value: "g", label: "Grams" }, { value: "ml", label: "Millilitres" }, { value: "each", label: "Each" }]} />
          <NumberField label={`Cost per ${unit === "each" ? "piece" : unit}`} prefix="₹" value={cost} onChange={setCost} min={0.001} max={9999} decimals={3} error={tried ? errs.cost : null} className="w-36" />
        </div>
        <TextInput label="Supplier" value={supplier} onChange={setSupplier} maxLength={40} required error={tried ? errs.supplier : null} placeholder="e.g. Amul" />
      </div>
    </ConfirmDialog>
  );
}
