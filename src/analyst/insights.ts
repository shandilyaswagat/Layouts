import { initial, type Answer, type Plan } from "./analyst.ts";
import { missingMarker, type Column } from "./schema.ts";
import { card, describe, type Card } from "./dashboard.ts";

const identifier =
  /(?:^|[ _-])(id|identifier|instant|sku|code|zip|postal|phone|year|index|number)(?:$|[ _-])/i;
const preferred =
  /sales|revenue|amount|profit|cost|quantity|units|spend|income|total|price|mass|\bcnt\b|\bcount\b/i;

// Profile locally, even if Groq is enabled. Prefer repeatable categories over IDs.
export function recommend(cols: Column[], rows: string[][]) {
  const profile = cols
    .map(({ name, type }, i) => {
      const values = new Set<string>();
      const periods = new Set<string>();
      let filled = 0;
      for (const row of rows) {
        const v = row[i]?.trim();
        if (!v || (type !== "Text" && missingMarker(v))) continue;
        filled++;
        if (values.size < 51) values.add(v);
        if (type === "Date") periods.add(v.slice(0, 7));
      }
      return { i, name, type, filled, size: values.size, months: periods.size };
    })
    .filter(
      (c) =>
        c.filled &&
        !identifier.test(c.name.replace(/([a-z])([A-Z])/g, "$1 $2")),
    );
  const metric = profile
    .filter((c) => c.type === "Number")
    .sort(
      (a, b) =>
        Number(preferred.test(b.name)) - Number(preferred.test(a.name)) ||
        b.filled - a.filled,
    )[0];
  const groups = profile
    .filter(
      (c) =>
        c.type === "Text" && c.size > 1 && c.size <= 50 && c.size < c.filled,
    )
    .sort(
      (a, b) =>
        Math.abs(5 - a.size) - Math.abs(5 - b.size) || b.filled - a.filled,
    )
    .slice(0, 3);
  const group = groups[0];
  const date = profile.find((c) => c.months > 1);
  const average =
    metric &&
    /rate|percent|%|price|score|rating|average|ratio|temperature|mass|weight|length|height|depth/i.test(
      metric.name,
    );
  const base: Plan = metric
    ? { ...initial, op: average ? "avg" : "sum", metric: metric.i }
    : initial;
  const cards: Card[] = [card(base, cols)];
  const charts: { item: Card; reason: string }[] = [];
  if (metric)
    cards.push(
      card(initial, cols),
      card({ ...base, op: average ? "median" : "avg" }, cols),
    );
  if (date)
    charts.push({
      item: card(
        {
          ...base,
          group: date.i,
          period: date.months > 50 ? "year" : "month",
          limit: 50,
        },
        cols,
      ),
      reason:
        date.months +
        " months in " +
        date.name +
        ". A line shows change over time.",
    });
  for (const group of groups)
    charts.push({
      item: card(
        { ...base, group: group.i, limit: Math.min(group.size, 10) },
        cols,
      ),
      reason:
        group.size +
        " categories in " +
        group.name +
        ". Bars compare " +
        (group.size > 10 ? "the top 10." : "their values."),
    });
  const defaults = [
    ...cards,
    ...charts.slice(0, date ? 2 : 1).map((c) => c.item),
  ];
  return {
    cards: defaults,
    charts,
    metric: metric?.i,
    group: group?.i,
    prompt: defaults.map((c) => describe(c.plan, cols)).join(", "),
  };
}

export function insight(
  plan: Plan,
  list: Answer[],
  format: (n: number) => string,
) {
  if (plan.group < 0) return "";
  const points = list.filter(
    (r): r is Answer & { amount: number } =>
      r.amount !== null && Number.isFinite(r.amount) && r.label !== "(Missing)",
  );
  if (points.length < 2) return "";
  const first = points[0];
  if (plan.period === "none") {
    const gap = Math.abs(first.amount - points[1].amount);
    return gap === 0
      ? first.label + " and " + points[1].label + " are tied."
      : first.label +
          (plan.order === "high" ? " leads " : " trails ") +
          points[1].label +
          " by " +
          format(gap) +
          ".";
  }
  const last = points[points.length - 1];
  const peak = points.reduce((a, b) => (a.amount >= b.amount ? a : b));
  const delta = last.amount - first.amount;
  const change =
    first.amount > 0
      ? ((100 * Math.abs(delta)) / first.amount).toLocaleString("en-US", {
          maximumFractionDigits: 2,
        }) + "%"
      : format(Math.abs(delta));
  return (
    "From " +
    first.label +
    " to " +
    last.label +
    ", " +
    (delta === 0
      ? "the value was unchanged"
      : "the value " + (delta > 0 ? "rose " : "fell ") + change) +
    ". Peak in the displayed periods was " +
    format(peak.amount) +
    " in " +
    peak.label +
    "."
  );
}
