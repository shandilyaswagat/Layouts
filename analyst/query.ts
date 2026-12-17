import { compile, type Plan, type Answer } from "./analyst.ts";
import * as duckdb from "@duckdb/duckdb-wasm";
import {
  missingTokens,
  aggregate,
  type Config,
  type Column,
} from "./schema.ts";
import Papa from "papaparse";
export async function connect(
  rows: string[][],
  columns: Column[],
  signal: AbortSignal,
) {
  const response = await fetch(import.meta.env.BASE_URL + "engine.bin", {
    signal,
  });
  if (!response.ok || !response.body)
    throw Error("Could not load the local engine.");
  const wasm = await new Response(
    response.body.pipeThrough(new DecompressionStream("gzip")),
  ).blob();
  const url = URL.createObjectURL(
    new Blob([wasm], { type: "application/wasm" }),
  );
  const worker = new Worker(import.meta.env.BASE_URL + "engine.js");
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  const dispose = () => {
    worker.terminate();
    URL.revokeObjectURL(url);
  };
  signal.addEventListener("abort", dispose, { once: true });
  try {
    signal.throwIfAborted();
    await db.instantiate(url);
    const con = await db.connect();
    await db.registerFileText(
      "local.csv",
      Papa.unparse(rows, { quotes: true, newline: "\n" }),
    );
    const fields = columns.map((_, i) => "'c" + i + "':'VARCHAR'").join(",");
    const missing = [...missingTokens, ""].map((v) => "'" + v + "'").join(",");
    const cast = columns.map(({ type }, i) => {
      const c = "c" + i;
      const typed =
        "CASE WHEN upper(" +
        c +
        ") IN (" +
        missing +
        ") THEN NULL ELSE " +
        c +
        " END";
      const v =
        type === "Number"
          ? "CAST(replace(" + typed + ", ',', '') AS DOUBLE)"
          : type === "Date"
            ? "CAST(" + typed + " AS DATE)"
            : c;
      return v + " AS " + c;
    });
    await con.query(
      "CREATE TEMP TABLE records AS SELECT " +
        cast.join(",") +
        " FROM read_csv('local.csv', auto_detect=false, header=false, delim=',', quote='\"', escape='\"', columns={" +
        fields +
        "})",
    );
    await db.dropFile("local.csv");
    const explore = async (config: Config) => {
      const table = await con.query(aggregate(config));
      return table.toArray().map((row) => ({
        label:
          row.label == null
            ? "(Missing)"
            : config.columns[config.group].type === "Date"
              ? new Date(Number(row.label)).toISOString().slice(0, 10)
              : String(row.label),
        amount: row.amount == null ? null : Number(row.amount),
      }));
    };
    async function ask(
      plan: Plan,
      filters: import("./analyst.ts").Filter[] = [],
    ): Promise<Answer[]> {
      const { sql, args } = compile(plan, columns, filters);
      const statement = await con.prepare(sql);
      try {
        const result = await statement.query(...args);
        return result.toArray().map((row) => ({
          label: row.label ?? "(Missing)",
          amount: row.amount == null ? null : Number(row.amount),
          rows: Number(row.matched),
        }));
      } finally {
        await statement.close();
      }
    }
    return Object.assign(explore, { ask });
  } catch (e) {
    dispose();
    throw e;
  }
}
