import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  overview,
  generate,
  reorder,
  card,
  matches,
  csv,
} from "../dashboard.ts";
import { compile, initial } from "../analyst.ts";
import { select } from "../data.ts";
const cols = [
  { name: "Sales", type: "Number" },
  { name: "Region", type: "Text" },
  { name: "Date", type: "Date" },
];
test("generate, reorder and persist a dashboard without local filter values", () => {
  const cards = generate(
    "Build a dashboard with Count rows, Total Sales, Average Sales, Sales by Region, Sales by month",
    cols,
  );
  assert.equal(cards.length, 5);
  assert.equal(cards[3].style, "Bar");
  assert.equal(cards[4].style, "Line");
  const moved = reorder(cards, 4, 0);
  assert.equal(moved[0].style, "Line");
  assert.equal(cards[0].style, "Number");
  assert.equal(overview(cols).length, 5);
  assert.throws(() => generate(Array(13).fill("Count rows").join(","), cols));
  assert.throws(() => card({ ...initial, filter: 1, value: "Europe" }, cols));
  assert.throws(() => generate("forecast sales", cols));
});
test("dashboard filters match the exported rows and hand-checked totals", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("create table records(c0 real,c1 text,c2 text)");
  const insert = db.prepare("insert into records values(?,?,?)");
  const rows = select(-1, "").map((r) => [r.cents / 100, r.region, r.date]);
  for (const r of rows) insert.run(...r);
  const filters = [
    { index: 1, value: "Europe" },
    { index: 2, value: "2026-12", month: true },
  ];
  const subset = rows.filter((r) => matches(r, filters));
  assert.equal(subset.length, 47);
  const totals = overview(cols)
    .slice(0, 3)
    .map((c) => {
      const { sql, args } = compile(c.plan, cols, filters);
      assert.ok(!sql.includes("Europe"));
      return db
        .prepare(sql)
        .get(...args)
        .amount.toFixed(2);
    });
  assert.deepEqual(totals, ["5090.68", "47.00", "108.31"]);
  assert.throws(() => compile(initial, cols, [{ index: -1, value: "x" }]));
  db.close();
});
test("CSV escaping preserves commas, quotes and negative numbers and neutralizes formulas", () => {
  assert.equal(
    csv([["a,b", 'say "yes"', "-2.35", "=2+2"]]),
    '"a,b","say ""yes""","-2.35","\'=2+2"',
  );
});
