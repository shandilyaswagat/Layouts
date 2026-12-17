import { recommend } from "./insights";
import { Brand, ThemeButton } from "./Identity";
import { Board } from "./Board";
import { select } from "./data";
import { Analyst } from "./AskAnalyst";
import { useState, useEffect, useRef, useMemo, type ChangeEvent } from "react";
import {
  FileSpreadsheet,
  CloudUpload,
  LockKeyhole,
  ChevronLeft,
  ChevronRight,
  Database,
  Trash2,
  Bookmark,
  ChartColumn,
  LayoutDashboard,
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
import { account, type Account } from "./account.ts";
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
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Try again.";
const empty: Config = {
  columns: [],
  name: "",
  group: 0,
  measure: -1,
  op: "count",
  sheet: "",
};
export function Workspace({ back }: { back: () => void }) {
  const [dashboardId, setDashboardId] = useState("");
  const [user, setUser] = useState<Account>(),
    [problem, report] = useState(""),
    [file, setFile] = useState(""),
    [data, preview] = useState<Preview>(),
    [busy, setBusy] = useState(""),
    [error, warn] = useState("");
  const [config, configure] = useState(empty),
    [saved, reopen] = useState<Item>(),
    [active, activate] = useState(false),
    [result, show] = useState<Result[]>([]);
  const [query, search] = useState(""),
    [offset, page] = useState(0),
    [saving, save] = useState(false),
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
  const numbers = columns
    .map((c, i) => (c.type === "Number" ? i : -1))
    .filter((i) => i >= 0);
  const needle = query.toLowerCase();
  const filtered = useMemo(
    () =>
      !data?.rows
        ? []
        : needle
          ? data.rows.filter((r) =>
              r.some((x) => x.toLowerCase().includes(needle)),
            )
          : data.rows,
    [data, needle],
  );
  const max = Math.max(1, ...result.map((x) => Math.abs(x.amount || 0)));
  useEffect(() => {
    account()
      .then(setUser)
      .catch(() =>
        report(
          "Could not connect to your account. You can still analyze files locally.",
        ),
      );
    return () => reader.current?.terminate();
  }, []);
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
  function reset(item?: Item) {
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
    search("");
    page(0);
    save(false);
  }
  function read(source?: File, index: number | string = 0) {
    if (source) {
      reset(saved);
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
      if (saved) {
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
          group: rec.group ?? Math.max(0, d.columns.findIndex(c => c.type === "Date")),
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
  }
  useEffect(() => {
    if (location.hash === "#studio") demo();
  }, []);
  async function saveBoard(next: Config) {
    if (!user?.add) throw Error("No account");
    let id = dashboardId;
    if (id && user.update) await user.update(id, next);
    else id = await user.add(next);
    setDashboardId(id);
    setUser({
      ...user,
      items: [
        { id, config: next },
        ...user.items.filter((item) => item.id !== id),
      ],
    });
    configure(next);
  }
  function upload(f?: File) {
    if (f) read(f, saved?.config.sheet ?? 0);
  }
  function edit(i: number, t: Kind) {
    const next = columns.map((c, j) => (i === j ? { ...c, type: t } : c));
    const m = next[measure]?.type === "Number" ? measure : next.findLastIndex((c) => c.type === "Number");
    configure({
      ...config,
      columns: next,
      measure: m,
      op: m < 0 ? "count" : op,
    });
  }
  async function commit() {
    if (!user?.add || !config.name.trim()) return;
    wait(true);
    warn("");
    try {
      const view = { ...config, dashboard: undefined };
      const id = await user.add(view);
      setUser({ ...user, items: [{ id, config: view }, ...user.items] });
      save(false);
    } catch {
      warn("Could not save. Check your account connection and retry.");
    } finally {
      wait(false);
    }
  }
  async function erase() {
    if (!user?.remove || !remove) return;
    wait(true);
    try {
      await user.remove(remove.id);
      setUser({ ...user, items: user.items.filter((x) => x.id !== remove.id) });
      if (saved?.id === remove.id) reset();
      confirm(undefined);
    } catch {
      warn("Could not delete this view. Try again.");
    } finally {
      wait(false);
    }
  }
  const issues = stats?.reduce((n, c) => n + c.invalid, 0) ?? 0;
  const missing = stats?.reduce((n, c) => n + c.missing, 0) ?? 0;
  const name =
    op === "count" ? "Rows" : operations[op] + " of " + columns[measure]?.name;
  return (
    <div className="personal">
      <header>
        <Brand />
        <button className="btn" onClick={back}>
          <LayoutDashboard />
          Sample Store
        </button>
        <div className="crumb">
          <span>TheAnalyst</span>
          <ChevronRight />
          My data
        </div>
        <div className="ml-auto truncate">{user?.user}</div>
        <ThemeButton />
        {user?.login && (
          <button
            className="btn dark"
            onClick={() => user.login!().catch((e) => report(message(e)))}
          >
            {import.meta.env.VITE_SUPABASE_URL
              ? "Continue with Google"
              : "Sign in"}
          </button>
        )}
        {user?.logout && (
          <button
            className="btn"
            onClick={() => user.logout!().catch((e) => report(message(e)))}
          >
            Sign out
          </button>
        )}
      </header>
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
          <div className="min-w-0">
            <h1 className="truncate">
              {active
                ? file
                : saved
                  ? "Reconnect " + saved.config.name
                  : "My data"}
            </h1>
            <div className="subtitle">
              <LockKeyhole />
              Your rows stay in this tab. Save a layout to reuse it later.
            </div>
          </div>
          {(file || saved) && (
            <button
              className="btn"
              onClick={() => {
                reset();
                history.replaceState(null, "", location.pathname + "#data");
                window.scrollTo(0, 0);
              }}
            >
              <X />
              Close file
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
        {!data && !busy && (
          <>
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
                {saved
                  ? "Select the original spreadsheet"
                  : "Drop a spreadsheet here"}
              </h2>
              <p>
                {saved
                  ? "Match the saved column names and sheet to restore this view."
                  : "CSV or Excel (.xlsx) · Up to 10 MB"}
              </p>
              <b className="btn dark">
                <FilePlus2 />
                Choose file
              </b>
            </button>
            {!saved && (
              <button className="btn demoStart" onClick={() => demo()}>
                <LayoutDashboard />
                Build a sample dashboard
              </button>
            )}
            <article>
              <h2 className="flex items-center gap-2">
                <Bookmark />
                Saved dashboards & views
              </h2>
              {!user?.items.length && (
                <p className="quiet">
                  {user?.mode === "local" || user?.mode === "visitor"
                    ? "Layouts saved here are available to anyone using this browser profile."
                    : user?.add
                      ? "After you analyze a file, save its column types and chart settings here."
                      : "Sign in to save and reopen your analysis settings."}
                </p>
              )}
              {user?.items.map((item) => (
                <div key={item.id} className="savedRow">
                  <button
                    className="flex items-center gap-3 min-w-0"
                    onClick={() =>
                      item.config.demo ? demo(item) : reset(item)
                    }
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
        {data && !active && (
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
                <p className="quiet">
                  {fmt(data.rows.length)} rows · {columns.length} columns ·{" "}
                  {fmt(missing)} missing {missing === 1 ? "cell" : "cells"} ·{" "}
                  {fmt(issues)} invalid values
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
                    onClick={() => activate(true)}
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
          <>
            {run && (
              <Board
                config={config}
                rows={data.rows}
                engine={run}
                save={saveBoard}
                storage={
                  user?.mode === "site" || user?.mode === "google"
                    ? "Private account"
                    : "This browser"
                }
              />
            )}
            <article>
              <div className="heading">
                <h2>Explore all rows</h2>
                {run && (
                  <Analyst
                    source={file}
                    columns={columns}
                    rows={data.rows}
                    engine={run}
                  />
                )}
                <div className="flex gap-2">
                  <button
                    className="btn"
                    onClick={() => {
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
                  {user?.add && (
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
                    chart settings only.
                  </p>
                </form>
              )}
              <div className="controls">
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
              <div className="bars">
                <h2>
                  {name} by {columns[group].name}
                </h2>
                <p className="quiet">
                  Top 10 groups · All {fmt(data.rows.length)} rows
                </p>
                {result.map(({ label, amount }, i) => (
                  <div className="barRow" key={i}>
                    <span className="truncate" title={label}>
                      {label}
                    </span>
                    <div>
                      <i
                        style={{
                          width: (Math.abs(amount || 0) / max) * 100 + "%",
                          background: (amount ?? 0) < 0 ? "var(--bad)" : "var(--accent)",
                        }}
                      />
                    </div>
                    <b>{amount == null ? "—" : fmt(amount)}</b>
                  </div>
                ))}
              </div>
            </article>
            <article>
              <div className="heading">
                <h2 className="flex gap-2 items-center">
                  <Database />
                  All source rows
                </h2>
                <input
                  className="btn"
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
                        <th key={c.name}>{c.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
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
                {filtered.length ? offset + 1 : 0}–
                {Math.min(offset + 12, filtered.length)} of{" "}
                {fmt(filtered.length)}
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
          </>
        )}
      </section>
    </div>
  );
}
