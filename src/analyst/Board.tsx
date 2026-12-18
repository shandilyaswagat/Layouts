import { Calculation } from "./Calculation";
import { download, downloadResult } from "./download";
import {
  useContext,
  useLayoutEffect,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Account } from "../lib/account";
import { Analyst } from "./AskAnalyst";
import { recommend, insight } from "./insights";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Code2,
  Download,
  GripVertical,
  Plus,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  Undo2,
  LayoutDashboard,
  Check,
  SlidersHorizontal,
} from "lucide-react";
import { Chart, useChartPalette } from "./Charts";
import {
  initial,
  operations,
  type Answer,
  type Filter,
  type Plan,
} from "./analyst.ts";
import {
  cap,
  card,
  pinCard,
  samePlan,
  describe,
  generate,
  matches,
  reorder,
  type Card,
  type Style,
} from "./dashboard.ts";
import type { Column, Config } from "./schema.ts";
import type { connect } from "./query.ts";
import "./board.css";

type Engine = Awaited<ReturnType<typeof connect>>;
export type ExportSetter = Dispatch<SetStateAction<(() => void) | null>>;
type Props = {
  draft: { current: Config | undefined };
  setExportBoard: ExportSetter;
  config: Config;
  rows: string[][];
  engine: Engine;
  save: (next: Config) => Promise<void>;
};
const fmt = (x: number | null, cash = false) =>
  x == null
    ? "—"
    : x.toLocaleString(
        "en-US",
        cash
          ? { style: "currency", currency: "USD" }
          : { maximumFractionDigits: 4 },
      );
