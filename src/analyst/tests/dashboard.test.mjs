import { test } from "node:test";
import assert from "node:assert/strict";
import { select, metrics, series, regions, orders } from "../data.ts";
test("Unique order IDs", () =>
  assert.equal(new Set(orders.map((o) => o.id)).size, orders.length));
for (const year of [2025, 2026])
  test("Cross-check all 65 filter combinations for " + year, () => {
    for (let month = -1; month < 12; month++)
      for (const region of ["", ...regions]) {
        const rows = select(month, region, year);
        const expected = orders.filter((o) => {
          const date = new Date(o.date);
          return (
            date.getUTCFullYear() === year &&
            (month < 0 || date.getUTCMonth() === month) &&
            (!region || o.region === region)
          );
        });
        assert.deepEqual(rows, expected);
        const amount = expected.reduce((s, o) => s + o.cents, 0);
        assert.deepEqual(metrics(rows), [
          amount,
          expected.length,
          amount / (expected.length || 1),
        ]);
        const points = series(rows, month);
        assert.equal(
          points.reduce((s, p) => s + p[0], 0),
          amount,
        );
        assert.equal(
          points.reduce((s, p) => s + p[1], 0),
          expected.length,
        );
        assert.equal(
          regions.reduce(
            (s, r) => s + metrics(rows.filter((o) => o.region === r))[0],
            0,
          ),
          amount,
        );
      }
  });
