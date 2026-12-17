import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { select } from "../data.ts";
import { initial, interpret, compile } from "../analyst.ts";
const cols = ["Sales", "Region", "Product", "Customer", "Date", "Order ID"].map(
  (name, i) => ({ name, type: i === 0 ? "Number" : i === 4 ? "Date" : "Text" }),
);
const rows = select(-1, "").map((r) => [
  r.cents / 100,
  r.region,
  r.product,
  r.customer,
  r.date,
  String(r.id),
]);
const db = new DatabaseSync(":memory:");
db.exec(
  "create table records(c0 real,c1 text,c2 text,c3 text,c4 text,c5 text)",
);
for (const row of rows)
  db.prepare("insert into records values(?,?,?,?,?,?)").run(...row);
function answer(q, prior) {
  const { plan } = interpret(q, cols, prior, rows);
  assert.ok(plan, q);
  const { sql, args } = compile(plan, cols);
  return { plan, list: db.prepare(sql).all(...args) };
}
test("sample dashboard totals, ranking and conversational filters", () => {
  const total = answer("What were total sales?");
  assert.equal(total.list[0].amount.toFixed(2), "151913.35");
  assert.equal(answer("Total orders").list[0].amount, 1557);
  assert.equal(
    answer("Average order value").list[0].amount.toFixed(2),
    "97.57",
  );
  assert.equal(answer("How many unique customers?").list[0].amount, 24);
  const region = answer("Break that down by region", total.plan);
  assert.deepEqual(
    region.list.map((r) => r.amount.toFixed(2)),
    ["65345.16", "42247.29", "28239.80", "16081.10"],
  );
  const filtered = answer("What about Europe?", region.plan);
  assert.equal(filtered.list.length, 1);
  assert.equal(filtered.list[0].amount.toFixed(2), "42247.29");
  assert.equal(answer("Now show the average", filtered.plan).plan.filter, 1);
  assert.equal(answer("Top 5 products by sales").list.length, 5);
  assert.equal(
    answer("Which region had the highest sales?").list[0].label,
    "North America",
  );
  assert.equal(answer("Total sales where Region = Missing").list[0].matched, 0);
  assert.equal(answer("Sales by month").plan.period, "month");
});
test("clarification, invalid fields and unsupported tasks", () => {
  const schema = [
    { name: "Gross sales", type: "Number" },
    { name: "Net sales", type: "Number" },
    cols[1],
  ];
  const clarify = interpret("Total sales by region", schema);
  assert.equal(clarify.choices.length, 2);
  assert.equal(interpret(clarify.choices[1], schema).plan.metric, 1);
  for (const q of [
    "Predict sales",
    "percentile sales",
    "Why did sales drop?",
    "Total sales and average",
    "Total unknownMetric",
    "Top 99 regions by sales",
    "Delete rows",
    "Sales by missing",
  ])
    assert.ok(interpret(q, cols).message, q);
});
test("untrusted plans and labels cannot supply SQL", () => {
  for (const bad of [
    { op: "execute" },
    { metric: "0" },
    { sql: "test" },
    { group: 10 },
    { limit: 1000 },
    { limit: -2 },
    { op: "avg", metric: 1 },
    { period: "day" },
    { filter: 4, value: {} },
    { order: "ASC" },
  ])
    assert.throws(() => compile({ ...initial, ...bad }, cols));
  const { sql, args } = compile(
    { ...initial, filter: 1, value: "O'Brien" },
    cols,
  );
  assert.equal(sql.includes("O'Brien"), false);
  assert.deepEqual(args, ["O'Brien"]);
});
