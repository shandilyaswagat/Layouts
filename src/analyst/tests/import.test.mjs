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

test("measurement markers are missing and text categories stay intact", () => {
  const p = profile({
    data: [
      ["mass", "region", "when"],
      ["25", "NA", "2026-02-01"],
      ["NA", "EU", "N/A"],
      ["NaN", "APAC", ""],
    ],
  });
  assert.deepEqual(
    p.columns.map((c) => c.type),
    ["Number", "Text", "Date"],
  );
  assert.deepEqual(
    check(p.rows, p.columns).map((c) => c.missing),
    [2, 0, 2],
  );
  assert.equal(p.rows[1][0], "NA");
  assert.equal(valid("Nonsense", "Number"), false);
});
test("cell, row and column limits reject oversized datasets", () => {
  for (const [width, height] of [
    [101, 1],
    [2, 100001],
    [11, 100000],
  ]) {
    const row = Array(width).fill("1");
    assert.throws(
      () => profile({ data: Array(height + 1).fill(row) }),
      /one million/,
    );
  }
});