function Visual({
  item,
  list,
  idx,
  demo,
  filter,
}: {
  item: Card;
  list: Answer[];
  idx: number;
  demo?: boolean;
  filter: (v: string) => void;
}) {
  const { colors, axis, line: gridLine } = useChartPalette();
  const money = demo && item.plan.metric === 0 && item.plan.op !== "distinct";
  const values = list.map((r) => r.amount);
  if (!list.length || !list[0].rows)
    return <p className="quiet">No matching rows</p>;
  if (item.style === "Number")
    return <strong className="stat">{fmt(values[0], money)}</strong>;
  if (item.style === "Table")
    return (
      <div className="tileTable">
        <table>
          <thead>
            <tr>
              <th>Group</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r, i) => (
              <tr key={i}>
                <td>{r.label}</td>
                <td>{fmt(r.amount, money)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  const line = item.style === "Line",
    color = colors[idx % colors.length];
  return (
    <div className="tileGraph">
      <Chart
        label={item.name || item.style + " chart"}
        click={(i) => filter(list[i].label)}
        option={{
          grid: { top: 14, left: 10, right: 15, bottom: 5, containLabel: true },
          tooltip: {
            trigger: "axis",
            renderMode: "richText",
            confine: true,
            valueFormatter: (n: number) => fmt(n, money),
          },
          xAxis: {
            type: "category",
            data: list.map((r) => r.label),
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: {
              color: axis,
              width: 85,
              overflow: "truncate",
              hideOverlap: true,
              margin: 12,
            },
          },
          yAxis: {
            type: "value",
            splitNumber: 4,
            axisLabel: {
              color: axis,
              formatter: (n: number) =>
                new Intl.NumberFormat("en-US", { notation: "compact" }).format(
                  n,
                ),
            },
            splitLine: { lineStyle: { color: gridLine, type: "dashed" } },
          },
          series: [
            {
              type: line ? "line" : "bar",
              data: values,
              barMaxWidth: 50,
              smooth: 0.2,
              showSymbol: list.length < 18,
              areaStyle: line ? { opacity: 0.08 } : undefined,
              itemStyle: { color, borderRadius: [5, 5, 0, 0] },
              lineStyle: { width: 3 },
            },
          ],
        }}
      />
    </div>
  );
}
function Editor({
  item,
  cols,
  close,
  apply,
  remove,
}: {
  item: Card;
  cols: Column[];
  close: () => void;
  apply: (v: Card) => void;
  remove?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, change] = useState(item);
  const p = draft.plan;
  const numeric = cols.findIndex((c) => c.type === "Number");
  const alter = (v: Partial<Plan>) =>
    change({ ...draft, plan: { ...p, ...v } });
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog className="tileEdit" ref={dialog} onCancel={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply(draft);
        }}
      >
        <div className="flex items-center justify-between">
          <h2>{remove ? "Edit card" : "Add card"}</h2>
          <button type="button" onClick={close} aria-label="Close card editor">
            <X />
          </button>
        </div>
        <label>
          Title
          <input
            className="btn"
            value={draft.name}
            placeholder={describe(p, cols)}
            maxLength={65}
            onChange={(e) => change({ ...draft, name: e.target.value })}
          />
        </label>
        <label>
          Calculation
          <select
            value={p.op}
            onChange={(e) => {
              const op = e.target.value as Plan["op"];
              alter({
                op,
                metric:
                  op === "count"
                    ? -1
                    : op === "distinct"
                      ? Math.max(p.metric, 0)
                      : cols[p.metric]?.type === "Number"
                        ? p.metric
                        : numeric,
              });
            }}
          >
            {Object.entries(operations).map(([key, v]) => (
              <option
                key={key}
                value={key}
                disabled={numeric < 0 && !["count", "distinct"].includes(key)}
              >
                {v}
              </option>
            ))}
          </select>
        </label>
        {p.op !== "count" && (
          <label>
            Measure
            <select
              value={p.metric}
              onChange={(e) => alter({ metric: +e.target.value })}
            >
              {cols.map(
                (c, i) =>
                  (c.type === "Number" || p.op === "distinct") && (
                    <option key={i} value={i}>
                      {c.name}
                    </option>
                  ),
              )}
            </select>
          </label>
        )}
        <label>
          Group by
          <select
            value={p.group}
            onChange={(e) => {
              const group = +e.target.value;
              change({
                ...draft,
                style:
                  group < 0
                    ? "Number"
                    : draft.style === "Number"
                      ? "Bar"
                      : draft.style,
                width: group < 0 ? 2 : Math.max(3, draft.width),
                plan: { ...p, group, period: "none" },
              });
            }}
          >
            <option value={-1}>None · Single number</option>
            {cols.map((c, i) => (
              <option key={i} value={i}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {cols[p.group]?.type === "Date" && (
          <label>
            Interval
            <select
              value={p.period}
              onChange={(e) =>
                alter({ period: e.target.value as Plan["period"] })
              }
            >
              <option value="none">Day</option>
              <option value="month">Month</option>
              <option value="year">Year</option>
            </select>
          </label>
        )}
        {p.group >= 0 && (
          <>
            <label>
              Chart
              <select
                value={draft.style}
                onChange={(e) =>
                  change({ ...draft, style: e.target.value as Style })
                }
              >
                {["Bar", "Line", "Table"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              {p.period === "none" ? "Ranking" : "First periods"}
              <div className="flex gap-2">
                {p.period === "none" && (
                  <select
                    aria-label="Order"
                    value={p.order}
                    onChange={(e) =>
                      alter({ order: e.target.value as Plan["order"] })
                    }
                  >
                    <option value="high">Highest</option>
                    <option value="low">Lowest</option>
                  </select>
                )}
                <input
                  className="btn w-24"
                  aria-label="Limit"
                  type="number"
                  min="1"
                  max="50"
                  required
                  value={p.limit || ""}
                  onChange={(e) => alter({ limit: +e.target.value })}
                />
              </div>
            </label>
          </>
        )}
        <label>
          Width
          <select
            value={draft.width}
            onChange={(e) => change({ ...draft, width: +e.target.value })}
          >
            <option value={2}>One third</option>
            <option value={3}>Half</option>
            <option value={4}>Two thirds</option>
            <option value={6}>Full row</option>
          </select>
        </label>
        <div className="flex gap-2 items-center">
          {remove && (
            <button type="button" className="btn" onClick={remove}>
              <Trash2 />
              Remove
            </button>
          )}
          <button className="btn dark ml-auto">
            <Check />
            {remove ? "Apply changes" : "Add to dashboard"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
export function Board({
  draft,
  config,
  rows,
  engine,
  save,
  setExportBoard,
}: Props) {
  const user = useContext(Account);
  const cols = config.columns;
  const recommended = useMemo(() => recommend(cols, rows), [cols, rows]);
  const [cards, set] = useState<Card[]>(
    () => config.dashboard ?? recommended.cards,
  );
  const [name, rename] = useState(
    config.dashboard
      ? config.name
      : config.demo
        ? "Store performance"
        : "My dashboard",
  );
  useLayoutEffect(() => {
    draft.current = { ...config, name, dashboard: cards };
  }, [draft, config, name, cards]);
  const [prompt, type] = useState(""),
    [edit, show] = useState(-1),
    [old, undo] = useState<Card[]>(),
    [status, notify] = useState(""),
    [busy, wait] = useState(false);
  const [filters, filter] = useState<Filter[]>([]),
    [results, display] = useState<Answer[][]>([]),
    [failure, warn] = useState("");
  const [dimension, choose] = useState(
    recommended.group ?? cols.findIndex((c) => c.type === "Text"),
  );
  const [inspect, setInspect] = useState<Card | null>(null);
  const inspector = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (inspect) inspector.current?.showModal();
  }, [inspect]);
  const drag = useRef(-1);
  const date = cols.findIndex((c) => c.type === "Date");
  const options = useMemo(
    () =>
      dimension < 0
        ? []
        : [...new Set(rows.map((r) => r[dimension]).filter(Boolean))].sort(),
    [rows, dimension],
  );
  const months = useMemo(
    () =>
      date < 0
        ? []
        : [
            ...new Set(
              rows
                .map((r) => r[date].slice(0, 7))
                .filter((v) => /^\d{4}-\d{2}$/.test(v)),
            ),
          ].sort(),
    [rows, date],
  );
  const visible = useMemo(
    () => (filters.length ? rows.filter((r) => matches(r, filters)) : rows),
    [rows, filters],
  );
  useLayoutEffect(() => {
    setExportBoard(
      () => () => download(name, [cols.map((c) => c.name), ...visible]),
    );
    return () => setExportBoard(null);
  }, [setExportBoard, name, cols, visible]);
  const suggestion = recommended.prompt;
  function update(next: Card[]) {
    undo(cards);
    set(next);
    notify("Unsaved changes");
  }
  function select(index: number, value: string, month = false) {
    const next = filters.filter((f) => !!f.month !== month);
    if (value) next.push({ index, value, month });
    filter(next);
  }
  useEffect(() => {
    let active = true;
    display([]);
    warn("");
    async function refresh() {
      const output: Answer[][] = [];
      for (const c of cards) {
        if (!active) return;
        output.push(await engine.ask(c.plan, filters));
      }
      if (active) display(output);
    }
    refresh().catch(() => {
      if (active)
        warn(
          "A card could not be calculated. Check column types and edit the card.",
        );
    });
    return () => {
      active = false;
    };
  }, [engine, filters, cards]);
  async function store() {
    if (!name.trim()) return notify("Name your dashboard first.");
    wait(true);
    try {
      await save({ ...config, name: name.trim(), dashboard: cards });
      notify(user ? "Saved to Layoutss" : "Saved in this browser");
    } catch {
      notify("Could not save this dashboard. Please retry.");
    } finally {
      wait(false);
    }
  }
  function build() {
    try {
      update(
        /^(overview|summary|dashboard)$/i.test(prompt.trim()) ||
          prompt === suggestion
          ? recommended.cards
          : generate(prompt, cols),
      );
      notify("Dashboard generated · Undo restores the last layout");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Try a different prompt.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="studio">
      <div className="boardTools">
        <LayoutDashboard />
        <input
          className="boardName"
          aria-label="Dashboard name"
          value={name}
          onChange={(e) => {
            rename(e.target.value);
            notify("Unsaved changes");
          }}
          maxLength={60}
        />
        {visible.length > 0 && (
          <Analyst
            columns={cols}
            rows={visible}
            sample={config.demo}
            source={filters.length ? "Filtered dashboard" : name}
            engine={engine}
            filters={filters}
            onPin={(plan, asTable) =>
              update(pinCard(cards, plan, cols, asTable))
            }
          />
        )}
        <button
          className="btn dark"
          disabled={busy || !cards.length || !!failure}
          onClick={store}
        >
          <Save />
          Save dashboard
        </button>
      </div>
      <div className="subnote">
        Saves layout, titles and column settings{" "}
        {user ? "to your Layoutss account" : "in this browser only"}. Rows and
        filter values stay in this tab.
      </div>
      <form
        className="generate"
        onSubmit={(e) => {
          e.preventDefault();
          build();
        }}
      >
        <Sparkles />
        <input
          aria-label="Dashboard prompt"
          maxLength={500}
          value={prompt}
          onChange={(e) => {
            type(e.target.value);
          }}
          placeholder={"Try “" + suggestion + "”"}
        />
        <button
          className="btn"
          type="button"
          onClick={() => {
            type(suggestion);
          }}
        >
          Example
        </button>
        <button className="btn dark" disabled={busy || !prompt.trim()}>
          Generate
        </button>
      </form>
      <div className="subnote">
        Separate cards with commas. Generate replaces this layout. You can undo
        the change.
      </div>
      {recommended.charts.length > 0 && (
        <details className="recommendations">
          <summary>Recommended charts ({recommended.charts.length})</summary>
          {recommended.charts.map(({ item, reason }) => {
            const included = cards.some(
              (c) => c.style === item.style && samePlan(c.plan, item.plan),
            );
            return (
              <div key={item.plan.group}>
                <div>
                  <b>
                    {item.style} · {describe(item.plan, cols)}
                  </b>
                  <p>{reason}</p>
                </div>
                <button
                  className="btn"
                  disabled={included || cards.length >= cap}
                  onClick={() => update([...cards, item])}
                >
                  {included ? "On dashboard" : "Add chart"}
                </button>
              </div>
            );
          })}
        </details>
      )}
      <div className="boardTools toolbar">
        <SlidersHorizontal />
        {date >= 0 && (
          <select
            aria-label="Dashboard month"
            value={filters.find((f) => f.month)?.value || ""}
            onChange={(e) => select(date, e.target.value, true)}
          >
            <option value="">All months</option>
            {months.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        )}
        {dimension >= 0 && (
          <>
            <select
              aria-label="Filter column"
              value={dimension}
              onChange={(e) => {
                choose(+e.target.value);
                select(-1, "");
              }}
            >
              {cols.map(
                (c, i) =>
                  c.type === "Text" && (
                    <option value={i} key={i}>
                      {c.name}
                    </option>
                  ),
              )}
            </select>
            {options.length <= 500 ? (
              <select
                aria-label="Filter value"
                value={filters.find((f) => !f.month)?.value || ""}
                onChange={(e) => select(dimension, e.target.value)}
              >
                <option value="">All values</option>
                {options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ) : (
              <input
                aria-label="Filter value"
                className="btn"
                placeholder="Exact value"
                value={filters.find((f) => !f.month)?.value || ""}
                onChange={(e) => select(dimension, e.target.value)}
              />
            )}
          </>
        )}
        {filters.length > 0 && (
          <button className="reset" onClick={() => filter([])}>
            Reset
          </button>
        )}
        <span>{visible.length.toLocaleString()} rows</span>
        <button
          className="btn ml-auto"
          disabled={!old || busy}
          onClick={() => {
            if (old) {
              set(old);
              undo(undefined);
              notify("Last change undone");
            }
          }}
        >
          <Undo2 />
          Undo
        </button>
        <button
          className="btn"
          disabled={cards.length >= cap || busy}
          onClick={() => show(cards.length)}
        >
          <Plus />
          Add card
        </button>
      </div>
      {status && <div role="status">{status}</div>}
      {failure && <p role="alert">{failure}</p>}
      <div className="tiles">
        {cards.map((item, i) => {
          const label = describe(item.plan, cols),
            title = item.name || label,
            list = results[i];
          return (
            <article
              className="tile"
              key={i}
              style={{ gridColumn: "span " + item.width }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (drag.current >= 0 && i !== drag.current)
                  update(reorder(cards, drag.current, i));
                drag.current = -1;
              }}
            >
              <div className="tileHead">
                <span
                  draggable
                  onDragStart={(e) => {
                    drag.current = i;
                    e.dataTransfer.setData("text/plain", String(i));
                  }}
                  onDragEnd={() => (drag.current = -1)}
                  title="Drag to move"
                >
                  <GripVertical />
                </span>
                <h2 title={title}>{title}</h2>
                <button
                  aria-label={"Move earlier " + title}
                  disabled={!i}
                  onClick={() => update(reorder(cards, i, i - 1))}
                >
                  <ChevronLeft />
                </button>
                <button
                  aria-label={"Move later " + title}
                  disabled={i === cards.length - 1}
                  onClick={() => update(reorder(cards, i, i + 1))}
                >
                  <ChevronRight />
                </button>
                <button aria-label={"Edit " + title} onClick={() => show(i)}>
                  <Settings2 />
                </button>
              </div>
              {item.name && <div className="subnote">{label}</div>}
              {list ? (
                <Visual
                  item={item}
                  list={list}
                  idx={i}
                  demo={config.demo}
                  filter={(v) => {
                    const j = item.plan.group;
                    if (cols[j]?.type === "Text" && v !== "(Missing)") {
                      choose(j);
                      select(j, v);
                    }
                    if (
                      item.plan.period === "month" &&
                      j === date &&
                      v !== "(Missing)"
                    )
                      select(j, v, true);
                  }}
                />
              ) : (
                <p className="quiet">
                  {failure ? "Unavailable" : "Calculating…"}
                </p>
              )}
              {list && item.plan.group >= 0 && (
                <p className="subnote">
                  {insight(item.plan, list, (n) =>
                    fmt(
                      n,
                      !!config.demo &&
                        item.plan.metric === 0 &&
                        item.plan.op !== "distinct",
                    ),
                  )}
                </p>
              )}
              {list && (
                <div className="tileFoot">
                  {item.plan.group < 0
                    ? list[0]?.rows.toLocaleString() + " rows"
                    : (item.plan.period === "none"
                        ? item.plan.order === "high"
                          ? "Top "
                          : "Bottom "
                        : "First ") +
                      item.plan.limit +
                      " groups maximum"}
                  <button
                    className="ml-auto"
                    aria-label={"Calculation for " + title}
                    title="View calculation"
                    onClick={() => setInspect(item)}
                  >
                    <Code2 />
                  </button>
                  <button
                    aria-label={"Export " + title}
                    title="Export result"
                    onClick={() => downloadResult(title, list)}
                  >
                    <Download />
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
      {inspect && (
        <dialog
          className="calculation-dialog"
          ref={inspector}
          aria-label="Card calculation"
          onCancel={() => setInspect(null)}
          onClick={(e) => {
            if (e.target === inspector.current) setInspect(null);
          }}
        >
          <div className="flex items-center justify-between">
            <h2>{inspect.name || describe(inspect.plan, cols)}</h2>
            <button
              className="btn"
              aria-label="Close calculation"
              onClick={() => setInspect(null)}
            >
              <X />
            </button>
          </div>
          <Calculation columns={cols} plan={inspect.plan} filters={filters} />
        </dialog>
      )}
      {edit >= 0 && (
        <Editor
          cols={cols}
          item={cards[edit] ?? card(initial, cols)}
          close={() => show(-1)}
          apply={(v) => {
            const next = [...cards];
            next[edit] = v;
            update(next);
            show(-1);
          }}
          remove={
            cards[edit]
              ? () => {
                  update(cards.filter((_, i) => i !== edit));
                  show(-1);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
