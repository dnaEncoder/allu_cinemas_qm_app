/* Stacked panels on one time axis must line up exactly, or the shared crosshair lies. LineChart sizes
   its left margin from its own tick labels, so panels with different units would drift apart. This
   computes each panel's ticks the way LineChart does (via yDomain), then left-pads the narrower
   labels with figure spaces so every panel reserves the same gutter. Text is end-anchored, so the
   padding is invisible. */
import { niceTicks } from "../../charts/scales";
import { textWidth } from "../../charts/measure";
import type { ShowFact, Dataset } from "../../data/types";
import { movieShort, screenName } from "../../data/entities";
import * as F from "../../metrics/format";

export interface PanelScale {
  domain: [number, number];
  tickFormat: (v: number) => string;
}

const FIG = " ";

export function alignedScales(panels: { values: (number | null)[]; zero?: boolean; format: (v: number) => string; extra?: number[] }[]): PanelScale[] {
  const raw = panels.map((p) => {
    const vals = [...p.values, ...(p.extra ?? [])].filter((v): v is number => v != null && Number.isFinite(v));
    let min = vals.length ? Math.min(...vals) : 0;
    let max = vals.length ? Math.max(...vals) : 1;
    if (max === min) max = min + 1;
    const zero = p.zero ?? (min >= 0 && min < 0.5 * max);
    if (zero) min = Math.min(0, min);
    else {
      const pad = (max - min) * 0.08;
      min -= pad;
      max += pad;
    }
    const t = niceTicks(min, max, 4);
    const labels = t.ticks.map(p.format);
    return { t, labels, width: Math.max(...labels.map((l) => textWidth(l))) };
  });
  const W = Math.max(...raw.map((r) => r.width));
  return raw.map((r, i) => {
    const pad = (s: string) => {
      let out = s;
      let guard = 0;
      while (textWidth(out) < W - 1 && guard++ < 12) out = FIG + out;
      return out;
    };
    return { domain: [r.t.min, r.t.max] as [number, number], tickFormat: (v: number) => pad(panels[i].format(v)) };
  });
}

/** "Kalki · Screen 1, Fri 11 Dec 7:30 PM" for a show index. */
export function showLabel(ds: Dataset, idx: number): string {
  const sh: ShowFact | undefined = ds.shows[idx];
  if (!sh) return String(idx);
  return `${movieShort(sh.movieId)} · ${screenName(sh.screen)}, ${F.dateWithDay(ds.days[sh.day])} ${F.clock(sh.startAt)}`;
}
