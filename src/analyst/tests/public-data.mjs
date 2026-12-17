// Optional, offline after the three public downloads described in QA.md.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import Papa from "papaparse";
import { unzipSync } from "fflate";
import { profile, check } from "../schema.ts";
import { recommend } from "../insights.ts";
import { interpret } from "../analyst.ts";

const dir = process.argv[2];
assert.ok(
  dir,
  "Pass a directory containing penguins.csv, diamonds.csv and bikes.zip",
);
function load(name, hash) {
  const bytes = readFileSync(join(dir, name));
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    hash,
    "Source changed: " + name,
  );
  return bytes;
}
function read(bytes) {
  const parsed = Papa.parse(new TextDecoder().decode(bytes), {
    skipEmptyLines: "greedy",
  });
  assert.deepEqual(parsed.errors, []);
  return parsed.data;
}
function verify(data, count, metric, op, expected, missing = 0) {
  const { columns, rows } = profile({ sheet: "CSV", data });
  const plan = recommend(columns, rows).cards[0].plan;
  assert.equal(rows.length, count);
  assert.equal(columns[plan.metric].name, metric);
  assert.equal(plan.op, op);
  assert.equal(check(rows, columns)[plan.metric].missing, missing);
  const values = rows
    .map((row) => row[plan.metric])
    .filter((v) => v && v !== "NA")
    .map(Number);
  const total = values.reduce((a, b) => a + b, 0);
  assert.equal(op === "avg" ? total / values.length : total, expected);
  console.log(metric, count, op, expected);
  return { rows, columns };
}
const penguins = read(
  load(
    "penguins.csv",
    "f204db2c753b0937caac3cb35258562c14f073e4bbc76be24b4c51ce22767a93",
  ),
);
verify(penguins, 344, "body_mass_g", "avg", 1437000 / 342, 2);
const bikes = unzipSync(
  load(
    "bikes.zip",
    "b70182d0d0508e9abbb79306ce5c0cec34869000f8220175ac83d11dbe845401",
  ),
);
for (const [sheet, count] of [
  ["day.csv", 731],
  ["hour.csv", 17379],
]) {
  const { columns } = verify(read(bikes[sheet]), count, "cnt", "sum", 3292679);
  assert.equal(interpret("Total cnt by month", columns).plan.period, "month");
}
const diamonds = read(
  load(
    "diamonds.csv",
    "9574730b03aba241d899c4a97511c5061b19358fab89510774fb6c24168345c4",
  ),
);
const { rows, columns } = verify(
  diamonds,
  53940,
  "price",
  "avg",
  212135217 / 53940,
);
const plan = interpret("Median price where cut = Ideal", columns).plan;
assert.equal(plan.op, "median");
const prices = rows
  .filter((r) => r[plan.filter] === plan.value)
  .map((r) => Number(r[plan.metric]))
  .sort((a, b) => a - b);
assert.equal(prices.length, 21551);
assert.equal(prices[10775], 1810);
verify(
  [...diamonds, ...diamonds.slice(1, 46061)],
  100000,
  "price",
  "avg",
  408180578 / 100000,
);
