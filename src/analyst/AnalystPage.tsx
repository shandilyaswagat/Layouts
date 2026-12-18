import { useMedia } from "../lib/useMedia";
import { Analyst } from "./AskAnalyst";
import { DatasetReport } from "./DatasetReport";
import {
  shortcuts,
  fieldLabel,
  type Dataset,
  type DatasetView,
} from "./dataset";
import { Workspace } from "./Workspace";
import { useMemo, useState, useEffect, useRef, type ReactNode } from "react";
import {
  PanelLeft,
  Table2,
  FileSpreadsheet,
  Hash,
  Tags,
  Store,
  Package,
  ShoppingBag,
  Users,
  Upload,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  CalendarDays,
  Globe2,
  Download,
  Bookmark,
  FolderOpen,
  LayoutDashboard,
  Plus,
  BookOpen,
  ArrowUpRight,
  ArrowDownRight,
  ChartNoAxesCombined,
  ChartColumn,
  Search,
  X,
  ArrowUpDown,
  Info,
  Check,
} from "lucide-react";
import "./styles.css";
import {
  months,
  regions,
  metrics,
  money,
  series,
  select,
  displayDate,
  type Order,
} from "./data.ts";
import { useChartPalette, Ring, Spark, Trend } from "./Charts";

const nav = ["Overview", "Orders", "Products", "Customers"];
const reportIcons = [LayoutDashboard, ShoppingBag, Package, Users];
const period = (m: number) => (m < 0 ? "Full year 2026" : months[m] + " 2026");
type View = { name: string; region: string; month: number };
const key = "theanalyst.views.v1";
function loadViews(): View[] {
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      const items = JSON.parse(saved);
      if (Array.isArray(items))
        return items.filter(
          (v) =>
            typeof v?.name === "string" &&
            Number.isInteger(v.month) &&
            v.month >= -1 &&
            v.month < 12 &&
            (v.region === "" || regions.includes(v.region)),
        );
    }
  } catch {}
  return [
    { name: "December sales", month: 11, region: "" },
    { name: "Europe sales", month: -1, region: "Europe" },
  ];
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function workspaceRoute() {
  return location.hash === "#saved" ||
    location.hash === "#data" ||
    location.hash === "#studio"
    ? location.hash
    : "";
}

