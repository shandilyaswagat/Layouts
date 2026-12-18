import { formatValue } from "./format";
import { validate } from "./analyst.ts";
import { RowsTable } from "./DatasetReport";
import type { Dataset } from "./dataset";
import { useContext, useLayoutEffect, type ReactNode } from "react";
import { Account } from "../lib/account";
import { recommend } from "./insights";
import { Board, type ExportSetter } from "./Board";
import { select } from "./data";
import { useState, useEffect, useRef, useMemo, type ChangeEvent } from "react";
import {
  FileSpreadsheet,
  CloudUpload,
  LockKeyhole,
  Trash2,
  Bookmark,
  ChartColumn,
  X,
  Check,
  LoaderCircle,
  FilePlus2,
} from "lucide-react";
import {
  check,
  type Item,
  type Column,
  type Config,
  type Kind,
} from "./schema.ts";
import { client } from "../lib/account";
import {
  accountStorage,
  browserStorage,
  type LayoutStorage,
} from "./storage.ts";
import type { connect } from "./query.ts";
import "./workspace.css";

type Preview = {
  labels: string[];
  index: number;
  columns: Column[];
  rows: string[][];
  error?: string;
};
type Result = { label: string; amount: number | null };
const fmt = (v: number) =>
  v.toLocaleString("en-US", { maximumFractionDigits: 4 });
