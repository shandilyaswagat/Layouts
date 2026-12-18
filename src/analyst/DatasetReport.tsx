import { useMemo, useState, useLayoutEffect, type ReactNode } from "react";
import {
  Database,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
} from "lucide-react";
import {
  distribution,
  fieldLabel,
  type Dataset,
  type DatasetView,
} from "./dataset";
import type { Column } from "./schema";
import type { ExportSetter } from "./Board";
import { download } from "./download";

const fmt = (n: number) => n.toLocaleString("en-US");

export function RowsTable({
  columns,
  rows,
  onExport,
  file,
}: {
  columns: Column[];
  rows: string[][];
  onExport?: ExportSetter;
  file?: string;
}) {
  const [query, search] = useState(""),
    [offset, page] = useState(0);
  const filtered = useMemo(() => {
    const needle = query.toLowerCase();
    return needle
      ? rows.filter((r) => r.some((x) => x.toLowerCase().includes(needle)))
      : rows;
  }, [rows, query]);
  useLayoutEffect(() => {
    if (!onExport) return;
    onExport(
      () => () =>
        download(file || "Rows", [columns.map((c) => c.name), ...filtered]),
    );
    return () => onExport(null);
  }, [columns, filtered, file, onExport]);
  return (
    <article>
      <div className="heading">
        <h2 className="flex gap-2 items-center">
          <Database />
          All source rows
        </h2>
        <input
          className="btn"
          aria-label="Search source rows"
          placeholder="Search rows…"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            page(0);
          }}
        />
      </div>
      <div className="gridScroll">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.name} title={c.name}>
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!filtered.length && (
              <tr>
                <td colSpan={columns.length}>No rows match your search.</td>
              </tr>
            )}
            {filtered.slice(offset, offset + 12).map((r, i) => (
              <tr key={i}>
                {r.map((x, j) => (
                  <td key={j} title={x}>
                    {x || "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <footer>
        {filtered.length
          ? fmt(offset + 1) +
            "–" +
            fmt(Math.min(offset + 12, filtered.length)) +
            " of " +
            fmt(filtered.length)
          : "0 rows"}
        <button
          className="btn ml-auto"
          aria-label="Previous rows"
          disabled={!offset}
          onClick={() => page(offset - 12)}
        >
          <ChevronLeft />
        </button>
        <button
          className="btn"
          aria-label="Next rows"
          disabled={offset + 12 >= filtered.length}
          onClick={() => page(offset + 12)}
        >
          <ChevronRight />
        </button>
      </footer>
    </article>
  );
}

export function DatasetReport({
  dataset,
  view,
  selectView,
  toggle,
  setExport,
}: {
  dataset: Dataset;
  view: DatasetView;
  selectView: (value: DatasetView) => void;
  toggle: ReactNode;
  setExport: ExportSetter;
}) {
  const { file, sheet, columns, rows } = dataset;
  const profile = useMemo(
    () => (view === "rows" ? null : distribution(dataset, view)),
    [dataset, view],
  );
  const peak = Math.max(1, ...(profile?.bars.map(([, n]) => n) ?? []));
  const name = file.replace(/\.(csv|xlsx)$/i, "");
  useLayoutEffect(() => {
    if (!profile || view === "rows") return;
    setExport(
      () => () =>
        download(name + "-" + columns[view].name, [
          [columns[view].name, "Rows"],
          ...profile.bars.map(([label, n]) => [label, String(n)]),
        ]),
    );
    return () => setExport(null);
  }, [profile, view, name, columns, setExport]);
  return (
    <div className="personal dataset-report">
      <section>
        <div className="heading">
          <div className="report-title min-w-0">
            {toggle}
            <div className="min-w-0">
              <h1>
                {view === "rows" ? "All rows" : fieldLabel(columns[view].name)}
              </h1>
              <div className="subtitle">
                <FileSpreadsheet />
                <span className="truncate">
                  {file}
                  {sheet && " · " + sheet}
                </span>
              </div>
            </div>
          </div>
          {view !== "rows" && (
            <label className="field-picker">
              Field
              <select
                value={view}
                onChange={(e) => selectView(Number(e.target.value))}
              >
                {columns.map((col, i) => (
                  <option key={i} value={i}>
                    {col.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {profile ? (
          <>
            <div className="metrics">
              {[
                ["Rows", rows.length],
                ["Distinct values", profile.distinct],
                ["Missing", profile.missing],
              ].map(([label, n]) => (
                <article key={label}>
                  <div className="metricTitle">{label}</div>
                  <strong>{fmt(Number(n))}</strong>
                </article>
              ))}
            </div>
            <article>
              <h2>{profile.title}</h2>
              <p className="quiet">
                {fmt(rows.length - profile.missing - profile.invalid)} valid
                rows
                {profile.invalid > 0 &&
                  " · " + fmt(profile.invalid) + " invalid"}
                {profile.bars.length === 12 &&
                  profile.distinct > 12 &&
                  profile.title === "Most frequent values" &&
                  " · Top 12"}
              </p>
              <div className="ranked-bars">
                {profile.bars.map(([label, count], i) => (
                  <div className="barRow" key={i}>
                    <span title={label}>{label}</span>
                    <div>
                      <i
                        style={{
                          width: (count / peak) * 100 + "%",
                          background: "var(--accent)",
                        }}
                      />
                    </div>
                    <b>{fmt(count)}</b>
                  </div>
                ))}
              </div>
            </article>
          </>
        ) : (
          <RowsTable
            columns={columns}
            rows={rows}
            file={name}
            onExport={setExport}
          />
        )}
      </section>
    </div>
  );
}
