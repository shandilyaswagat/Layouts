import test from "node:test";
import assert from "node:assert/strict";
import { compile, initial, interpret } from "../analyst.ts";
import { recommend, insight } from "../insights.ts";
import { askGroq } from "../groq.ts";
import handler from "../../../api/analyst.js";

const cols = ["Order ID", "Customer", "Region", "Sales", "Date"].map(
  (name, i) => ({
    name,
    type: i === 0 || i === 3 ? "Number" : i === 4 ? "Date" : "Text",
  }),
);
const rows = [
  ["10", "Alice", "East", "10", "2026-01-02"],
  ["11", "Bob", "East", "20", "2026-01-03"],
  ["12", "Carol", "West", "60", "2026-02-02"],
];
test("recommendations avoid IDs, unique labels, single months and additive rates", () => {
  const profile = recommend(cols, rows);
  assert.equal(profile.metric, 3);
  assert.equal(profile.group, 2);
  assert.deepEqual(
    profile.charts.map((c) => c.item.style),
    ["Line", "Bar"],
  );
  assert.equal(recommend(cols, rows.slice(0, 2)).charts.length, 0);
  assert.equal(
    recommend([{ name: "Rate", type: "Number" }], rows).cards[0].plan.op,
    "avg",
  );
  assert.equal(recommend(cols.slice(0, 1), rows).cards[0].plan.op, "count");
});
test("local comparisons, median and trends retain follow-up context", () => {
  const p = interpret("Compare sales across regions", cols).plan;
  assert.equal(p.group, 2);
  assert.equal(p.op, "sum");
  const next = interpret("Now show the median", cols, p).plan;
  assert.equal(next.group, 2);
  assert.match(compile(next, cols).sql, /MEDIAN\(c3\)/);
  assert.equal(
    interpret("How did sales change over time?", cols).plan.period,
    "month",
  );
  assert.equal(interpret("Median order value", cols).plan.op, "median");
  assert.equal(
    interpret("Show me the trend in sales", cols).plan.period,
    "month",
  );
});
test("summaries use displayed periods, handle ties and avoid dividing by zero", () => {
  const p = { ...initial, group: 4, period: "month" };
  const points = [
    { label: "Jan", amount: 20 },
    { label: "Feb", amount: 30 },
    { label: "Mar", amount: 15 },
  ];
  assert.match(insight(p, points, String), /fell 25%.*30 in Feb/);
  points[0].amount = 0;
  assert.match(insight(p, points, String), /rose 15\./);
  assert.match(
    insight({ ...p, period: "none" }, points.slice(1), String),
    /leads Mar by 15/,
  );
  points[1].amount = 15;
  assert.match(
    insight({ ...p, period: "none" }, points.slice(1), String),
    /tied/,
  );
});
const fakeKey = "gsk_" + "x".repeat(25);
test("Groq accepts only validated plans, strips prior values and handles quota errors", async (t) => {
  const prior = { ...initial, filter: 2, value: "Private" };
  const send = () =>
    askGroq(
      fakeKey,
      "Now by region",
      cols,
      prior,
      new AbortController().signal,
    );
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      supported: true,
      ...initial,
      group: 2,
      filter: -2,
    }),
  );
  assert.equal((await send()).plan.value, "Private");
  const [url, options] = mock.mock.calls[0].arguments;
  assert.equal(url, "/api/analyst");
  assert.ok(
    !options.body.includes("Private") && !options.body.includes(fakeKey),
  );
  mock.mock.mockImplementation(async () =>
    Response.json({ supported: true, ...initial, sql: "SELECT *" }),
  );
  assert.ok((await send()).message);
  mock.mock.mockImplementation(async () =>
    Response.json({
      supported: true,
      ...initial,
      filter: 2,
      value: "Invented",
    }),
  );
  assert.ok((await send()).message);
  mock.mock.mockImplementation(async () => new Response(null, { status: 429 }));
  assert.match((await send()).message, /rate limit/);
});
test("proxy forwards only schema, question and limited context to a fixed endpoint", async (t) => {
  const req = {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: {
      question: "Sales",
      columns: cols,
      rows,
      prior: { ...initial, value: "Private" },
    },
  };
  const res = {
    setHeader() {},
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      this.data = data;
    },
  };
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      choices: [
        {
          message: { content: JSON.stringify({ supported: true, ...initial }) },
        },
      ],
    }),
  );
  await handler(req, res);
  assert.equal(res.code, 401);
  assert.equal(mock.mock.calls.length, 0);
  req.headers.authorization = "Bearer " + fakeKey;
  await handler(req, res);
  assert.equal(res.code, 200);
  const [url, options] = mock.mock.calls[0].arguments;
  assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(options.headers.Authorization, req.headers.authorization);
  assert.doesNotMatch(options.body, /Alice|Private|gsk_/);
  assert.equal(
    JSON.parse(options.body).response_format.json_schema.strict,
    true,
  );
  mock.mock.mockImplementation(
    async () => new Response(fakeKey, { status: 401 }),
  );
  await handler(req, res);
  assert.equal(res.code, 401);
  assert.ok(!JSON.stringify(res.data).includes(fakeKey));
});

test("real-world measure names outrank row indices and dimensions", () => {
  const plan = (names) =>
    recommend(
      names.map((name) => ({ name, type: "Number" })),
      [["1", "2", "3"]],
    ).cards[0].plan;
  assert.equal(plan(["instant", "season", "cnt"]).metric, 2);
  for (const measure of ["body_mass_g", "price"]) {
    const p = plan(["x", "y", measure]);
    assert.equal(p.metric, 2);
    assert.equal(p.op, "avg");
  }
});
