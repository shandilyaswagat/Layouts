import test from "node:test";
import assert from "node:assert/strict";
import { profile, check, aggregate, valid } from "../schema.ts";
test("profile and validate columns", () => {
  const p = profile({
    data: [
      ["Code", "Amount", "When"],
      ["001", "1,200", "2024-02-29"],
      ["002", null, new Date("2024-03-01")],
    ],
  });
  assert.deepEqual(
    p.columns.map((c) => c.type),
    ["Text", "Number", "Date"],
  );
  assert.equal(check(p.rows, p.columns)[1].missing, 1);
  assert.equal(valid("2025-02-29", "Date"), false);
  assert.equal(valid("2x", "Number"), false);
  assert.throws(() =>
    profile({
      data: [
        ["A", "a"],
        ["v", "x"],
      ],
    }),
  );
  assert.throws(() => profile({ data: [["A"], ["a", "x"]] }));
  assert.throws(() => aggregate({ group: 0, columns: p.columns, op: "other" }));
});
