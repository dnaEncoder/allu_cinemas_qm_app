/* 4. Roster (read-only preview): staff per hour block, weekdays against weekends. It feeds the labour
   metrics (hours, labour cost %, staff fit), so the weekly cost uses the saved labour rates. */
import { useMemo, useState } from "react";
import { Users } from "lucide-react";
import { Heatmap } from "../../charts";
import { rosterAt } from "../../data/entities";
import { useAdminData } from "../../metrics/hooks";
import * as F from "../../metrics/format";
import { useAdminStore } from "../../state/store";
import { Badge, Panel } from "../../ui";
import { Segmented } from "../menu/common";
import { SettingsSection } from "./kit";

type Mode = "counter" | "runners" | "total";
const WD_ORDER = [1, 2, 3, 4, 5, 6, 0];
const HOURS = Array.from({ length: 16 }, (_, i) => 10 + i);
const hourCol = (h: number) => F.hourLabel(h % 24).replace(":00", "").replace(" ", "").toLowerCase();

export function RosterSection() {
  const { ds, filters, range } = useAdminData();
  const { from, to } = filters;
  const costing = useAdminStore((s) => s.settings.costing);
  const [mode, setMode] = useState<Mode>("counter");

  const data = useMemo(() => {
    const val = (wd: number, h: number) => {
      const b = rosterAt(ds.roster, wd, h);
      return mode === "counter" ? b.counterStaff : mode === "runners" ? b.runners : b.counterStaff + b.runners;
    };
    const cells = WD_ORDER.flatMap((wd) =>
      HOURS.map((h) => {
        const b = rosterAt(ds.roster, wd, h);
        return { row: String(wd), col: String(h), value: val(wd, h), note: `${b.counterStaff} at the counter, ${b.runners} runner${b.runners === 1 ? "" : "s"}` };
      }),
    );
    let counterH = 0;
    let runnerH = 0;
    const perDay = WD_ORDER.map((wd) => {
      let c = 0;
      for (const h of HOURS) c += rosterAt(ds.roster, wd, h).counterStaff;
      return { wd, c };
    });
    for (const wd of WD_ORDER)
      for (const h of HOURS) {
        const b = rosterAt(ds.roster, wd, h);
        counterH += b.counterStaff;
        runnerH += b.runners;
      }
    const sat = perDay.find((p) => p.wd === 6)!.c;
    const tue = perDay.find((p) => p.wd === 2)!.c;
    const peakSat = rosterAt(ds.roster, 6, 20);
    const peakTue = rosterAt(ds.roster, 2, 20);
    const short = ds.shortStaffedDays.filter((d) => d >= from && d <= to);
    return { cells, counterH, runnerH, sat, tue, short, peakSat, peakTue };
  }, [ds, mode, from, to]);

  const weeklyCost = data.counterH * costing.labourRateCounter + data.runnerH * costing.labourRateRunner;
  const takeaway = `Saturday plans ${data.sat} counter hours against Tuesday's ${data.tue}; at 8 PM it's ${data.peakSat.counterStaff} at the counter and ${data.peakSat.runners} runners, against ${data.peakTue.counterStaff} and ${data.peakTue.runners} midweek`;

  return (
    <SettingsSection id="roster" title="Roster" icon={Users} detail="Staff per hour block, from the staffing plan. It drives staffed hours, labour cost % and staff fit; edit it in the staffing plan, not here.">
      <Panel
        title="Staff on the floor by hour"
        takeaway={takeaway}
        sources={["CFG"]}
        controls={
          <>
            <Badge tone="outline">Read-only</Badge>
            <Segmented<Mode>
              label="Show"
              hideLabel
              size="sm"
              value={mode}
              onChange={setMode}
              options={[
                { value: "counter", label: "Counter" },
                { value: "runners", label: "Runners" },
                { value: "total", label: "Total" },
              ]}
            />
          </>
        }
        footnote={
          <>
            Weekly roster: {F.count(data.counterH)} counter hours and {F.count(data.runnerH)} runner hours, about {F.inrCompact(weeklyCost)} at the saved rates.{" "}
            {data.short.length > 0
              ? `${data.short.length} short-staffed day${data.short.length === 1 ? "" : "s"} in ${range.label.toLowerCase()} (${data.short.map((d) => F.dateShort(ds.dayStart[d])).join(", ")}) ran 2 counter staff and 1 runner below plan.`
              : `No short-staffed days in ${range.label.toLowerCase()}.`}
          </>
        }
      >
        {({ tableView }) => (
          <Heatmap
            tableView={tableView}
            rows={WD_ORDER.map((wd) => ({ key: String(wd), label: F.weekdayShort(wd) }))}
            cols={HOURS.map((h) => ({ key: String(h), label: hourCol(h) }))}
            cells={data.cells}
            scale="seq-a"
            showValues
            valueFormat={(v) => String(v)}
            legendLabel={mode === "counter" ? "Counter staff" : mode === "runners" ? "Runners" : "Staff on the floor"}
            rowHeight={30}
            ariaLabel="Rostered staff per hour, Monday to Sunday, 10 AM to 1 AM"
          />
        )}
      </Panel>
    </SettingsSection>
  );
}
