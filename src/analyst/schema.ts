export type Kind = "Text" | "Number" | "Date";
export type Column = { name: string; type: Kind };
export type Sheet = { sheet: string; data: unknown[][] };
export type Config = {
  dashboard?: import("./dashboard.ts").Card[];
  demo?: boolean;
  name: string;
  columns: Column[];
  sheet: string;
  group: number;
  measure: number;
  op: string;
};
export type Item = { id: string; config: Config };
export function value(x: unknown) {
  if (x instanceof Date) return x.toISOString().slice(0, 10);
  return String(x ?? "").trim();
}
export function numeric(s: string) {
  return (
    /^[-+]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(s) &&
    Number.isFinite(Number(s.replaceAll(",", "")))
  );
}
// Keep original text for preview and export. Only typed measures and dates
// interpret common missing-value markers as null.
export const missingTokens = ["NA", "N/A", "#N/A", "NULL", "NAN"] as const;
const markers = new Set<string>(missingTokens);
export function missingMarker(s: string) {
  return s.length <= 4 && markers.has(s.toUpperCase());
}
export function valid(s: string, t: Kind) {
  if (!s || t === "Text" || missingMarker(s)) return true;
  if (t === "Number") return numeric(s);
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export function profile(sheet: Sheet) {
  const [head, ...body] = sheet.data.filter((row) => row.some((x) => value(x)));
  if (!head?.length || !body.length)
    throw Error("Choose a sheet with a header and at least one data row.");
  if (
    head.length > 100 ||
    body.length > 100000 ||
    body.length * head.length > 1000000
  )
    throw Error("Use up to 100 columns, 100,000 rows and one million cells.");
  if (
    body.some(
      (r) =>
        r.length > head.length && r.slice(head.length).some((x) => value(x)),
    )
  )
    throw Error(
      "Some rows have extra columns. Check the header and delimiters.",
    );
  const names = Array.from(head, value);
  if (
    names.some((n) => !n) ||
    new Set(names.map((n) => n.toLowerCase())).size !== names.length
  )
    throw Error("Give each column a unique, non-empty heading.");
  const rows = body.map((row) => names.map((_, i) => value(row[i])));
  const columns = names.map((name, i): Column => {
    const field = rows.map((r) => r[i]).filter((v) => v && !missingMarker(v));
    const type = !field.length
      ? "Text"
      : field.every((s) => numeric(s) && !/^0\d/.test(s) && s.length < 16)
        ? "Number"
        : field.every((s) => valid(s, "Date"))
          ? "Date"
          : "Text";
    return { name, type };
  });
  return { rows, columns };
}
export function check(rows: string[][], columns: Column[]) {
  return columns.map(({ type }, i) => {
    let missing = 0,
      invalid = 0;
    for (const row of rows) {
      if (!row[i] || (type !== "Text" && missingMarker(row[i]))) missing++;
      else if (!valid(row[i], type)) invalid++;
    }
    return { missing, invalid };
  });
}
export function aggregate(config: Config) {
  const { group, measure, op, columns } = config;
  if (!Number.isInteger(group) || !columns[group])
    throw Error("Select a grouping column.");
  if (
    !["count", "sum", "avg", "min", "max"].includes(op) ||
    (op !== "count" &&
      (!Number.isInteger(measure) || columns[measure]?.type !== "Number"))
  )
    throw Error("Select a numeric field.");
  const expr = op === "count" ? "count(*)" : op + "(c" + measure + ")";
  return (
    "SELECT c" +
    group +
    " AS label, " +
    expr +
    " AS amount FROM records GROUP BY 1 ORDER BY 2 DESC NULLS LAST, 1 LIMIT 10"
  );
}
