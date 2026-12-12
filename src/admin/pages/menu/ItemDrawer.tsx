/* Item drawer (560px, mn.item): Details form, Options, Performance, Costing, and the guest-app preview
   (mn.pv) rendered with the real ProductCard. */
import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Archive, ArchiveRestore, Eye, EyeOff } from "lucide-react";
import type { ProductCategory, ProductTag } from "@/types";
import { CATEGORY_IDS, CATEGORY_LABEL } from "../../data/entities";
import { ProductImage } from "@/components/ui/ProductImage";
import * as F from "../../metrics/format";
import { usePageParam } from "../../state/filters";
import { Drawer, IconBtn, NumberField, Select, TabPanel, Tabs } from "../../ui";
import { Btn, ClassBadge, NewBadge, SILENT, Segmented, TextArea, TextInput, ToggleChip, focusFirstInvalid, guestProductOf, store, withUndo, type ItemRow } from "./common";
import { AvailabilityControl, PriceCell } from "./cells";
import { archiveItem } from "./actions";
import { GuestPreview } from "./GuestPreview";
import { CostingTab, OptionsTab, PerformanceTab } from "./ItemTabs";
import { useItemStats } from "./model";
import { PhotoField } from "./PhotoField";

type Tab = "details" | "options" | "performance" | "costing";
const TAGS: ProductTag[] = ["Bestseller", "New", "Quick"];

interface Draft {
  name: string;
  category: ProductCategory;
  caption: string;
  description: string;
  tags: ProductTag[];
  veg: boolean;
  prep: number | null;
  photo: string | undefined;
}
const draftOf = (r: ItemRow): Draft => ({ name: r.item.product.name, category: r.item.product.category, caption: r.item.product.caption, description: r.item.product.description, tags: [...r.item.product.tags], veg: r.item.product.veg, prep: r.prepMinutes, photo: (r.item.photoUrl ?? r.item.product.image) || undefined });

