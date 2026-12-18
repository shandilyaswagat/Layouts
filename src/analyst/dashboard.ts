import {
  initial,
  interpret,
  operations,
  validate,
  type Plan,
  type Filter,
} from "./analyst.ts";
import type { Column } from "./schema.ts";
export type Style = "Number" | "Bar" | "Line" | "Table";
export type Card = { plan: Plan; style: Style; width: number; name: string };
export const cap = 12;
export function describe(p: Plan, cols: Column[]) {
  const base =
    p.op === "count"
      ? "Row count"
      : operations[p.op] + " " + cols[p.metric].name;
  return (
    base +
    (p.group < 0
      ? ""
      : " by " + (p.period === "none" ? cols[p.group].name : p.period))
  );
}
export function card(raw: Plan, cols: Column[]): Card {
  const plan = validate(raw, cols);
  if (plan.filter !== -1)
    throw Error(
      "Use dashboard filters for specific values. Leave filters out of chart prompts.",
    );
  return {
    plan,
    style: plan.group < 0 ? "Number" : plan.period === "none" ? "Bar" : "Line",
    width: plan.group < 0 ? 2 : 3,
    name: "",
  };
}
export function pinCard(
  cards: Card[],
  plan: Plan,
  columns: Column[],
  asTable = false,
): Card[] {
  if (plan.filter >= 0)
    throw Error(
      "Set this filter on the dashboard and ask again without the filter. Cards use the dashboard filters.",
    );
  const next = card(plan, columns);
  if (asTable && plan.group >= 0) next.style = "Table";
  if (cards.some((c) => c.style === next.style && samePlan(c.plan, plan)))
    throw Error("This result is already on your dashboard.");
  if (cards.length >= cap)
    throw Error(
      "This dashboard has 12 cards. Remove one before pinning another.",
    );
  return [...cards, next];
}

export function samePlan(a: Plan, b: Plan) {
  return (
    a.op === b.op &&
    a.metric === b.metric &&
    a.group === b.group &&
    a.period === b.period &&
    a.filter === b.filter &&
    a.value === b.value &&
    (a.group < 0 ||
      (a.limit === b.limit && (a.period !== "none" || a.order === b.order)))
  );
}

export function overview(
  cols: Column[],
  metric = cols.findIndex((c) => c.type === "Number"),
) {
  const text = cols.flatMap((c, i) => (c.type === "Text" ? [i] : []));
  const date = cols.findIndex((c) => c.type === "Date");
  const measure: Plan =
    metric < 0 ? initial : { ...initial, op: "sum", metric };
  const plans: Plan[] = [measure];
  if (metric >= 0) plans.push(initial, { ...measure, op: "avg" });
  else
    for (const i of text.slice(0, 2))
      plans.push({ ...initial, op: "distinct", metric: i });
  if (date >= 0)
    plans.push({ ...measure, group: date, period: "month", limit: 50 });
  for (const i of text.slice(0, date >= 0 ? 1 : 2))
    plans.push({ ...measure, group: i, limit: 6 });
  return plans.map((p) => card(p, cols));
}
export function generate(prompt: string, cols: Column[]) {
  const clean = prompt
    .trim()
    .replace(
      /^(?:please )?(?:build|show|make|create|generate|give)(?: me)?(?: a)? (?:dashboard|report)(?: with| for| showing| of)?\s*/i,
      "",
    )
    .replace(/[.?!]+$/, "");
  if (!clean || /^(overview|summary|dashboard)$/i.test(clean))
    return overview(cols);
  const explicit = clean.split(/\s*(?:;|,|\n|\band\b)\s*/i).filter(Boolean);
  if (explicit.length > cap) throw Error("Use up to 12 cards.");
  const plans: Plan[] = [];
  for (const part of explicit) {
    const decision = interpret(part, cols, plans.at(-1));
    if ("message" in decision)
      throw Error(
        decision.message +
          " " +
          (decision.choices?.slice(0, 3).join(" · ") || ""),
      );
    plans.push(decision.plan);
  }
  if (!plans.length) throw Error("Describe at least one chart.");
  if (plans.length === 1 && plans[0].group >= 0) {
    const detail = plans[0];
    plans.unshift({ ...detail, group: -1, period: "none" });
    if (detail.op !== "count") plans.splice(1, 0, initial);
    if (detail.op === "sum")
      plans.splice(2, 0, { ...detail, group: -1, period: "none", op: "avg" });
  }
  return plans.map((p) => card(p, cols));
}
export function matches(row: string[], filters: Filter[]) {
  return filters.every(
    (f) => (f.month ? row[f.index].slice(0, 7) : row[f.index]) === f.value,
  );
}
export function csv(rows: string[][]) {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const safe =
            /^\s*[=+@\-\t\r]/.test(v) && !/^-\d+(\.\d+)?$/.test(v)
              ? "'" + v
              : v;
          return '"' + safe.replaceAll('"', '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
}
export function reorder(cards: Card[], from: number, to: number) {
  const list = [...cards];
  list.splice(to, 0, ...list.splice(from, 1));
  return list;
}
