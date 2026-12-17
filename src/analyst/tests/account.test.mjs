import test from "node:test";
import assert from "node:assert/strict";
import { settings, accountStorage } from "../storage.ts";
import { createClient } from "@supabase/supabase-js";

const config = {
  name: "Store",
  sheet: "Orders",
  columns: [{ name: "Amount", type: "Number", sample: "PRIVATE" }],
  rows: [["PRIVATE"]],
  group: 0,
  measure: 0,
  op: "sum",
  dashboard: [
    {
      style: "Bar",
      width: 3,
      name: "Sales",
      plan: {
        filter: 0,
        value: "PRIVATE",
        op: "sum",
        metric: 0,
        group: -1,
        period: "none",
        limit: 10,
        order: "high",
      },
      prompt: "PRIVATE",
    },
  ],
};
test("cloud saves omit data, samples, prompts and filter values", () => {
  const saved = settings(config);
  assert.equal(JSON.stringify(saved).includes("PRIVATE"), false);
  assert.equal(saved.dashboard[0].plan.filter, -1);
  assert.equal(saved.dashboard[0].name, "Sales");
});
test("account storage scopes reads and writes and detects inaccessible records", async () => {
  const calls = [];
  const client = createClient("https://example.invalid", "publishable", {
    global: {
      fetch: async (url, init) => {
        calls.push({ url: String(url), body: init.body });
        return Response.json(
          init.method === "GET"
            ? []
            : init.method === "DELETE"
              ? { message: "Denied" }
              : { id: "one" },
          { status: init.method === "DELETE" ? 403 : 200 },
        );
      },
    },
  });
  const store = await accountStorage(client, "alice");
  assert.deepEqual(store.items, []);
  assert.equal(await store.add(config), "one");
  await store.update("one", config);
  await assert.rejects(store.remove("one"));
  assert.equal(JSON.parse(calls[1].body).owner, "alice");
  for (const i of [0, 2, 3]) assert.match(calls[i].url, /owner=eq.alice/);
  assert.ok(!JSON.stringify(calls).includes("PRIVATE"));
});
