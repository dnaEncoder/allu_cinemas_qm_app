/* Create / edit / duplicate drawer (plan §4.9): one screen, 560 wide. Code (uppercase, unique), title and
   terms (suggested from the rule until edited), Percent | Flat, value, cap, minimum spend, scope, channel,
   schedule, day-parts, interval pre-orders, audience, listed switch. The footer carries the guest's
   Offers-sheet row as it will render; the body ends with the projected impact (marked Projection).
   URL-addressable: dc.new=1 · dc.edit=CODE · dc.dup=CODE. Esc closes (asks first when edited). */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { CircleAlert, Copy, Lock, RotateCcw, TrendingUp, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Switch } from "@/components/ui/Switch";
import { CATEGORY_IDS, DAY_PARTS, TIER_IDS, TIER_LABEL } from "../../data/entities";
import type { DiscountDef } from "../../data/types";
import type { MetricCtx } from "../../metrics/context";
import * as F from "../../metrics/format";
import { useAdminData } from "../../metrics/hooks";
import { Badge, Banner, Combobox, ConfirmDialog, Drawer, NumberField, Select, Tooltip, type ComboGroup } from "../../ui";
import { Btn, ControlRow, FieldShell, FormSection, Segmented, TextInput, ToggleChip, focusFirstInvalid } from "../menu/common";
import { useDiscountDrawer } from "./drawerUrl";
import { createDiscount, updateDiscount } from "./actions";
import { GuestOfferRow } from "./bits";
import {
  CODE_MAX,
  TERMS_MAX,
  TITLE_MAX,
  blankForm,
  catShort,
  dayOfIso,
  dayShort,
  defOf,
  duplicateForm,
  formOf,
  isoOfDay,
  rupees,
  suggestTerms,
  suggestTitle,
  validate,
  withSuggestions,
  type DiscountForm,
  type FormErrors,
} from "./model";
import { TRAILING_DAYS, project, type Projection } from "./projection";

type Mode = "new" | "edit" | "dup";

export function DiscountDrawer({ onSaved }: { onSaved?: (code: string) => void }) {
  const { search } = useLocation();
  const { ctx } = useAdminData();
  const drawer = useDiscountDrawer();
  const sp = new URLSearchParams(search);
  const mode: Mode | null = sp.get("dc.new") ? "new" : sp.get("dc.edit") ? "edit" : sp.get("dc.dup") ? "dup" : null;
  const code = sp.get("dc.edit") ?? sp.get("dc.dup");
  const target = code ? ctx.discounts.find((d) => d.code === code) : undefined;
  const valid = mode === "new" || (mode != null && !!target);
  const key = valid ? `${mode}:${code ?? ""}` : null;

  // Keep the last form mounted while the drawer animates out.
  const [last, setLast] = useState<{ key: string; mode: Mode; target?: DiscountDef } | null>(null);
  if (key && last?.key !== key) setLast({ key, mode: mode!, target });

  // A stale link (unknown code) closes itself.
  const unknown = mode != null && mode !== "new" && !target;
  useEffect(() => {
    if (unknown) drawer.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unknown]);

  if (!last) return null;
  return <FormDrawer key={last.key} open={!!key} mode={last.mode} target={last.target} ctx={ctx} onClose={drawer.close} onDuplicate={drawer.openDuplicate} onSaved={onSaved} />;
}