export default function AnalystPage() {
  const { colors } = useChartPalette();
  const compact = useMedia("(max-width: 1000px)");
  const drawer = useRef<HTMLDialogElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [view, setView] = useState<DatasetView | null>(null);
  const [exportView, setExportView] = useState<(() => void) | null>(null);
  const fields = useMemo(() => (dataset ? shortcuts(dataset) : []), [dataset]);
  const [route, setRoute] = useState(workspaceRoute);
  // Keep the current file or draft mounted during trips to sample reports.
  const [workspace, setWorkspace] = useState(workspaceRoute);
  const [exportBoard, setExportBoard] = useState<(() => void) | null>(null);
  useEffect(() => {
    const handle = () => {
      const next = workspaceRoute();
      setView(null);
      setRoute(next);
      if (next) setWorkspace(next);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", handle);
    return () => window.removeEventListener("hashchange", handle);
  }, []);
  function showView(value: DatasetView | null) {
    drawer.current?.close();
    setView(value);
    window.scrollTo(0, 0);
  }

  const [page, navigate] = useState(0),
    [month, setMonth] = useState(-1),
    [region, setRegion] = useState("");

  const [bar, setBar] = useState(false),
    [compare, setCompare] = useState(true);
  const [modal, open] = useState(""),
    [order, inspect] = useState<Order>(),
    [views, save] = useState(loadViews),
    [error, warn] = useState("");
  const [query, search] = useState(""),
    [sort, sortBy] = useState(""),
    [asc, direction] = useState(false),
    [offset, paginate] = useState(0);
  function reset() {
    search("");
    paginate(0);
    sortBy("");
    direction(false);
  }
  function go(i: number) {
    if (route) location.hash = "";
    reset();
    navigate(i);
    window.scrollTo(0, 0);
  }
  function filter(m: number, r: string) {
    setMonth(m);
    setRegion(r);
    reset();
  }
  function persist(list: View[]) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
      save(list);
      open("");
    } catch {
      warn("Enable browser storage to save views.");
    }
  }
  const rows = select(month, region),
    prior = select(month, region, 2025);
  const totals = metrics(rows),
    prev = metrics(prior),
    points = series(rows, month);
  const breakdown = regions.map(
    (r) => metrics(rows.filter((x) => x.region === r))[0],
  );
  const group = page === 2 ? "product" : page === 3 ? "customer" : null;
  const match = rows.filter((o) =>
    Object.values({
      ...o,
      id: "#" + o.id,
      date: displayDate(o.date),
      cents: money(o.cents),
    })
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const groups = group
    ? Object.entries(Object.groupBy(match, (o) => o[group])).map(
        ([name, list]) => ({ name, stats: metrics(list!) }),
      )
    : [];
  type Group = (typeof groups)[number];
  const headers = group
    ? [
        page === 2 ? "Product" : "Customer",
        "Orders",
        "Avg. order value",
        "Total sales",
      ]
    : ["Order ID", "Date", "Customer", "Product", "Region", "Amount"];
  function values(o: Order | Group) {
    if ("stats" in o) return [o.name, o.stats[1], o.stats[2], o.stats[0]];
    return [o.id, o.date, o.customer, o.product, o.region, o.cents];
  }
  const list: (Order | Group)[] = group ? groups : match;
  const col = sort ? headers.indexOf(sort) : group ? 3 : 0;
  list.sort((a, b) => {
    const x = values(a)[col],
      y = values(b)[col];
    return (x === y ? 0 : x > y ? 1 : -1) * (asc ? 1 : -1);
  });
  const size = page ? 12 : 6;
  const reportItems = group ? nav[page].toLowerCase() : "orders";
  function download() {
    const csv = [
      headers,
      ...list.map((o) =>
        values(o).map((v, i) =>
          i === headers.length - 1 || (group && i === 2)
            ? (Number(v) / 100).toFixed(2)
            : v,
        ),
      ),
    ]
      .map((row) => row.map((v) => JSON.stringify(v)).join(","))
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download =
      "Layoutss-" +
      nav[page] +
      "-" +
      period(month) +
      (region ? "-" + region : "") +
      ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const close = () => {
    open("");
    inspect(undefined);
    warn("");
  };
  function saveDialog() {
    warn("");
    open("Save view");
  }
  const toggle = (
    <button
      className="sidebar-toggle"
      aria-label="Toggle sidebar"
      title={collapsed || compact ? "Show sidebar" : "Hide sidebar"}
      aria-expanded={compact ? undefined : !collapsed}
      aria-haspopup={compact ? "dialog" : undefined}
      onClick={() =>
        compact ? drawer.current?.showModal() : setCollapsed(!collapsed)
      }
    >
      <PanelLeft />
    </button>
  );
  const current = route ? dataset : null;
  const exploring = current && view !== null;
  const shortcutsToShow =
    current && typeof view === "number" && !fields.includes(view)
      ? [...fields.slice(0, 3), view]
      : fields;
  const exportAction = exploring
    ? exportView
    : route
      ? route === "#studio"
        ? exportBoard
        : null
      : download;
  const sidebar = (
    <nav
      className="report-links"
      aria-label="Reports and dashboard tools"
      id="report-links"
    >
      <div className="report-caption">
        {current ? (
          <div className="dataset-source min-w-0" title={current.file}>
            <span className="truncate">
              {current.file.replace(/\.(csv|xlsx)$/i, "") || current.file}
            </span>
            <small className="truncate">
              {current.sheet || "CSV"} ·{" "}
              {current.rows.length.toLocaleString("en-US")} rows
            </small>
          </div>
        ) : (
          "Sample Store"
        )}
        {compact ? (
          <button
            aria-label="Close sidebar"
            onClick={() => drawer.current?.close()}
          >
            <X />
          </button>
        ) : (
          toggle
        )}
      </div>
      {current ? (
        <>
          <button
            aria-current={view === "rows" ? "page" : undefined}
            onClick={() => showView("rows")}
          >
            <Table2 /> All rows
          </button>
          <div className="field-caption">Explore fields</div>
          {shortcutsToShow.map((i) => {
            const col = current.columns[i];
            const Icon =
              col.type === "Date"
                ? CalendarDays
                : col.type === "Number"
                  ? Hash
                  : Tags;
            return (
              <button
                key={i}
                title={col.name}
                aria-current={view === i ? "page" : undefined}
                onClick={() => showView(i)}
              >
                <Icon />
                <span className="truncate">{fieldLabel(col.name)}</span>
              </button>
            );
          })}
          <hr />
          <button
            onClick={() => {
              drawer.current?.close();
              go(0);
            }}
          >
            <Store />
            Sample reports
          </button>
        </>
      ) : (
        <>
          {nav.map((name, i) => {
            const Icon = reportIcons[i];
            return (
              <button
                key={name}
                aria-current={!route && page === i ? "page" : undefined}
                onClick={() => {
                  drawer.current?.close();
                  go(i);
                }}
              >
                <Icon />
                {name}
              </button>
            );
          })}
          <hr />
          <button
            onClick={() => {
              drawer.current?.close();
              open("Saved views");
            }}
          >
            <Bookmark />
            Saved views
          </button>
          <button
            onClick={() => {
              drawer.current?.close();
              open("Dashboard guide");
            }}
          >
            <BookOpen />
            Dashboard guide
          </button>
          {dataset && (
            <button
              title={dataset.file}
              onClick={() => {
                drawer.current?.close();
                location.hash = workspace === "#saved" ? "data" : workspace;
              }}
            >
              <FileSpreadsheet />
              <span className="truncate">{dataset.file}</span>
            </button>
          )}
        </>
      )}
      <button
        aria-current={!exploring && route === "#saved" ? "page" : undefined}
        onClick={() => {
          showView(null);
          location.hash = "saved";
        }}
      >
        <FolderOpen /> Saved dashboards
      </button>
      <div
        className="report-actions"
        role="group"
        aria-label="Dashboard actions"
      >
        <button
          aria-current={!exploring && route === "#data" ? "page" : undefined}
          onClick={() => {
            showView(null);
            location.hash = "data";
          }}
        >
          <Upload /> Import file
        </button>
        <button
          disabled={!exportAction}
          title={!exportAction ? "Analyze data to export rows" : undefined}
          onClick={() => {
            drawer.current?.close();
            exportAction?.();
          }}
        >
          <Download /> Export CSV
        </button>
        <button
          className="build-report"
          aria-current={!exploring && route === "#studio" ? "page" : undefined}
          onClick={() => {
            showView(null);
            location.hash = "studio";
          }}
        >
          <Plus /> Build dashboard
        </button>
      </div>
    </nav>
  );
  return (
    <>
      <main
        className={compact || collapsed ? "reports" : "reports with-sidebar"}
      >
        {compact ? (
          <dialog
            ref={drawer}
            aria-label="Report sidebar"
            className="report-drawer"
            onClick={(e) => {
              if (e.target === e.currentTarget) e.currentTarget.close();
            }}
          >
            {sidebar}
          </dialog>
        ) : (
          !collapsed && <aside>{sidebar}</aside>
        )}
        <div className="report-body">
          {workspace && (
            <div hidden={!route || !!exploring}>
              <Workspace
                setDataset={setDataset}
                library={workspace === "#saved"}
                studio={workspace === "#studio"}
                toggle={(compact || collapsed) && toggle}
                setExportBoard={setExportBoard}
              />
            </div>
          )}
          {current && view !== null && (
            <DatasetReport
              dataset={current}
              view={view}
              selectView={showView}
              toggle={(compact || collapsed) && toggle}
              setExport={setExportView}
            />
          )}
          {!route && (
            <section>
              <div className="heading">
                <div className="report-title">
                  {(compact || collapsed) && toggle}
                  <div>
                    <h1>{page ? nav[page] : "Sales overview"}</h1>
                    <div className="subtitle">
                      {compact || collapsed ? "Sample Store" : "Sample data"}{" "}
                      <span>·</span>{" "}
                      {month < 0 ? "Jan – Dec 2026" : period(month)}
                    </div>
                  </div>
                </div>
                <div className="filters">
                  <Analyst
                    sample
                    source={period(month) + " · " + (region || "All regions")}
                    columns={[
                      { name: "Sales", type: "Number" },
                      { name: "Region", type: "Text" },
                      { name: "Product", type: "Text" },
                      { name: "Customer", type: "Text" },
                      { name: "Date", type: "Date" },
                      { name: "Order ID", type: "Text" },
                    ]}
                    rows={rows.map((r) => [
                      (r.cents / 100).toFixed(2),
                      r.region,
                      r.product,
                      r.customer,
                      r.date,
                      String(r.id),
                    ])}
                  />
                  {(month >= 0 || region) && (
                    <button className="reset" onClick={() => filter(-1, "")}>
                      Reset
                    </button>
                  )}
                  <label className="btn">
                    <CalendarDays />
                    {period(month)}
                    <ChevronDown />
                    <select
                      aria-label="Month"
                      value={month}
                      onChange={(e) => filter(+e.target.value, region)}
                    >
                      <option value={-1}>{period(-1)}</option>
                      {months.map((m, i) => (
                        <option value={i} key={m}>
                          {period(i)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="btn">
                    <Globe2 />
                    {region || "All regions"}
                    <ChevronDown />
                    <select
                      aria-label="Region"
                      value={region}
                      onChange={(e) => filter(month, e.target.value)}
                    >
                      <option value="">All regions</option>
                      {regions.map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
              {!page && (
                <>
                  <div className="metrics">
                    {["Total sales", "Total orders", "Average order value"].map(
                      (name, i) => {
                        const delta = prev[i]
                          ? (totals[i] / prev[i] - 1) * 100
                          : null;
                        return (
                          <article key={name}>
                            <div className="metricTitle">
                              {name}
                              <button
                                aria-label={"Explain " + name}
                                onClick={() => open(name)}
                              >
                                <Info />
                              </button>
                            </div>
                            <strong>
                              {i === 1
                                ? totals[i].toLocaleString("en-US")
                                : money(totals[i])}
                            </strong>
                            <div className="delta">
                              {delta === null ? (
                                "No prior orders"
                              ) : (
                                <>
                                  <b className={delta < 0 ? "negative" : ""}>
                                    {delta < 0 ? (
                                      <ArrowDownRight />
                                    ) : (
                                      <ArrowUpRight />
                                    )}
                                    {Math.abs(delta).toFixed(1)}%
                                  </b>
                                  vs. 2025
                                </>
                              )}
                            </div>
                            <Spark index={i} data={points.map((p) => p[i])} />
                          </article>
                        );
                      },
                    )}
                  </div>
                  <div className="graphs">
                    <article>
                      <div className="flex items-center justify-between">
                        <h2>Sales over time</h2>
                        <div className="switch">
                          <button
                            aria-label="Line chart"
                            aria-pressed={!bar}
                            onClick={() => setBar(false)}
                          >
                            <ChartNoAxesCombined />
                          </button>
                          <button
                            aria-label="Bar chart"
                            aria-pressed={bar}
                            onClick={() => setBar(true)}
                          >
                            <ChartColumn />
                          </button>
                        </div>
                      </div>
                      <div className="legend">
                        <span />
                        2026
                        <button
                          aria-pressed={compare}
                          onClick={() => setCompare(!compare)}
                        >
                          <i />
                          2025
                        </button>
                      </div>
                      <div className="trend">
                        <Trend
                          current={points.map((p) => p[0])}
                          prior={series(prior, month).map((p) => p[0])}
                          compare={compare}
                          month={month}
                          bar={bar}
                          choose={(m) => filter(m, region)}
                        />
                      </div>
                    </article>
                    <article className="regional">
                      <h2>Sales by region</h2>
                      <Ring
                        total={totals[0]}
                        values={breakdown}
                        choose={(r) => filter(month, region ? "" : r)}
                      />
                      {regions.map((r, i) => (
                        <button
                          className="region"
                          key={r}
                          onClick={() => filter(month, r === region ? "" : r)}
                        >
                          <i style={{ background: colors[i] }} />
                          {r}
                          <b>{money(breakdown[i])}</b>
                          <span>
                            {totals[0]
                              ? ((breakdown[i] / totals[0]) * 100).toFixed(1)
                              : 0}
                            %
                          </span>
                        </button>
                      ))}
                    </article>
                  </div>
                </>
              )}
              <article className="orderTable">
                <div className="tools">
                  <h2>
                    {page ? "All " + nav[page].toLowerCase() : "Recent orders"}{" "}
                    <span>{list.length.toLocaleString("en-US")}</span>
                  </h2>
                  <label className="find">
                    <Search />
                    <input
                      aria-label={"Search " + reportItems}
                      placeholder={"Search " + reportItems + "…"}
                      value={query}
                      onChange={(e) => {
                        search(e.target.value);
                        paginate(0);
                      }}
                    />
                  </label>
                  {!page && (
                    <button
                      className="btn"
                      onClick={() => {
                        go(1);
                        search(query);
                      }}
                    >
                      View all
                      <ChevronRight />
                    </button>
                  )}
                </div>
                <div className="overflow-auto">
                  <table>
                    <thead>
                      <tr>
                        {headers.map((h) => (
                          <th key={h}>
                            <button
                              onClick={() => {
                                direction(sort === h ? !asc : true);
                                sortBy(h);
                                paginate(0);
                              }}
                            >
                              {h}
                              {sort === h ? asc ? " ↑" : " ↓" : <ArrowUpDown />}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {list.slice(offset, offset + size).map((o) => {
                        const action = () => {
                          if ("stats" in o) {
                            go(1);
                            search(o.name);
                          } else inspect(o);
                        };
                        return (
                          <tr
                            key={"stats" in o ? o.name : o.id}
                            onClick={action}
                          >
                            {"stats" in o ? (
                              <>
                                <td>
                                  <button>{o.name}</button>
                                </td>
                                <td>{o.stats[1]}</td>
                                <td>{money(o.stats[2])}</td>
                                <td>{money(o.stats[0])}</td>
                              </>
                            ) : (
                              <>
                                <td>
                                  <button>#{o.id}</button>
                                </td>
                                <td>{displayDate(o.date)}</td>
                                <td>
                                  <span
                                    className={
                                      "avatar a" +
                                      (o.customer.charCodeAt(0) % 4)
                                    }
                                  >
                                    {o.customer.split(" ").map((x) => x[0])}
                                  </span>
                                  {o.customer}
                                </td>
                                <td>{o.product}</td>
                                <td>{o.region}</td>
                                <td>{money(o.cents)}</td>
                              </>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {!list.length && (
                  <p className="text-center p-6">
                    No matching {reportItems}. Try a different search or filter.
                  </p>
                )}
                <footer>
                  {list.length
                    ? (offset + 1).toLocaleString("en-US") +
                      "–" +
                      Math.min(offset + size, list.length).toLocaleString(
                        "en-US",
                      ) +
                      " of " +
                      list.length.toLocaleString("en-US")
                    : "0 " + reportItems}
                  <button
                    className="btn ml-auto"
                    disabled={!offset}
                    aria-label="Previous page"
                    onClick={() => paginate(offset - size)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    className="btn"
                    disabled={offset + size >= list.length}
                    aria-label="Next page"
                    onClick={() => paginate(offset + size)}
                  >
                    <ChevronRight />
                  </button>
                </footer>
              </article>
            </section>
          )}
        </div>
      </main>
      {order && (
        <Modal title={"Order #" + order.id} close={close}>
          {[
            displayDate(order.date),
            order.customer,
            order.product,
            order.region,
            money(order.cents),
          ].map((value, i) => (
            <p key={i} className="detail">
              {headersDetail[i]}
              <b>{value}</b>
            </p>
          ))}
        </Modal>
      )}
      {modal && (
        <Modal
          title={modal.startsWith("Remove") ? "Remove saved view?" : modal}
          close={close}
        >
          {modal === "Saved views" ? (
            <>
              {!route ? (
                <button className="btn dark mb-4" onClick={saveDialog}>
                  <Plus />
                  Save current view
                </button>
              ) : (
                <p className="mb-4">
                  Choose a saved view to open the sample overview.
                </p>
              )}
              <div className="overflow-auto">
                {views.map((v, i) => (
                  <div key={i} className="saved">
                    <button
                      className="nav"
                      onClick={() => {
                        close();
                        go(0);
                        filter(v.month, v.region);
                      }}
                    >
                      <Bookmark />
                      <span className="truncate">{v.name}</span>
                    </button>
                    <button
                      className="remove"
                      aria-label={"Remove " + v.name}
                      onClick={() => {
                        warn("");
                        open("Remove " + i);
                      }}
                    >
                      <X />
                    </button>
                  </div>
                ))}
              </div>
            </>
          ) : modal === "Save view" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const name = String(
                  new FormData(e.currentTarget).get("name"),
                ).trim();
                if (!name || views.some((v) => v.name === name))
                  return warn("Choose a unique name.");
                persist([...views, { name, region, month }]);
              }}
            >
              <p>
                Save overview filters on this browser for {period(month)} ·{" "}
                {region || "All regions"}.
              </p>
              <input
                className="btn w-full my-4"
                autoFocus
                name="name"
                aria-label="View name"
                maxLength={40}
                required
                placeholder="View name"
              />
              <button className="btn dark">
                <Check />
                Save view
              </button>
            </form>
          ) : modal.startsWith("Remove") ? (
            <button
              className="btn dark"
              onClick={() =>
                persist(views.filter((_, i) => i !== Number(modal.slice(7))))
              }
            >
              Remove view
            </button>
          ) : (
            <p>{help[modal]}</p>
          )}
          {error && <p>{error}</p>}
        </Modal>
      )}
    </>
  );
}
const headersDetail = ["Date", "Customer", "Product", "Region", "Total"];
const help: Record<string, string> = {
  "Dashboard guide":
    "Sample Store uses fictional orders in US dollars. Pick a month or region to filter every card. Click a region again to clear it. Toggle 2025 to hide the comparison line. Select any order for details. Search narrows the table and CSV export only.",
  "Total sales":
    "Sum of all matching order amounts in USD. The percentage compares the same period and region in 2025.",
  "Total orders":
    "Count of matching orders compared with the same period and region in 2025.",
  "Average order value":
    "Total sales divided by order count, rounded to the nearest cent. The change compares the same period and region in 2025.",
};