const operations: Record<string, string> = {
  count: "Row count",
  sum: "Sum",
  avg: "Average",
  min: "Minimum",
  max: "Maximum",
};
const empty: Config = {
  columns: [],
  name: "",
  group: 0,
  measure: -1,
  op: "count",
  sheet: "",
};
export function Workspace({
  library,
  studio,
  setDataset,
  toggle,
  setExportBoard,
}: {
  library: boolean;
  studio: boolean;
  setDataset: (dataset: Dataset | null) => void;
  toggle: ReactNode;
  setExportBoard: ExportSetter;
}) {
  const user = useContext(Account);
  const [dashboardId, setDashboardId] = useState("");
  const [storage, setStorage] = useState<LayoutStorage>(),
    [problem, report] = useState(""),
    [file, setFile] = useState(""),
    [data, preview] = useState<Preview>(),
    [busy, setBusy] = useState(""),
    [error, warn] = useState("");
  const [config, configure] = useState(empty),
    [saved, reopen] = useState<Item>(),
    [active, activate] = useState(false),
    [result, show] = useState<Result[]>([]);
  const [saving, save] = useState(false),
    [remove, confirm] = useState<Item>(),
    [pending, wait] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    reader = useRef<Worker | null>(null);
  const [run, setRun] = useState<Awaited<ReturnType<typeof connect>>>();
  const { columns, op, measure, group } = config;
  const stats = useMemo(
    () => data?.rows && check(data.rows, columns),
    [data, columns],
  );
  const issues = stats?.reduce((n, c) => n + c.invalid, 0) ?? 0;
  const numbers = columns
    .map((c, i) => (c.type === "Number" ? i : -1))
    .filter((i) => i >= 0);
  useLayoutEffect(() => {
    setDataset(
      file && !config.demo && data?.rows && columns.length
        ? {
            file,
            sheet: /\.xlsx$/i.test(file) ? data.labels[data.index] : "",
            columns,
            rows: data.rows,
          }
        : null,
    );
  }, [file, config.demo, data, columns, setDataset]);
  const max = Math.max(0, ...result.map((x) => Math.abs(x.amount || 0))) || 1;
  useEffect(() => {
    const owner = user?.id;
    (owner && client ? accountStorage(client, owner) : browserStorage())
      .then(setStorage)
      .catch(() =>
        report(
          owner
            ? "Could not load your Layoutss dashboards. Try reloading the page."
            : "Could not open browser storage. You can still analyze files locally.",
        ),
      );
    return () => reader.current?.terminate();
  }, [user?.id]);
  useEffect(() => {
    if (!active || !data?.rows) return;
    const controller = new AbortController();
    setBusy("Starting DuckDB in this browser…");
    import("./query.ts")
      .then((m) => m.connect(data.rows, columns, controller.signal))
      .then((fn) => {
        if (!controller.signal.aborted) setRun(() => fn);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          warn(
            "Could not start the local query engine. Check your connection or try a smaller file.",
          );
          setBusy("");
          activate(false);
          if (location.hash === "#studio") location.hash = "data";
        }
      });
    return () => controller.abort();
  }, [active, data, columns]);
  useEffect(() => {
    if (!run || !active) return;
    let current = true;
    setBusy("Calculating…");
    show([]);
    warn("");
    run(config)
      .then((list) => {
        if (current) show(list);
      })
      .catch(() => {
        if (current) warn("Query failed. Check field types and retry.");
      })
      .finally(() => {
        if (current) setBusy("");
      });
    return () => {
      current = false;
    };
  }, [run, active, op, measure, group]);
  const draft = useRef<Config>();
  const revision = useRef(0);
  function reset(item?: Item) {
    draft.current = undefined;
    revision.current++;
    confirm(undefined);
    reader.current?.terminate();
    reader.current = null;
    setFile("");
    preview(undefined);
    reopen(item);
    setDashboardId(item?.config.dashboard ? item.id : "");
    configure(item?.config || empty);
    activate(false);
    show([]);
    setRun(undefined);
    warn("");
    setBusy("");
    save(false);
  }
  function read(source?: File, index: number | string = 0) {
    if (source) {
      reset(active ? undefined : saved);
      setFile(source.name);
      reader.current = new Worker(
        new URL("./reader.worker.ts", import.meta.url),
        { type: "module" },
      );
    }
    if (!reader.current) return;
    const worker = reader.current;
    setBusy("Reading spreadsheet…");
    preview(undefined);
    warn("");
    const timer = setTimeout(() => {
      if (reader.current !== worker) return;
      worker.terminate();
      setBusy("");
      warn("Reading took too long. Try a smaller file.");
    }, 30000);
    worker.onerror = () => {
      clearTimeout(timer);
      setBusy("");
      warn("Could not read the file. Try a UTF-8 CSV or XLSX workbook.");
    };
    worker.onmessage = ({ data: d }: { data: Preview }) => {
      clearTimeout(timer);
      setBusy("");
      if (d.labels) preview(d);
      if (d.error) {
        warn(d.error);
        return;
      }
      if (saved && !active) {
        if (
          JSON.stringify(saved.config.columns.map((c) => c.name)) !==
          JSON.stringify(d.columns.map((c) => c.name))
        ) {
          preview(undefined);
          warn(
            "Columns do not match the saved view. Check their names and order.",
          );
          return;
        }
        configure(saved.config);
      } else {
        const rec = recommend(d.columns, d.rows);
        const { metric, op } = rec.cards[0].plan;
        configure({
          name: "",
          columns: d.columns,
          group:
            rec.group ??
            Math.max(
              0,
              d.columns.findIndex((c) => c.type === "Date"),
            ),
          measure: metric,
          op,
          sheet: d.labels[d.index],
        });
      }
    };
    worker.postMessage({ file: source, index });
  }
  function demo(item?: Item) {
    reset(item);
    const columns: Column[] = [
      { name: "Sales", type: "Number" },
      { name: "Region", type: "Text" },
      { name: "Product", type: "Text" },
      { name: "Customer", type: "Text" },
      { name: "Date", type: "Date" },
      { name: "Order ID", type: "Text" },
    ];
    const rows = select(-1, "").map((r) => [
      (r.cents / 100).toFixed(2),
      r.region,
      r.product,
      r.customer,
      r.date,
      String(r.id),
    ]);
    setFile("Sample Store · 2026");
    preview({ labels: ["Orders"], index: 0, rows, columns });
    configure(
      item?.config ?? {
        name: "",
        columns,
        group: 1,
        measure: 0,
        op: "sum",
        sheet: "Orders",
        demo: true,
      },
    );
    activate(true);
    if (item) location.hash = "studio";
  }
  useEffect(() => {
    // Run only when entering the builder. Edits and type changes must not restart it.
    if (!studio || active) return;
    if (!file && !saved) demo();
    else if (data?.rows && !issues && !data.error) activate(true);
    else location.hash = "data";
  }, [studio]);
  async function saveBoard(next: Config) {
    if (!storage?.add) throw Error("Storage unavailable");
    const started = revision.current;
    let id = dashboardId;
    if (id) await storage.update(id, next);
    else id = await storage.add(next);
    setStorage(
      (current) =>
        current && {
          ...current,
          items: [
            { id, config: next },
            ...current.items.filter((item) => item.id !== id),
          ],
        },
    );
    if (started !== revision.current) return;
    setDashboardId(id);
    configure(next);
  }
  function upload(f?: File) {
    if (f) read(f, active ? 0 : (saved?.config.sheet ?? 0));
  }
  function edit(i: number, t: Kind) {
    const next = columns.map((c, j) => (i === j ? { ...c, type: t } : c));
    const compatible = config.dashboard?.filter(({ plan }) => {
      try {
        validate(plan, next);
        return true;
      } catch {
        return false;
      }
    });
    if (
      compatible?.length !== config.dashboard?.length &&
      !window.confirm(
        "This change removes incompatible cards from the draft. Continue?",
      )
    )
      return;
    const m =
      next[measure]?.type === "Number"
        ? measure
        : next.findLastIndex((c) => c.type === "Number");
    configure({
      ...config,
      dashboard: compatible?.length ? compatible : undefined,
      columns: next,
      measure: m,
      op: m < 0 ? "count" : op,
    });
  }
  async function commit() {
    if (!storage?.add || !config.name.trim()) return;
    wait(true);
    warn("");
    try {
      const view = { ...config, dashboard: undefined };
      const id = await storage.add(view);
      setStorage({
        ...storage,
        items: [{ id, config: view }, ...storage.items],
      });
      save(false);
    } catch {
      warn("Could not save this view. Please retry.");
    } finally {
      wait(false);
    }
  }
  async function erase() {
    if (!storage?.remove || !remove) return;
    wait(true);
    try {
      await storage.remove(remove.id);
      setStorage({
        ...storage,
        items: storage.items.filter((x) => x.id !== remove.id),
      });
      if (dashboardId === remove.id) setDashboardId("");
      if (saved?.id === remove.id) {
        if (data) reopen(undefined);
        else reset();
      }
      confirm(undefined);
    } catch {
      warn("Could not delete this view. Try again.");
    } finally {
      wait(false);
    }
  }
  const parked = active && !studio;
  const missing = stats?.reduce((n, c) => n + c.missing, 0) ?? 0;
  const name =
    op === "count" ? "Rows" : operations[op] + " of " + columns[measure]?.name;
  return (
    <div className="personal">
      <section>
        <input
          ref={input}
          type="file"
          hidden
          accept=".csv,.xlsx"
          aria-label="Spreadsheet file"
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="heading">
          <div className="report-title min-w-0">
            {toggle}
            <div className="min-w-0">
              <h1>
                {library
                  ? "Saved dashboards"
                  : studio
                    ? "Build dashboard"
                    : "Import file"}
              </h1>
              <div className="subtitle">
                {!library && file && !parked ? (
                  <>
                    <FileSpreadsheet />
                    <span className="truncate" title={file}>
                      {file}
                    </span>
                  </>
                ) : (
                  <>
                    <LockKeyhole />
                    {!library && saved && !parked
                      ? "Reconnect " + saved.config.name
                      : "Your spreadsheet stays in this browser."}
                  </>
                )}
              </div>
            </div>
          </div>
          {!library && !parked && (file || saved) && (
            <button
              className="btn close-workspace"
              aria-label={config.demo ? "Close dashboard" : "Close file"}
              onClick={() => {
                reset();
                if (studio) location.hash = "data";
                window.scrollTo(0, 0);
              }}
            >
              <X />
              <span>{config.demo ? "Close dashboard" : "Close file"}</span>
            </button>
          )}
        </div>
        {problem && <p role="alert">{problem}</p>}
        {error && <p role="alert">{error}</p>}
        {busy && (
          <div className="inline-flex items-center gap-2">
            <LoaderCircle className="animate-spin" />
            {busy}
          </div>
        )}
        {(library || !data || parked) && !busy && (
          <>
            {parked && (
              <p className="draft-note">
                Choose Build dashboard to resume. Opening another file or saved
                view replaces this draft.
              </p>
            )}
            {!library && (
              <button
                className="dropzone"
                onClick={() => input.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  upload(e.dataTransfer.files[0]);
                }}
              >
                <span>
                  <CloudUpload />
                </span>
                <h2>
                  {saved && !parked
                    ? "Select the original spreadsheet"
                    : "Drop a spreadsheet here"}
                </h2>
                <p>
                  {saved && !parked
                    ? "Match the saved column names and sheet to restore this view."
                    : "CSV or Excel (.xlsx) · Up to 10 MB"}
                </p>
                <b className="btn dark">
                  <FilePlus2 />
                  Choose file
                </b>
              </button>
            )}
            <article>
              <h2 className="flex items-center gap-2">
                <Bookmark />
                {library
                  ? user
                    ? "Your Layoutss account"
                    : "This browser"
                  : "Saved dashboards and views"}
              </h2>
              {!storage && !problem && (
                <p role="status">Loading saved dashboards…</p>
              )}
              {storage?.items.length === 0 && (
                <p className="quiet">
                  {user
                    ? "Save a dashboard to your Layoutss account to see it here."
                    : "No saves yet. Save a dashboard to see it here. Guest saves are visible to anyone using this browser profile."}
                </p>
              )}
              {storage?.items.map((item) => (
                <div key={item.id} className="savedRow">
                  <button
                    className="flex items-center gap-3 min-w-0"
                    onClick={() => {
                      if (item.config.demo) demo(item);
                      else {
                        reset(item);
                        location.hash = "data";
                      }
                    }}
                  >
                    <FileSpreadsheet />
                    <span className="truncate">{item.config.name}</span>
                  </button>
                  <span className="ml-auto">
                    {item.config.dashboard
                      ? item.config.dashboard.length + " cards"
                      : item.config.columns.length + " columns"}
                  </span>
                  <button
                    aria-label={"Delete " + item.config.name}
                    onClick={() => confirm(item)}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              {remove && (
                <div className="controls">
                  Delete {remove.config.name}?
                  <button className="btn" onClick={() => confirm(undefined)}>
                    Cancel
                  </button>
                  <button
                    disabled={pending}
                    className="btn dark"
                    onClick={erase}
                  >
                    Delete
                  </button>
                </div>
              )}
            </article>
          </>
        )}
        {!library && data && !active && (
          <article>
            <div className="heading">
              <h2 className="truncate">
                <FileSpreadsheet className="inline mr-2" />
                {file}
              </h2>
              {data.labels.length > 1 && !saved && (
                <label>
                  Sheet{" "}
                  <select
                    value={data.index}
                    onChange={(e) => read(undefined, +e.target.value)}
                  >
                    {data.labels.map((s, i) => (
                      <option key={i} value={i}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {stats && (
              <>
                <p className="quiet import-stats">
                  <span>{fmt(data.rows.length)} rows</span>
                  <span>{columns.length} columns</span>
                  <span>
                    {fmt(missing)} missing {missing === 1 ? "cell" : "cells"}
                  </span>
                  <span>
                    {fmt(issues)} invalid {issues === 1 ? "value" : "values"}
                  </span>
                </p>
                <div className="gridScroll">
                  <table>
                    <thead>
                      <tr>
                        {columns.map((c, i) => (
                          <th key={i}>
                            {c.name}
                            <select
                              aria-label={c.name + " type"}
                              value={c.type}
                              onChange={(e) => edit(i, e.target.value as Kind)}
                            >
                              {["Text", "Number", "Date"].map((t) => (
                                <option key={t}>{t}</option>
                              ))}
                            </select>
                            <div className={stats[i].invalid ? "bad" : ""}>
                              {stats[i].missing} missing · {stats[i].invalid}{" "}
                              invalid
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.slice(0, 6).map((r, i) => (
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
                <div className="controls">
                  <p>
                    {issues
                      ? "Resolve invalid values or choose Text. Dates use YYYY-MM-DD."
                      : "Preview of the first " +
                        Math.min(6, data.rows.length) +
                        " rows. Blanks are missing. Number and Date fields also treat NA, N/A, #N/A, null and NaN as missing."}
                  </p>
                  <button
                    disabled={!!issues}
                    className="btn dark ml-auto"
                    onClick={() => {
                      window.scrollTo(0, 0);
                      location.hash = "studio";
                    }}
                  >
                    <ChartColumn />
                    Analyze data
                  </button>
                </div>
              </>
            )}
          </article>
        )}
        {active && data && (
          <div className="dashboard-content" hidden={parked}>
            {run && (
              <Board
                draft={draft}
                config={config}
                rows={data.rows}
                engine={run}
                save={saveBoard}
                setExportBoard={setExportBoard}
              />
            )}
            <article>
              <div className="heading">
                <h2>Explore all rows</h2>
                <div className="flex gap-2 explore-actions">
                  <button
                    className="btn"
                    onClick={() => {
                      location.hash = "data";
                      revision.current++;
                      if (draft.current) configure(draft.current);
                      activate(false);
                      setRun(undefined);
                      show([]);
                      setBusy("");
                      save(false);
                      warn("");
                    }}
                  >
                    Edit types
                  </button>
                  {storage?.add && (
                    <button
                      disabled={!result.length}
                      className="btn dark"
                      onClick={() => save(true)}
                    >
                      <Bookmark />
                      Save view
                    </button>
                  )}
                </div>
              </div>
              {saving && (
                <form
                  className="controls"
                  onSubmit={(e) => {
                    e.preventDefault();
                    commit();
                  }}
                >
                  <input
                    autoFocus
                    className="btn"
                    aria-label="View name"
                    maxLength={60}
                    placeholder="View name"
                    required
                    value={config.name}
                    onChange={(e) =>
                      configure({ ...config, name: e.target.value })
                    }
                  />
                  <button
                    className="btn dark"
                    disabled={pending || !config.name.trim()}
                  >
                    <Check />
                    Save
                  </button>
                  <button type="button" onClick={() => save(false)}>
                    Cancel
                  </button>
                  <p>
                    Save the view name, sheet name, column names, types and
                    chart settings{" "}
                    {user ? "to your Layoutss account" : "in this browser"}.
                  </p>
                </form>
              )}
              <div className="controls group-controls">
                <label>
                  Group by
                  <select
                    value={group}
                    onChange={(e) =>
                      configure({ ...config, group: +e.target.value })
                    }
                  >
                    {columns.map((c, i) => (
                      <option value={i} key={i}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Calculation
                  <select
                    value={op}
                    onChange={(e) =>
                      configure({ ...config, op: e.target.value })
                    }
                  >
                    {Object.entries(operations).map(([k, v]) => (
                      <option
                        key={k}
                        value={k}
                        disabled={!numbers.length && k !== "count"}
                      >
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                {op !== "count" && (
                  <label>
                    Measure
                    <select
                      value={measure}
                      onChange={(e) =>
                        configure({ ...config, measure: +e.target.value })
                      }
                    >
                      {numbers.map((i) => (
                        <option key={i} value={i}>
                          {columns[i].name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <div className="group-summary">
                <h2>
                  {name} by {columns[group].name}
                </h2>
                <p className="quiet" role="status">
                  {!result.length ? (
                    busy || error || "Preparing results…"
                  ) : (
                    <>
                      {result.length === 10
                        ? "Top 10 groups"
                        : fmt(result.length) +
                          (result.length === 1 ? " group" : " groups")}{" "}
                      across {fmt(data.rows.length)}{" "}
                      {data.rows.length === 1 ? "row" : "rows"}
                    </>
                  )}
                </p>
                <div className="ranked-bars">
                  {result.map(({ label, amount }, i) => (
                    <div className="barRow" key={i}>
                      <span title={label}>{label}</span>
                      <div>
                        <i
                          style={{
                            width: (Math.abs(amount || 0) / max) * 100 + "%",
                            background:
                              (amount ?? 0) < 0
                                ? "var(--bad)"
                                : "var(--accent)",
                          }}
                        />
                      </div>
                      <b>
                        {formatValue(
                          amount,
                          !!config.demo && measure === 0 && op !== "count",
                        )}
                      </b>
                    </div>
                  ))}
                </div>
              </div>
            </article>
            <RowsTable columns={columns} rows={data.rows} />
          </div>
        )}
      </section>
    </div>
  );
}