function FormDrawer({ open, mode, target, ctx, onClose, onDuplicate, onSaved }: { open: boolean; mode: Mode; target?: DiscountDef; ctx: MetricCtx; onClose: () => void; onDuplicate: (code: string) => void; onSaved?: (code: string) => void }) {
  const ds = ctx.ds;
  const taken = useMemo(() => new Set(ctx.discounts.map((d) => d.code)), [ctx.discounts]);
  const names = useMemo(() => new Map(ctx.catalog.map((c) => [c.product.id, c.product.name])), [ctx.catalog]);
  const nameOf = (id: string) => names.get(id) ?? id;
  const [initial] = useState<DiscountForm>(() => (mode === "new" || !target ? blankForm(ds) : mode === "dup" ? duplicateForm(ds, target, taken) : formOf(ds, target)));
  const [f, setF] = useState<DiscountForm>(initial);
  const [tried, setTried] = useState(false);
  const [touched, setTouched] = useState<Set<keyof FormErrors>>(() => new Set());
  const [confirmClose, setConfirmClose] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const readOnly = mode === "edit" && target?.status === "ended";
  const started = mode === "edit" && !!target && target.startDay <= ds.today && target.status !== "scheduled";
  const errors = validate(ds, f, { mode: mode === "edit" ? "edit" : "new", taken, started });
  const visible = (k: keyof FormErrors) => (tried || touched.has(k) ? (errors[k] ?? null) : null);
  // The duplicate check is useful while typing.
  const codeErr = visible("code") ?? (errors.code && f.code.length >= 4 && taken.has(f.code) ? errors.code : null);
  const touch = (k: keyof FormErrors) => () => setTouched((s) => (s.has(k) ? s : new Set(s).add(k)));

  const set = (patch: Partial<DiscountForm>) => setF((cur) => withSuggestions({ ...cur, ...patch }, nameOf));
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);

  const def = useMemo(() => defOf(ds, f, mode === "edit" ? target : undefined), [ds, f, mode, target]);
  const proj = useMemo(() => (f.value ? project(ctx, def) : null), [ctx, def, f.value]);
  const lowMargin = proj?.marginAfter != null && proj.marginAfter < 0.4;

  const requestClose = () => (dirty && !readOnly ? setConfirmClose(true) : onClose());

  const submit = () => {
    if (readOnly) return;
    setTried(true);
    if (Object.values(errors).some(Boolean)) {
      focusFirstInvalid(bodyRef.current);
      return;
    }
    if (mode === "edit" && target) updateDiscount(ds, target, def);
    else createDiscount(ds, def);
    onSaved?.(def.code);
    onClose();
  };

  // Focus the code on create, the title on edit.
  useEffect(() => {
    if (!open || readOnly) return;
    const r = requestAnimationFrame(() => bodyRef.current?.querySelector<HTMLElement>(mode === "edit" ? "#dc-title" : "#dc-code")?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(r);
  }, [open, mode, readOnly]);

  const title = mode === "edit" ? `Edit ${target?.code ?? ""}` : mode === "dup" ? `Duplicate ${target?.code ?? ""}` : "New discount";
  const subtitle = readOnly
    ? "Ended codes are read-only."
    : mode === "edit"
      ? "Changes apply to app orders placed after you save. History keeps the rule it ran with."
      : "Saved codes start counting on today's app orders straight away.";

  const itemGroups: ComboGroup[] = useMemo(
    () =>
      CATEGORY_IDS.map((c) => ({
        label: catShort(c),
        options: ctx.catalog.filter((it) => it.product.category === c && !it.archived && !f.items.includes(it.product.id)).map((it) => ({ value: it.product.id, label: it.product.name, secondary: F.inr(it.price) })),
      })).filter((g) => g.options.length),
    [ctx.catalog, f.items],
  );

  const startDay = f.start ? dayOfIso(ds, f.start) : ds.today;
  const footer = (
    <div className="space-y-3">
      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <p className="text-overline text-fg-2">Guest preview · Offers sheet</p>
          <p className="text-caption text-fg-2">{f.listed ? (proj?.typicalBasket ? `On a typical ${F.inr(proj.typicalBasket)} basket` : "") : "Unlisted: shows once a guest types the code"}</p>
        </div>
        <div aria-hidden inert className={cn("overflow-hidden rounded-md border border-hairline bg-surface", !f.listed && "opacity-60")}>
          <GuestOfferRow title={f.title} terms={f.terms} code={f.code} saving={proj?.typicalSaving ?? null} />
        </div>
        <p className="sr-only">
          Guests see: {f.title}, code {f.code}, {f.terms}.
        </p>
      </div>
      <div className="flex items-center gap-3">
        {lowMargin && !readOnly && (
          <p className="inline-flex min-w-0 items-center gap-1.5 text-caption text-fg-2">
            <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-warning" />
            <span className="truncate">Margin after discount {F.pct(proj!.marginAfter!, 0)}, under 40%</span>
          </p>
        )}
        <span className="ml-auto" />
        <Btn variant="outline" onClick={requestClose}>
          {readOnly ? "Close" : "Cancel"}
        </Btn>
        {readOnly ? (
          <Btn variant="primary" icon={Copy} onClick={() => target && onDuplicate(target.code)}>
            Duplicate
          </Btn>
        ) : (
          <Tooltip content="⌘ Enter">
            <Btn variant="primary" onClick={submit}>
              {mode === "edit" ? "Save changes" : startDay > ds.today ? "Schedule discount" : "Create discount"}
            </Btn>
          </Tooltip>
        )}
      </div>
    </div>
  );

  return (
    <>
      <Drawer open={open} onClose={requestClose} title={title} subtitle={subtitle} width={560} footer={footer}>
        {readOnly && target ? (
          <Banner tone="info" icon={Lock} title="Read-only">
            {target.code} ended on {dayShort(ds, target.endDay ?? ds.today)}. Its results stay as they ran. Duplicate it to run the same offer under a new code.
          </Banner>
        ) : (
          <div
            ref={bodyRef}
            className="space-y-7 pb-2"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                submit();
              }
            }}
          >
            {mode === "dup" && target && (
              <Banner tone="info" icon={Copy}>
                Copy of {target.code} with a new code, starting today{target.endDay != null ? " for the same length of run" : ""}. {target.code} is not changed.
              </Banner>
            )}

            <FormSection title="Code and wording" detail="What guests type and read in the Offers sheet.">
              <div className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] items-start gap-4">
                <CodeField value={f.code} onChange={(v) => set({ code: v })} error={codeErr} disabled={mode === "edit"} onBlur={touch("code")} taken={taken} />
                <TextInput
                  id="dc-title"
                  label="Title"
                  value={f.title}
                  onChange={(v) => set({ title: v, titleAuto: v === suggestTitle(f) })}
                  maxLength={TITLE_MAX}
                  counter
                  required
                  error={visible("title")}
                  onBlur={touch("title")}
                  placeholder="15% off up to ₹120"
                />
              </div>
              <div>
                <TextInput label="Terms" value={f.terms} onChange={(v) => set({ terms: v, termsAuto: false })} maxLength={TERMS_MAX} counter required error={visible("terms")} onBlur={touch("terms")} placeholder="On any food order above ₹349" />
                <SuggestLine
                  show={!f.titleAuto || !f.termsAuto}
                  onReset={() => setF((cur) => withSuggestions({ ...cur, titleAuto: true, termsAuto: true }, nameOf))}
                  text={`Suggested: “${suggestTitle(f)}” · “${suggestTerms(f, nameOf)}”`}
                />
              </div>
            </FormSection>

            <FormSection title="Offer">
              <Segmented
                  label="Type"
                  value={f.kind}
                  onChange={(k) => set(k === "percent" ? { kind: k, value: f.kind === k ? f.value : 10, cap: f.cap ?? 150 } : { kind: k, value: f.kind === k ? f.value : 50 })}
                  options={[
                    { value: "percent", label: "Percent" },
                    { value: "flat", label: "Flat amount" },
                  ]}
                />
              <div className="grid grid-cols-3 items-start gap-4">
                <NumberField
                  label={f.kind === "percent" ? "Value" : "Amount off"}
                  value={f.value}
                  onChange={(v) => set({ value: v })}
                  prefix={f.kind === "flat" ? "₹" : undefined}
                  suffix={f.kind === "percent" ? "%" : undefined}
                  decimals={0}
                  min={0}
                  error={visible("value")}
                  onBlur={touch("value")}
                  className="min-w-0"
                  placeholder={f.kind === "percent" ? "15" : "50"}
                />
                {f.kind === "percent" ? (
                  <NumberField
                    label={f.value != null && f.value > 30 ? "Cap" : "Cap (optional)"}
                    value={f.cap}
                    onChange={(v) => set({ cap: v })}
                    prefix="₹"
                    decimals={0}
                    min={0}
                    error={visible("cap") ?? (f.value != null && f.value > 30 && f.cap == null && touched.has("value") ? errors.cap : null)}
                    hint={f.value != null && f.value > 30 ? "Required above 30%" : "Most off one order"}
                    onBlur={touch("cap")}
                    className="min-w-0"
                    placeholder="150"
                  />
                ) : (
                  <p className="pt-7 text-caption text-fg-2">No cap on a flat amount.</p>
                )}
                <NumberField label="Minimum spend" value={f.minSpend} onChange={(v) => set({ minSpend: v })} prefix="₹" decimals={0} min={0} error={visible("minSpend")} hint="Optional" onBlur={touch("minSpend")} className="min-w-0" placeholder="349" />
              </div>
            </FormSection>

            <FormSection title="Where it applies">
              <div className="space-y-3">
                <Segmented
                  label="Items"
                  value={f.scope}
                  onChange={(s) => set({ scope: s })}
                  options={[
                    { value: "all", label: "All items" },
                    { value: "category", label: "A category" },
                    { value: "items", label: "Specific items" },
                  ]}
                />
                {f.scope === "category" && (
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Category">
                    {CATEGORY_IDS.map((c) => (
                      <ToggleChip key={c} pressed={f.category === c} onClick={() => set({ category: c })}>
                        {catShort(c)}
                      </ToggleChip>
                    ))}
                  </div>
                )}
                {f.scope === "items" && (
                  <div className="space-y-2">
                    <Combobox label="Add item" showLabel={false} value={null} onChange={(id) => set({ items: [...f.items, id] })} groups={itemGroups} placeholder="Add an item…" searchPlaceholder="Search the menu" width="24rem" />
                    {f.items.length > 0 ? (
                      <ul className="flex flex-wrap gap-1.5" aria-label="Items in scope">
                        {f.items.map((id) => (
                          <li key={id} className="inline-flex h-8 items-center gap-1 rounded-full border border-hairline bg-surface pr-1 pl-3 text-label text-fg">
                            {nameOf(id)}
                            <button type="button" aria-label={`Remove ${nameOf(id)}`} onClick={() => set({ items: f.items.filter((x) => x !== id) })} className="inline-flex size-6 items-center justify-center rounded-full text-fg-2 hover:bg-tonal hover:text-fg">
                              <X size={16} strokeWidth={1.75} aria-hidden />
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p role={visible("items") ? "alert" : undefined} aria-invalid={visible("items") ? true : undefined} tabIndex={visible("items") ? -1 : undefined} className={cn("text-caption", visible("items") ? "text-danger" : "text-fg-2")}>
                        {visible("items") ?? "The minimum spend counts these items only."}
                      </p>
                    )}
                  </div>
                )}
                <Segmented
                  label="Channel"
                  value="app"
                  onChange={() => undefined}
                  options={[
                    { value: "app", label: "App" },
                    {
                      value: "walkup",
                      label: (
                        <>
                          Walk-up
                          <Badge tone="outline">Soon</Badge>
                        </>
                      ),
                      disabled: true,
                      title: "Soon: counter codes need the till update",
                    },
                  ]}
                />
              </div>
            </FormSection>

            <FormSection title="When">
              <div className="grid grid-cols-2 gap-4">
                <DateField
                  label="Starts"
                  value={f.start}
                  onChange={(v) => set({ start: v })}
                  min={started ? undefined : ds.days[ds.today]}
                  disabled={started}
                  hint={started && target ? `Running since ${dayShort(ds, Math.max(0, target.startDay))}` : startDay > ds.today ? "Scheduled: goes live that morning" : "Today: live as soon as you save"}
                  error={visible("start")}
                  onBlur={touch("start")}
                />
                <DateField label="Ends (optional)" value={f.end} onChange={(v) => set({ end: v })} min={f.start || ds.days[ds.today]} hint={f.end ? `Last day ${F.dateWithDay(f.end)}` : "Runs until you end it"} error={visible("end")} onBlur={touch("end")} clearable />
              </div>
              <div>
                <p className="mb-1 text-label text-fg" id="dc-dayparts">
                  Shows
                </p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="dc-dayparts">
                  {DAY_PARTS.map((p) => (
                    <ToggleChip key={p.id} pressed={f.dayParts.includes(p.id)} onClick={() => set({ dayParts: f.dayParts.includes(p.id) ? f.dayParts.filter((x) => x !== p.id) : [...f.dayParts, p.id] })}>
                      {p.label}
                    </ToggleChip>
                  ))}
                </div>
                <p className="mt-1 text-caption text-fg-2">{f.dayParts.length === 0 || f.dayParts.length === 4 ? "Every show. Pick day-parts to narrow it." : "Only orders for these shows can use it."}</p>
              </div>
              <ControlRow title="Interval pre-orders only" detail="Orders scheduled ahead for the interval, not in-show orders.">
                <Switch checked={f.intervalOnly} onChange={(v) => set({ intervalOnly: v })} label="Interval pre-orders only" />
              </ControlRow>
            </FormSection>

            <FormSection title="Who">
              <div className="flex flex-wrap items-end gap-4">
                <Segmented
                  label="Audience"
                  value={f.audience}
                  onChange={(a) => set({ audience: a })}
                  options={[
                    { value: "everyone", label: "Everyone" },
                    { value: "tier", label: "Loyalty tier" },
                    { value: "first-order", label: "First app order" },
                  ]}
                />
                {f.audience === "tier" && <Select label="Tier" showLabel={false} value={f.tier} onChange={(t) => set({ tier: t })} options={TIER_IDS.map((t) => ({ value: t, label: `${TIER_LABEL[t]} and above` }))} />}
              </div>
              <ControlRow title="Listed in the Offers sheet" detail={f.listed ? "Every guest sees it as an offer." : "Hidden: guests must type the code."}>
                <Switch checked={f.listed} onChange={(v) => set({ listed: v })} label="Listed in the Offers sheet" />
              </ControlRow>
            </FormSection>

            <ProjectionBlock proj={proj} ctx={ctx} />
          </div>
        )}
      </Drawer>
      <ConfirmDialog
        open={confirmClose}
        title={mode === "edit" ? `Discard changes to ${target?.code}?` : "Discard this discount?"}
        body={mode === "edit" ? "The code keeps its current rule." : "Nothing is saved."}
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onCancel={() => setConfirmClose(false)}
        onConfirm={() => {
          setConfirmClose(false);
          onClose();
        }}
      />
    </>
  );
}

