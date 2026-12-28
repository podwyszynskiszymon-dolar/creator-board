"use client";

import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";

/*
 * The two Recharts charts of the Overview panel. This file is only ever loaded
 * in the browser (overview-panel.tsx imports it with ssr: false): Recharts sets
 * inline style attributes, and the Content-Security-Policy blocks inline styles
 * in server-rendered HTML in production. Styles set by JavaScript in the
 * browser are allowed, so drawing the charts there is safe.
 *
 * Colours are the app's CSS variables, so they follow light and dark mode.
 */

const DONE = "var(--pal-green)";
const OPEN = "var(--caramel)";
const EMPTY = "var(--muted)";
const OVERDUE = "var(--pal-red)";
const DAY = "var(--foreground)";

/** Respect "reduce motion": no grow-in animation. */
function animate(): boolean {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A ring: done (green) vs open (caramel). An empty board set shows a grey ring. */
export function DoneRing({ done, open }: { done: number; open: number }) {
  const empty = done + open === 0;
  const data = empty
    ? [{ name: "empty", value: 1, fill: EMPTY }]
    : [
        { name: "done", value: done, fill: DONE },
        { name: "open", value: open, fill: OPEN },
      ];
  return (
    <PieChart width={128} height={128} aria-hidden="true">
      <Pie
        data={data}
        dataKey="value"
        nameKey="name"
        innerRadius={44}
        outerRadius={60}
        startAngle={90}
        endAngle={-270}
        stroke="none"
        paddingAngle={empty || done === 0 || open === 0 ? 0 : 3}
        cornerRadius={4}
        isAnimationActive={animate()}
      />
    </PieChart>
  );
}

export type DueBarDatum = {
  /** Short label under the bar ("Late", "Mon", ...). */
  label: string;
  /** Full words for the tooltip ("Monday, 8 Dec: 3 cards"). */
  title: string;
  count: number;
  overdue: boolean;
};

/** Seven-plus-one bars: overdue first (red), then today and the next 6 days. */
export function DueBars({ data, onSelect }: { data: DueBarDatum[]; onSelect: () => void }) {
  return (
    <ResponsiveContainer width="100%" height={128}>
      <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barCategoryGap="22%" aria-hidden="true">
        <XAxis
          dataKey="label"
          axisLine={false}
          tickLine={false}
          interval={0}
          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
        />
        <Tooltip
          cursor={{ fill: "var(--muted)", radius: 6 }}
          isAnimationActive={false}
          content={({ active, payload }) => {
            const item = payload?.[0]?.payload as DueBarDatum | undefined;
            return active && item ? (
              <div className="rounded-xl bg-ink px-3 py-1.5 text-xs font-medium text-ink-foreground shadow-lift">
                {item.title}
              </div>
            ) : null;
          }}
        />
        <Bar
          dataKey="count"
          radius={[6, 6, 2, 2]}
          minPointSize={3}
          isAnimationActive={animate()}
          className="cursor-pointer"
          onClick={onSelect}
        >
          {data.map((item) => (
            <Cell
              key={item.label}
              // An empty day is a quiet stub, even the overdue one: red only when something is late.
              fill={item.count === 0 ? EMPTY : item.overdue ? OVERDUE : DAY}
              fillOpacity={item.count === 0 || item.overdue ? 1 : 0.85}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
