/* Component form of the shared hatch defs (see hatch.ts). */
import { useVizDefs } from "./hatch";

/** Component form, for pages that want to mount the defs explicitly. Renders nothing itself. */
export function VizDefs() {
  useVizDefs();
  return null;
}
