/* New item, step 2: option groups in the guest app's schema (src/types OptionGroup). */
import { ArrowDown, ArrowUp, ListPlus, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import * as F from "../../metrics/format";
import { Checkbox, IconBtn, Menu, NumberField, Select } from "../../ui";
import { Btn, Segmented, TextInput } from "./common";
import { GROUP_TEMPLATES, groupRule, uid, type DraftChoice, type DraftGroup, type GroupErrors } from "./model";

export function OptionGroupsEditor({ groups, onChange, errors, show, basePrice }: { groups: DraftGroup[]; onChange: (g: DraftGroup[]) => void; errors: Record<string, GroupErrors>; show: boolean; basePrice: number | null }) {
  const patch = (u: string, p: Partial<DraftGroup>) => onChange(groups.map((g) => (g.uid === u ? { ...g, ...p } : g)));
  const move = (i: number, by: number) => {
    const next = [...groups];
    const [g] = next.splice(i, 1);
    next.splice(i + by, 0, g);
    onChange(next);
  };
  const addMenu = (
    <Menu
      label="Add option group"
      placement="bottom-start"
      items={GROUP_TEMPLATES.map((t) => ({ key: t.key, label: t.label, detail: t.key === "size" ? "Regular / Large, pick one" : t.key === "addons" ? "Extras, pick any" : "Start from scratch", onSelect: () => onChange([...groups, t.make()]) }))}
      trigger={(p) => (
        <Btn {...p} variant={groups.length ? "text" : "outline"} icon={ListPlus}>
          Add option group
        </Btn>
      )}
    />
  );

  if (!groups.length)
    return (
      <div className="rounded-sm border border-dashed border-hairline px-6 py-8 text-center">
        <p className="text-label font-semibold text-fg">No options</p>
        <p className="mx-auto mt-1 max-w-sm text-label text-fg-2">Guests add it as it is, at the base price. Add a group for sizes, flavours or add-ons. Groups can't be added once it has sales.</p>
        <div className="mt-4 flex justify-center">{addMenu}</div>
      </div>
    );

  return (
    <div className="space-y-4">
      {groups.map((g, i) => {
        const e = show ? errors[g.uid] : undefined;
        const setChoice = (cu: string, p: Partial<DraftChoice>) => patch(g.uid, { choices: g.choices.map((c) => (c.uid === cu ? { ...c, ...p } : g.type === "single" && p.isDefault ? { ...c, isDefault: false } : c)) });
        return (
          <section key={g.uid} aria-label={g.name || `Option group ${i + 1}`} className={cn("rounded-sm border", e ? "border-danger" : "border-hairline")}>
            <div className="flex items-start gap-3 border-b border-hairline px-4 py-3">
              <TextInput label="Group name" value={g.name} onChange={(v) => patch(g.uid, { name: v })} maxLength={30} placeholder="e.g. Size" error={e?.name} className="min-w-0 flex-1" />
              <div className="flex items-center gap-0.5 pt-6">
                <IconBtn icon={ArrowUp} size="sm" label={`Move ${g.name || "group"} up`} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconBtn icon={ArrowDown} size="sm" label={`Move ${g.name || "group"} down`} disabled={i === groups.length - 1} onClick={() => move(i, 1)} />
                <IconBtn icon={Trash2} size="sm" label={`Remove ${g.name || "group"}`} onClick={() => onChange(groups.filter((x) => x.uid !== g.uid))} />
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-x-6 gap-y-3 px-4 pt-3">
              <Segmented
                label="Guests"
                value={g.type}
                onChange={(v) => patch(g.uid, v === "single" ? { type: v, max: 1, choices: g.choices.map((c, k) => ({ ...c, isDefault: c.isDefault && g.choices.findIndex((x) => x.isDefault) === k })) } : { type: v, max: Math.max(2, Math.min(3, g.choices.length)) })}
                options={[
                  { value: "single", label: "Pick one" },
                  { value: "multi", label: "Pick any" },
                ]}
                size="sm"
              />
              {g.type === "multi" && <NumberField label="Up to" value={g.max} onChange={(v) => patch(g.uid, { max: v })} min={1} max={9} decimals={0} size="sm" error={e?.max} className="w-24" />}
              <Select<"tiles" | "chips" | "rows">
                label="Shown as"
                value={g.display}
                onChange={(v) => patch(g.uid, { display: v })}
                options={[
                  { value: "tiles", label: "Size tiles" },
                  { value: "chips", label: "Chips" },
                  { value: "rows", label: "Rows" },
                ]}
              />
              <Checkbox checked={g.required} onChange={(v) => patch(g.uid, { required: v })} label="Required" className="pb-1.5" />
              <span className="pb-2 text-caption text-fg-2">{groupRule({ type: g.type, required: g.required, max: g.max ?? 1 })}</span>
            </div>

            <table className="mt-3 w-full text-label">
              <caption className="sr-only">Choices in {g.name || "this group"}</caption>
              <thead>
                <tr className="text-left text-overline text-fg-2">
                  <th scope="col" className="py-1.5 pr-2 pl-4 font-semibold">
                    Choice
                  </th>
                  <th scope="col" className="w-32 px-2 font-semibold">
                    Price change
                  </th>
                  <th scope="col" className="w-20 px-2 text-center font-semibold">
                    Default
                  </th>
                  <th scope="col" className="w-12 pr-3">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {g.choices.map((c, k) => (
                  <tr key={c.uid} className="align-top">
                    <td className="py-1.5 pr-2 pl-4">
                      <TextInput label={`Choice ${k + 1} name`} hideLabel value={c.name} onChange={(v) => setChoice(c.uid, { name: v })} maxLength={24} placeholder={k === 0 ? "e.g. Regular" : "e.g. Large"} error={e?.choice[c.uid]} />
                    </td>
                    <td className="px-2 py-1.5">
                      <NumberField
                        label={`${c.name || `Choice ${k + 1}`} price change`}
                        hideLabel
                        prefix="₹"
                        value={c.delta}
                        onChange={(v) => setChoice(c.uid, { delta: v })}
                        min={-999}
                        max={999}
                        decimals={0}
                        error={e?.delta[c.uid]}
                        hint={!e?.delta[c.uid] && basePrice != null && c.delta != null && c.delta !== 0 ? `${F.inr(basePrice + c.delta)} total` : undefined}
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <span className="inline-flex h-9 items-center">
                        {g.type === "single" ? (
                          <input
                            type="radio"
                            name={`def-${g.uid}`}
                            checked={c.isDefault}
                            onChange={() => setChoice(c.uid, { isDefault: true })}
                            aria-label={`${c.name || `Choice ${k + 1}`} is the default`}
                            className="size-4 accent-primary"
                          />
                        ) : (
                          <input type="checkbox" checked={c.isDefault} onChange={(ev) => setChoice(c.uid, { isDefault: ev.target.checked })} aria-label={`${c.name || `Choice ${k + 1}`} preselected`} className="size-4 accent-primary" />
                        )}
                      </span>
                    </td>
                    <td className="py-1.5 pr-3">
                      <IconBtn icon={Trash2} size="sm" label={`Remove ${c.name || `choice ${k + 1}`}`} onClick={() => patch(g.uid, { choices: g.choices.filter((x) => x.uid !== c.uid) })} disabled={g.choices.length <= 1} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center justify-between gap-3 px-4 pt-1 pb-3">
              <Btn size="sm" variant="text" icon={Plus} onClick={() => patch(g.uid, { choices: [...g.choices, { uid: uid(), name: "", delta: 0, isDefault: false }] })} disabled={g.choices.length >= 8}>
                Add choice
              </Btn>
              {e?.choices && (
                <p role="alert" className="text-caption text-danger">
                  {e.choices}
                </p>
              )}
            </div>
          </section>
        );
      })}
      {groups.length < 4 && addMenu}
    </div>
  );
}
