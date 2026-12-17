import Papa from "papaparse";
import readExcel from "read-excel-file/web-worker";
import { unzipSync } from "fflate";
import { profile, type Sheet } from "./schema.ts";
let sheets: Sheet[] = [];
self.onmessage = async ({ data: { file, index } }) => {
  try {
    if (file) {
      if (file.size > 10 * 1024 * 1024)
        throw Error("Choose a file of 10 MB or less.");
      if (/\.csv$/i.test(file.name)) {
        const text = new TextDecoder("utf-8", { fatal: true }).decode(
          await file.arrayBuffer(),
        );
        const parsed = Papa.parse<string[]>(text, {
          skipEmptyLines: "greedy",
          delimitersToGuess: [",", ";", "\t", "|"],
        });
        if (parsed.errors.some((e) => e.code !== "UndetectableDelimiter"))
          throw Error("Check quotes and separators in your CSV.");
        sheets = [{ sheet: "CSV", data: parsed.data }];
      } else if (/\.xlsx$/i.test(file.name)) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let size = 0;
        unzipSync(bytes, {
          filter: (entry) => {
            size += entry.originalSize;
            if (size > 48000000)
              throw Error(
                "Workbook expands beyond 48 MB. Export one sheet as CSV.",
              );
            return false;
          },
        });
        sheets = await readExcel(file);
      } else throw Error("Select a CSV or XLSX file.");
    }
    const labels = sheets.map((s) => s.sheet);
    if (!labels.length) throw Error("No sheets found.");
    const n = typeof index === "string" ? labels.indexOf(index) : index;
    if (n < 0)
      throw Error("The saved sheet was not found. Choose the original file.");
    try {
      self.postMessage({ labels, index: n, ...profile(sheets[n]) });
    } catch (e) {
      self.postMessage({ labels, index: n, error: (e as Error).message });
    }
  } catch (e) {
    self.postMessage({ error: (e as Error).message || "Could not read file." });
  }
};