function SuggestLine({ show, text, onReset }: { show: boolean; text: string; onReset: () => void }) {
  if (!show) return <p className="mt-1 text-caption text-fg-2">Title and terms follow the rule until you edit them.</p>;
  return (
    <p className="mt-1 flex items-center gap-1 text-caption text-fg-2">
      <span className="min-w-0 truncate" title={text}>
        {text}
      </span>
      <button type="button" onClick={onReset} className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-label text-fg hover:bg-tonal">
        <RotateCcw size={16} strokeWidth={1.75} aria-hidden />
        Use suggestion
      </button>
    </p>
  );
}

function CodeField({ value, onChange, error, disabled, onBlur, taken }: { value: string; onChange: (v: string) => void; error: string | null; disabled: boolean; onBlur: () => void; taken: Set<string> }) {
  const free = value.length >= 4 && /^[A-Z0-9]+$/.test(value) && !taken.has(value);
  return (
    <div>
      <TextInput
        id="dc-code"
        label="Code"
        value={value}
        onChange={onChange}
        transform={(v) => v.toUpperCase().replace(/[^A-Z0-9]/g, "")}
        maxLength={CODE_MAX}
        required
        disabled={disabled}
        error={error}
        onBlur={onBlur}
        placeholder="WEEKEND15"
        inputClassName="tracking-wide"
        hint={disabled ? "Codes can't change once created" : free ? "Available" : "4–16 letters or digits"}
      />
    </div>
  );
}