export function ItemDrawer({ rows, onArchive }: { rows: ItemRow[]; onArchive: (r: ItemRow) => void }) {
  const [id] = usePageParam("mn.item", "");
  const [tab, setTab] = usePageParam("mn.tab", "details");
  const [pv, setPv] = usePageParam("mn.pv", "");
  const [, setSp] = useSearchParams();
  const row = rows.find((r) => r.id === id) ?? null;
  const stats = useItemStats(row?.item ?? null, row?.idx ?? -1);
  const formRef = useRef<HTMLDivElement | null>(null);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftFor, setDraftFor] = useState("");
  const [tried, setTried] = useState(false);
  if (row && draftFor !== row.id) {
    setDraftFor(row.id);
    setDraft(draftOf(row));
    setTried(false);
  }

  const close = () =>
    setSp(
      (prev) => {
        const out = new URLSearchParams(prev);
        for (const k of ["mn.item", "mn.tab", "mn.pv"]) out.delete(k);
        return out;
      },
      { replace: true },
    );

  const d = draft ?? (row ? draftOf(row) : null);
  const base = row ? draftOf(row) : null;
  const changed: string[] = [];
  if (d && base) {
    if (d.name.trim() !== base.name) changed.push("name");
    if (d.category !== base.category) changed.push("category");
    if (d.caption.trim() !== base.caption) changed.push("caption");
    if (d.description.trim() !== base.description) changed.push("description");
    if (d.tags.join() !== base.tags.join()) changed.push("tags");
    if (d.veg !== base.veg) changed.push("veg mark");
    if (d.prep !== base.prep) changed.push("prep time");
    if (d.photo !== base.photo) changed.push("photo");
  }
  const dirty = changed.length > 0;
  const taken = new Set(rows.filter((r) => r.id !== row?.id).map((r) => r.name.toLowerCase()));
  const errs = d
    ? {
        name: d.name.trim().length < 2 ? "At least 2 characters" : taken.has(d.name.trim().toLowerCase()) ? "Another item has this name" : null,
        caption: d.caption.trim().length > 40 ? "Up to 40 characters" : null,
        description: d.description.trim().length < 10 ? "At least 10 characters, so guests know what they get" : null,
        prep: d.prep == null ? "Enter prep minutes" : d.prep < 1 || d.prep > 30 ? "Between 1 and 30 minutes" : !Number.isInteger(d.prep) ? "Whole minutes" : null,
      }
    : null;
  const invalid = !!errs && Object.values(errs).some(Boolean);

  const save = () => {
    if (!row || !d || !dirty) return;
    setTried(true);
    if (invalid) {
      setTab(null);
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    const patch: Parameters<ReturnType<typeof store>["updateProduct"]>[1] = {};
    if (changed.includes("name")) patch.name = d.name.trim();
    if (changed.includes("category")) patch.category = d.category;
    if (changed.includes("caption")) patch.caption = d.caption.trim();
    if (changed.includes("description")) patch.description = d.description.trim();
    if (changed.includes("tags")) patch.tags = d.tags;
    if (changed.includes("veg mark")) patch.veg = d.veg;
    if (changed.includes("photo")) patch.photoUrl = d.photo ?? "";
    const productChange = Object.keys(patch).length > 0;
    withUndo(
      () => {
        const ids: number[] = [];
        if (productChange) ids.push(store().updateProduct(row.id, patch, SILENT));
        if (changed.includes("prep time")) ids.push(store().setPrepMinutes(row.id, d.prep!, SILENT));
        return ids;
      },
      `${d.name.trim()} updated`,
      `${cap(changed.join(", "))} saved${changed.includes("prep time") ? " · interval fit and kitchen targets recomputed" : ""}`,
    );
    setDraftFor("");
    setTried(false);
  };

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((x) => (x ? { ...x, [k]: v } : x));
  const preview = row && d ? { ...guestProductOf(row.item), name: d.name.trim() || row.name, caption: d.caption, description: d.description, tags: d.tags, veg: d.veg, image: d.photo } : null;
  const t = (["details", "options", "performance", "costing"] as Tab[]).includes(tab as Tab) ? (tab as Tab) : "details";

  return (
    <Drawer
      open={!!row}
      onClose={close}
      width={560}
      title={row?.name ?? ""}
      label={row ? `${row.name} details` : "Item"}
      leading={row ? <ProductImage item={guestProductOf(row.item)} radius="xs" size={48} dimmed={!row.available} /> : null}
      subtitle={
        row ? (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {row.categoryLabel} · {F.inr(row.price)} before GST{row.archived ? " · Archived" : !row.available ? " · Unavailable" : ""}
            </span>
            {row.cls && <ClassBadge cls={row.cls} />}
            {row.isNew && <NewBadge />}
          </span>
        ) : null
      }
      actions={row ? <IconBtn icon={pv ? EyeOff : Eye} label={pv ? "Hide guest app preview" : "Show guest app preview"} pressed={!!pv} onClick={() => setPv(pv ? null : "1")} /> : null}
      headerExtra={
        row ? (
          <Tabs<Tab>
            idBase="mn-item"
            label="Item sections"
            size="sm"
            value={t}
            onChange={(v) => setTab(v === "details" ? null : v)}
            tabs={[
              { value: "details", label: dirty ? "Details •" : "Details" },
              { value: "options", label: "Options", count: row.item.product.optionGroups.length || undefined },
              { value: "performance", label: "Performance" },
              { value: "costing", label: "Costing" },
            ]}
          />
        ) : null
      }
      footer={
        row && t === "details" ? (
          <div className="flex items-center justify-between gap-3">
            {row.archived ? (
              <Btn variant="text" icon={ArchiveRestore} onClick={() => archiveItem(row, false)}>
                Restore to menu
              </Btn>
            ) : (
              <Btn variant="text" icon={Archive} className="text-danger" onClick={() => onArchive(row)}>
                Archive
              </Btn>
            )}
            <div className="flex items-center gap-2">
              {dirty && <span className="text-caption text-fg-2">Unsaved changes</span>}
              <Btn variant="outline" disabled={!dirty} onClick={() => (setDraft(draftOf(row)), setTried(false))}>
                Discard
              </Btn>
              <Btn variant="primary" disabled={!dirty} onClick={save}>
                Save changes
              </Btn>
            </div>
          </div>
        ) : undefined
      }
    >
      {row && d && (
        <div className="space-y-6">
          {pv && preview && <GuestPreview product={preview} note={dirty ? "Showing your unsaved changes." : undefined} />}

          <TabPanel idBase="mn-item" value="details" className={t === "details" ? "" : "hidden"}>
            <div ref={formRef} className="space-y-6" onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && (e.preventDefault(), save())}>
              <div className="grid grid-cols-3 gap-px overflow-hidden rounded-sm border border-hairline bg-hairline">
                <div className="bg-surface px-3.5 py-3">
                  <p className="text-caption text-fg-2">Price before GST</p>
                  <div className="mt-1 text-label">{row.archived ? <span className="tnum text-fg">{F.inr(row.price)}</span> : <PriceCell row={row} align="left" />}</div>
                </div>
                <div className="bg-surface px-3.5 py-3">
                  <p className="text-caption text-fg-2">Availability</p>
                  <div className="mt-1">{row.archived ? <span className="text-label text-fg-2">Archived</span> : <AvailabilityControl row={row} showText />}</div>
                </div>
                <div className="bg-surface px-3.5 py-3">
                  <p className="text-caption text-fg-2">Category</p>
                  <Select<string>
                    label="Category"
                    showLabel={false}
                    value={d.category}
                    onChange={(v) => set("category", v as ProductCategory)}
                    options={CATEGORY_IDS.map((c) => ({ value: c as string, label: CATEGORY_LABEL[c as ProductCategory] }))}
                    className="mt-1 w-full"
                  />
                </div>
              </div>

              <PhotoField value={d.photo || undefined} name={d.name} icon={row.item.product.icon} onChange={(u) => set("photo", u)} />
              <TextInput label="Name" required value={d.name} onChange={(v) => set("name", v)} maxLength={40} counter error={tried || d.name !== base!.name ? errs!.name : null} />
              <TextInput label="Caption" value={d.caption} onChange={(v) => set("caption", v)} maxLength={40} counter hint="One line on the card, e.g. “Salted · Coke”" error={errs!.caption} />
              <TextArea label="Description" required value={d.description} onChange={(v) => set("description", v)} maxLength={160} rows={3} hint="Shown on the customise sheet" error={tried || d.description !== base!.description ? errs!.description : null} />
              <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
                <div>
                  <p className="mb-1 text-label text-fg">Tags</p>
                  <div className="flex gap-1.5" role="group" aria-label="Tags">
                    {TAGS.map((tg) => (
                      <ToggleChip key={tg} pressed={d.tags.includes(tg)} onClick={() => set("tags", d.tags.includes(tg) ? d.tags.filter((x) => x !== tg) : [...d.tags, tg])}>
                        {tg}
                      </ToggleChip>
                    ))}
                  </div>
                </div>
                <Segmented
                  label="Diet"
                  value={d.veg ? "veg" : "nonveg"}
                  onChange={(v) => set("veg", v === "veg")}
                  options={[
                    { value: "veg", label: "Veg" },
                    { value: "nonveg", label: "Non-veg" },
                  ]}
                />
                <NumberField label="Prep time" suffix="min" value={d.prep} onChange={(v) => set("prep", v)} min={1} max={30} decimals={0} error={errs!.prep} hint="Feeds interval fit and kitchen targets" className="w-40" />
              </div>
            </div>
          </TabPanel>
          {t === "options" && (
            <TabPanel idBase="mn-item" value="options">
              <OptionsTab row={row} stats={stats} />
            </TabPanel>
          )}
          {t === "performance" && (
            <TabPanel idBase="mn-item" value="performance">
              <PerformanceTab row={row} stats={stats} />
            </TabPanel>
          )}
          {t === "costing" && (
            <TabPanel idBase="mn-item" value="costing">
              <CostingTab row={row} />
            </TabPanel>
          )}
        </div>
      )}
    </Drawer>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
