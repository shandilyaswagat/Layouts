import { csv } from "./dashboard.ts";
import type { Answer } from "./analyst.ts";
export function download(name: string, table: string[][]) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff", csv(table)], { type: "text/csv;charset=utf-8" }),
  );
  link.download = (name.replace(/[^\w .-]/g, "_") || "Dashboard") + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

export function downloadResult(title: string, rows: Answer[]) {
  download(title, [
    ["Group", "Value", "Rows"],
    ...rows.map((r) => [r.label, String(r.amount ?? ""), String(r.rows)]),
  ]);
}