function DateField({ label, value, onChange, min, disabled, hint, error, onBlur, clearable }: { label: string; value: string; onChange: (v: string) => void; min?: string; disabled?: boolean; hint?: ReactNode; error?: string | null; onBlur?: () => void; clearable?: boolean }) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <div className="relative">
        <input
          id={id}
          type="date"
          value={value}
          min={min}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
          className={cn(
            "h-9 w-full rounded-xs border bg-surface px-2.5 text-label font-medium tnum text-fg outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus",
            error ? "border-danger" : "border-hairline",
            disabled && "opacity-50",
            clearable && value && "pr-9",
          )}
        />
        {clearable && value && !disabled && (
          <button type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => onChange("")} className="absolute top-1/2 right-8 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-fg-2 hover:bg-tonal hover:text-fg">
            <X size={16} strokeWidth={1.75} aria-hidden />
          </button>
        )}
      </div>
    </FieldShell>
  );
}

/** Projected impact (shared with the zero-redemption detail page). */
export function ProjectionBlock({ proj, ctx, title = "Projected impact", className }: { proj: Projection | null; ctx: MetricCtx; title?: string; className?: string }) {
  const ds = ctx.ds;
  const to = isoOfDay(ds, ds.today - 1);
  const from = isoOfDay(ds, Math.max(0, ds.today - TRAILING_DAYS));
  return (
    <section aria-label={title} className={cn("rounded-md border border-hairline bg-surface p-4", className)}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="inline-flex items-center gap-2 text-headline text-fg">
          <TrendingUp size={20} strokeWidth={1.75} aria-hidden className="text-fg-2" />
          {title}
        </h3>
        <Badge tone="outline" dashed title="Replays the rule over past orders at a borrowed uptake; not a forecast of guest behaviour">
          Projection
        </Badge>
      </div>
      {!proj ? (
        <p className="mt-2 text-label text-fg-2">Enter a value to see what this code would cost.</p>
      ) : proj.eligibleWeek < 0.5 ? (
        <p className="mt-2 text-label text-fg-2">No app order in the last {TRAILING_DAYS} days met these conditions. Loosen the minimum spend, scope or audience.</p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4">
            <Fig label="Eligible orders a week" value={F.count(proj.eligibleWeek)} note={proj.takenWeek >= 1 ? `+${F.count(proj.takenWeek)} already using another code` : "App orders meeting every condition"} />
            <Fig label="Expected redemptions a week" value={`≈ ${F.count(proj.redemptionsWeek)}`} note={`At ${F.pct(proj.uptake, 0)} uptake`} />
            <Fig label="Expected cost a week" value={`≈ ${F.inrCompact(proj.costWeek)}`} note={`${F.inr(proj.avgDiscount)} off an average redeeming order`} />
            <Fig label="Break-even AOV lift" value={proj.breakEvenLift != null ? `+${F.inr(proj.breakEvenLift)}` : F.DASH} note={proj.marginBefore != null ? `Extra basket per order at a ${F.pct(proj.marginBefore, 0)} margin` : undefined} />
          </dl>
          <div className="mt-4 flex items-start gap-2 border-t border-hairline pt-3">
            {proj.marginAfter != null && proj.marginAfter < 0.4 ? (
              <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-warning" />
            ) : (
              <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-success" />
            )}
            <p className="text-label text-fg">
              Margin after discount {proj.marginAfter != null ? F.pct(proj.marginAfter, 0) : F.DASH}
              <span className="font-medium text-fg-2">
                {proj.marginAfter != null && proj.marginAfter < 0.4 ? " · under the 40% floor. You can still save it; consider a cap or a higher minimum." : " · above the 40% floor."}
              </span>
            </p>
          </div>
          <p className="mt-3 text-caption text-fg-2">
            Uptake borrowed from {proj.similar.code} ({proj.similar.why}), the most similar existing code. Orders replayed from {F.dateRange(from, to)} at today's menu prices and recipe costs. {rupees(1)} of discount needs {proj.marginBefore ? F.inr2(1 / proj.marginBefore) : "–"} of extra basket to pay for itself.
          </p>
        </>
      )}
    </section>
  );
}

function Fig({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-label text-fg-2">{label}</dt>
      <dd className="adm-figure-sm mt-0.5 text-fg">{value}</dd>
      {note && <dd className="mt-0.5 text-caption text-fg-2">{note}</dd>}
    </div>
  );
}
