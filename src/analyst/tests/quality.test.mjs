import test from "node:test";
import assert from "node:assert/strict";
import { compile, initial } from "../analyst.ts";
import { pinCard, cap } from "../dashboard.ts";
import { usable } from "../storage.ts";
const columns = [
  { name: "Amount", type: "Number" },
  { name: "City", type: "Text" },
];
const plan = { ...initial, op: "median", metric: 0, group: 1 };
test("pinning preserves presentation, catches reordered duplicates and respects the card cap", () => {
  const cards = pinCard([], plan, columns, true);
  assert.equal(cards[0].style, "Table");
  assert.throws(
    () =>
      pinCard(
        cards,
        Object.fromEntries(Object.entries(plan).reverse()),
        columns,
        true,
      ),
    /already/,
  );
  assert.throws(
    () => pinCard(Array(cap).fill(cards[0]), initial, columns),
    /12 cards/,
  );
  assert.throws(
    () => pinCard([], { ...plan, filter: 1, value: "Paris" }, columns),
    /filter/,
  );
  assert.throws(() => pinCard([], { ...plan, metric: 1 }, columns));
});
test("numeric comparisons use typed parameters while text retains leading zeros", () => {
  const query = compile({ ...initial, filter: 0, value: "1,200" }, columns);
  assert.deepEqual(query.args, ["1200"]);
  assert.match(query.sql, /c0 = CAST\(\? AS DOUBLE\)/);
  assert.deepEqual(
    compile({ ...initial, filter: 1, value: "002" }, columns).args,
    ["002"],
  );
  assert.throws(() =>
    compile({ ...initial, filter: 0, value: "abc" }, columns),
  );
});
test("damaged saved cards cannot break the dashboard list", () => {
  const item = {
    id: "1",
    config: {
      name: "Sales",
      columns,
      sheet: "Sheet",
      op: "count",
      group: 1,
      measure: -1,
      dashboard: pinCard([], plan, columns),
    },
  };
  assert.ok(usable(item));
  item.config.dashboard[0].plan.metric = 7;
  assert.equal(usable(item), false);
  assert.equal(usable(null), false);
});
