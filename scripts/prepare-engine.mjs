import { gzipSync } from "node:zlib";
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
mkdirSync("public/analyst", { recursive: true });
const src = "node_modules/@duckdb/duckdb-wasm/dist/duckdb-";
writeFileSync("public/analyst/engine.bin", gzipSync(readFileSync(src + "eh.wasm")));
copyFileSync(src + "browser-eh.worker.js", "public/analyst/engine.js");
