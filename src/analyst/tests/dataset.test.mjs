import test from "node:test";
import assert from "node:assert/strict";
import { distribution, fieldLabel, shortcuts } from "../dataset.ts";

const column = (name, type = "Text") => ({ name, type });
test("field links prefer repeated categories, dates and measures over identifiers", () => {
  const data = {
    columns: [
      column("orderID"),
      column("item_status"),
      column("created", "Date"),
      column("price", "Number"),
      column("region"),
      column("notes"),
    ],
    rows: [
      ["a", "new", "2026-01-01", "10", "East", ""],
      ["b", "new", "2026-02-01", "25", "West", ""],
      ["c", "done", "2026-02-01", "19", "West", ""],
    ],
  };
  assert.deepEqual(shortcuts(data), [1, 4, 2, 3]);
  assert.equal(fieldLabel("item_status"), "Item status");
  assert.equal(fieldLabel("orderID"), "Order ID");
  assert.deepEqual(
    shortcuts({ columns: [column("other")], rows: [["X"]] }),
    [0],
  );
  assert.deepEqual(distribution(data, 2).bars, [
    ["2026-01", 1],
    ["2026-02", 2],
  ]);
});
test("text preserves literal NA and handles missing cells", () => {
  const p = distribution(
    {
      columns: [column("species")],
      rows: [["NA"], ["NA"], [""], ["__proto__"]],
    },
    0,
  );
  assert.deepEqual(p.bars, [
    ["NA", 2],
    ["__proto__", 1],
  ]);
  assert.equal(p.missing, 1);
  assert.equal(p.distinct, 2);
});
test("numeric ranges include both endpoints and exclude invalid or missing input", () => {
  const rows = Array.from({ length: 25 }, (_, i) => [String(i - 12)]);
  rows.push(["NA"], ["bad"], ["0.0"]);
  const p = distribution(
    { columns: [column("measurement", "Number")], rows },
    0,
  );
  assert.equal(p.bars.length, 8);
  assert.equal(
    p.bars.reduce((a, [, n]) => a + n, 0),
    26,
  );
  assert.equal(p.missing, 1);
  assert.equal(p.invalid, 1);
  assert.equal(p.distinct, 25);
});
test("date summaries keep the latest twelve months in order", () => {
  const rows = Array.from({ length: 13 }, (_, i) => [
    new Date(Date.UTC(2025, i, 1)).toISOString().slice(0, 10),
  ]);
  const p = distribution({ columns: [column("when", "Date")], rows }, 0);
  assert.equal(p.bars.length, 12);
  assert.deepEqual(p.bars[0], ["2025-02", 1]);
  assert.deepEqual(p.bars.at(-1), ["2026-01", 1]);
});
