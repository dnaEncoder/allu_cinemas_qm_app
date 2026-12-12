/* Stream C shared kit for the Manage pages (Menu, Discounts, Show Timings, Recipes, Inventory, Settings).
   Lives under pages/menu/ because Stream C owns it; other Manage pages import from "../menu/common". */
export { Btn, type BtnProps } from "./Btn";
export { btnClasses, type BtnVariant } from "./btnClasses";
export { FieldShell, TextInput, TextArea, Segmented, ToggleChip, ControlRow, FormSection, type SegOption } from "./Field";
export { focusFirstInvalid, inputCls } from "./form";
export { withUndo, SILENT, store } from "./undo";
export { useItemRows, buildItemRows, costStatus, CLASS_ORDER, CLASS_ACTION, type ItemRow, type CostStatus } from "./items";
export { forEachOrder, type OrderView } from "./orders";
export { CostMeter, ClassBadge, NewBadge, ItemIdentity } from "./bits";
export { guestProductOf } from "./guest";
export { MetricTile } from "./MetricTile";
export * from "./url";
