"use client";

import type { ComponentProps } from "react";
import dynamic from "next/dynamic";
import type * as Drawn from "@/components/dashboard/charts-drawn";

/**
 * The charts (spec section 57). Their drawing library is large, and most pages
 * that could show a chart don't, so it is downloaded only once one is on the
 * page. Its place is kept meanwhile, so nothing below it moves.
 */

export const CHART_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

const load = () => import("@/components/dashboard/charts-drawn");
const DrawnActivity = dynamic(() => load().then((m) => m.ActivityChart), { ssr: false });
const DrawnUsage = dynamic(() => load().then((m) => m.UsageChart), { ssr: false });
const DrawnTrend = dynamic(() => load().then((m) => m.TrendLine), { ssr: false });
const DrawnDonut = dynamic(() => load().then((m) => m.DonutChart), { ssr: false });

/** Time-series area chart — ActivityChart in spec section 57. */
export function ActivityChart(props: ComponentProps<typeof Drawn.ActivityChart>) {
  return (
    <div style={{ minHeight: props.height ?? 260 }}>
      <DrawnActivity {...props} />
    </div>
  );
}

/** Categorical comparison — UsageChart in spec section 57. */
export function UsageChart(props: ComponentProps<typeof Drawn.UsageChart>) {
  return (
    <div style={{ minHeight: props.height ?? 260 }}>
      <DrawnUsage {...props} />
    </div>
  );
}

export function TrendLine(props: ComponentProps<typeof Drawn.TrendLine>) {
  return (
    <div style={{ minHeight: props.height ?? 220 }}>
      <DrawnTrend {...props} />
    </div>
  );
}

/** Part-to-whole with ≤5 slices; rendered as a donut with the total in the centre. */
export function DonutChart(props: ComponentProps<typeof Drawn.DonutChart>) {
  return (
    <div style={{ minHeight: props.height ?? 220 }}>
      <DrawnDonut {...props} />
    </div>
  );
}

export function ChartLegend({ items }: { items: { label: string; color: string; value?: React.ReactNode }[] }) {
  return (
    <ul className="grid gap-1.5 text-sm">
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-2">
          <span className="size-2.5 rounded-full" style={{ background: it.color }} />
          <span className="flex-1 text-muted-foreground">{it.label}</span>
          {it.value !== undefined && <span className="font-medium tabular-nums">{it.value}</span>}
        </li>
      ))}
    </ul>
  );
}
