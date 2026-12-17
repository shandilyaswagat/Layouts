import { missingMarker, valid, type Column } from "./schema.ts";

export type Dataset = {
  file: string;
  sheet: string;
  columns: Column[];
  rows: string[][];
};
export type DatasetView = "rows" | number;

export function fieldLabel(name: string) {
  const label = name
    .replace(/[_]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
  return label ? label[0].toUpperCase() + label.slice(1) : name;
}

function filled(value: string, column: Column) {
  return value && (column.type === "Text" || !missingMarker(value));
}

// Bound the work for wide files. Prefer repeated categories to identifiers.
export function shortcuts({ columns, rows }: Dataset) {
  return columns
    .map((column, i) => {
      const values = new Set<string>();
      let count = 0;
      for (const row of rows) {
        const v = row[i];
        if (!filled(v, column)) continue;
        count++;
        values.add(v);
        if (values.size > 50) break;
      }
      const repeated =
        values.size > 1 && values.size <= 50 && values.size < count;
      const id =
        /(^|\W)(id|uuid|identifier|index|instant|phone|email|sku|zip|code)(\W|$)/i.test(
          fieldLabel(column.name),
        );
      const rank = id
        ? 8
        : values.size < 2
          ? 7
          : column.type === "Text" && repeated
            ? 0
            : column.type === "Date"
              ? 1
              : repeated
                ? 2
                : column.type === "Number"
                  ? 3
                  : 4;
      return { i, rank };
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 4)
    .map((x) => x.i);
}

const format = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 5 });
export function distribution({ columns, rows }: Dataset, index: number) {
  const column = columns[index];
  let missing = 0,
    invalid = 0,
    min = Infinity,
    max = -Infinity;
  const counts = new Map<string, number>();
  const distinct = new Set<string>();
  const add = (key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);
  for (const row of rows) {
    const value = row[index];
    if (!filled(value, column)) {
      missing++;
      continue;
    }
    if (!valid(value, column.type)) {
      invalid++;
      continue;
    }
    distinct.add(
      column.type === "Number"
        ? String(Number(value.replaceAll(",", "")))
        : value,
    );
    if (column.type === "Number") {
      const n = Number(value.replaceAll(",", ""));
      min = Math.min(min, n);
      max = Math.max(max, n);
      add(String(n));
    } else add(column.type === "Date" ? value.slice(0, 7) : value);
  }
  let bars = [...counts.entries()];
  let title = "Most frequent values";
  if (column.type === "Date") {
    title = "Rows by month";
    bars.sort(([a], [b]) => b.localeCompare(a));
    bars = bars.slice(0, 12).reverse();
    if (counts.size > 12) title += " · latest 12";
  } else if (column.type === "Number") {
    title = "Rows by value";
    if (bars.length > 12 && Number.isFinite(max - min) && (max - min) / 8 > 0) {
      const step = (max - min) / 8;
      const buckets = Array<number>(8).fill(0);
      for (const [n, count] of bars)
        buckets[Math.min(7, Math.floor((Number(n) - min) / step))] += count;
      const edges = Array.from({ length: 9 }, (_, i) =>
        i === 8 ? max : min + i * step,
      );
      const rounded = edges.map((n) => format.format(n));
      const labels =
        new Set(rounded).size === edges.length ? rounded : edges.map(String);
      bars = buckets.map((count, i) => [
        labels[i] + " – " + labels[i + 1],
        count,
      ]);
      title = "Rows by range";
    } else bars.sort(([a], [b]) => Number(a) - Number(b));
  } else bars.sort((a, b) => b[1] - a[1]);
  return {
    title,
    bars: bars.slice(0, 12),
    distinct: distinct.size,
    missing,
    invalid,
  };
}
