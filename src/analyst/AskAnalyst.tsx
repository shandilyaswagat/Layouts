import { Calculation } from "./Calculation";
import { downloadResult } from "./download";
import { askGroq } from "./groq";
import { GroqSettings } from "./GroqSettings";
import { insight, recommend } from "./insights";
import { Chart, useChartPalette } from "./Charts";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Pin,
  Download,
  MessageCircleQuestion,
  X,
  RotateCcw,
  Send,
  ChartColumn,
  Table2,
  Code2,
  Database,
  LoaderCircle,
} from "lucide-react";
import {
  interpret,
  validate,
  operations,
  type Answer,
  type Filter,
  type Decision,
  type Plan,
} from "./analyst.ts";
import type { Column } from "./schema.ts";
import type { connect } from "./query.ts";
import "./analyst.css";
type Engine = Awaited<ReturnType<typeof connect>>;
type Props = {
  columns: Column[];
  rows: string[][];
  source: string;
  engine?: Engine;
  filters?: Filter[];
  sample?: boolean;
  onPin?: (plan: Plan, asTable: boolean) => void;
};
type Turn = {
  query: string;
  message: string;
  choices?: string[];
  plan?: Plan;
  result?: Answer[];
};
function title(p: Plan, cols: Column[]) {
  const metric =
    p.op === "count"
      ? "Row count"
      : operations[p.op] + " of " + cols[p.metric].name;
  const group =
    p.group === -1
      ? ""
      : " by " + (p.period === "none" ? cols[p.group].name : p.period);
  return (
    metric +
    group +
    (p.filter < 0 ? "" : " · " + cols[p.filter].name + " = " + p.value)
  );
}
const format = (v: number | null, cash: boolean) =>
  v == null
    ? "—"
    : v.toLocaleString(
        "en-US",
        cash
          ? { style: "currency", currency: "USD" }
          : { maximumFractionDigits: 5 },
      );
export function Analyst(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn askBtn" onClick={() => setOpen(true)}>
        <MessageCircleQuestion />
        Ask TheAnalyst
      </button>
      {open && <Session {...props} close={() => setOpen(false)} />}
    </>
  );
}
function Session({
  columns,
  rows,
  source,
  engine,
  filters,
  sample,
  onPin,
  close,
}: Props & { close: () => void }) {
  const [key, setKey] = useState("");
  const request = useRef<AbortController | null>(null);
  const { colors, axis, line } = useChartPalette();
  const profile = useMemo(() => recommend(columns, rows), [columns, rows]);
  const dialog = useRef<HTMLDialogElement>(null),
    thread = useRef<HTMLDivElement>(null),
    entry = useRef<HTMLInputElement>(null);
  const [question, type] = useState(""),
    [turns, history] = useState<Turn[]>([]),
    [selected, pick] = useState(-1),
    [tab, view] = useState("Chart");
  const [run, ready] = useState<Engine | undefined>(() => engine),
    [loading, setLoading] = useState(false),
    [failed, fail] = useState(false);

  const last = turns[selected],
    plan = last?.plan,
    result = last?.result;
  const prior = plan ?? turns.findLast((t) => t.plan)?.plan;
  const amount = columns[profile.metric ?? -1]?.name;
  const group = columns[profile.group ?? -1]?.name;
  const nextGroup = columns.find(
    (c, i) => c.type === "Text" && i !== prior?.group && i !== prior?.filter,
  )?.name;
  const date = columns.some((c) => c.type === "Date");
  const starter = amount
    ? operations[profile.cards[0].plan.op] + " " + amount
    : "Count rows";
  const suggestions = sample
    ? [
        "Total sales by region",
        "Top 5 products by sales",
        "How did sales change over time?",
        "Median order value",
        "Average order value",
        "How many unique customers?",
      ]
    : [
        starter + (group ? " by " + group : ""),
        "How many rows?",
        ...(amount ? ["Median " + amount] : []),
        ...(date ? [starter + " by month"] : []),
        ...(group ? ["Count distinct " + group] : []),
      ];
  useEffect(() => {
    dialog.current?.showModal();
    const controller = new AbortController();
    if (!engine)
      import("./query.ts")
        .then((m) => m.connect(rows, columns, controller.signal))
        .then((db) => {
          if (!controller.signal.aborted) ready(() => db);
        })
        .catch(() => {
          if (!controller.signal.aborted) fail(true);
        });
    return () => {
      controller.abort();
      request.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
    if (!loading) entry.current?.focus({ preventScroll: true });
    if (turns.length && !loading && window.innerWidth <= 780) {
      const container = thread.current?.closest(".split");
      const target = thread.current?.querySelectorAll(".turn");
      if (container && target?.length)
        container.scrollTop +=
          target[target.length - 1].getBoundingClientRect().top -
          container.getBoundingClientRect().top -
          10;
    }
  }, [turns, loading]);
  const cash = (p: Plan) => !!sample && p.metric === 0 && p.op !== "distinct";
  async function ask(text: string) {
    const query = text.trim();
    if (!query || !run || loading) return;
    type("");
    setLoading(true);
    let turn: Turn = { query, message: "" };
    try {
      const controller = new AbortController();
      request.current = controller;
      const decision: Decision = key
        ? await askGroq(
            key,
            query,
            columns,
            prior,
            AbortSignal.any([controller.signal, AbortSignal.timeout(22000)]),
          )
        : interpret(query, columns, prior, rows);
      if (controller.signal.aborted) return;
      if ("message" in decision)
        turn = {
          ...turn,
          message: decision.message,
          choices: decision.choices,
        };
      else {
        const p = validate(decision.plan, columns);
        const list = await run.ask(p, filters);
        const first = list[0];
        const msg =
          !first || !first.rows
            ? "No matching rows. Check the filter value."
            : first.amount === null
              ? "No numeric values in the first group."
              : p.group < 0
                ? title(p, columns) +
                  " is " +
                  format(first.amount, cash(p)) +
                  "."
                : list.length === 1
                  ? first.label +
                    " · " +
                    format(first.amount, cash(p)) +
                    " across " +
                    first.rows.toLocaleString("en-US") +
                    (first.rows === 1 ? " row." : " rows.")
                  : p.period === "none"
                    ? first.label +
                      " has the " +
                      (p.order === "high" ? "highest" : "lowest") +
                      " value at " +
                      format(first.amount, cash(p)) +
                      "."
                    : "Showing " +
                      list.length +
                      " periods in chronological order.";
        const note = insight(p, list, (n) => format(n, cash(p)));
        turn = { ...turn, plan: p, result: list, message: note || msg };
      }
    } catch {
      turn.message =
        "I could not verify that calculation. Try one numeric field and one grouping column.";
    }
    history([...turns, turn]);
    pick(turns.length);
    view("Chart");
    setLoading(false);
  }
  const choices =
    last?.choices ||
    (!prior
      ? suggestions
      : [
          ...(nextGroup ? ["Break that down by " + nextGroup] : []),
          ...(date ? ["Now by month"] : []),
          ...(prior.metric >= 0 && prior.op !== "distinct"
            ? ["Now show the average"]
            : []),
          "Count rows",
        ]);
  const chartMax = Math.max(
    0.000001,
    ...(result || []).map((r) => Math.abs(r.amount ?? 0)),
  );
  const [pinMessage, setPinMessage] = useState("");
  useEffect(() => setPinMessage(""), [selected, tab]);
  return (
    <dialog
      className="analyst"
      aria-label="Ask TheAnalyst"
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="analystBody">
        <div className="analystHeader">
          <span className="mark">
            <MessageCircleQuestion />
          </span>
          <h2>Ask TheAnalyst</h2>
          <span className="dataset">
            <Database />
            {source} · {rows.length.toLocaleString("en-US")} rows
          </span>
          <button
            className="btn ml-auto"
            disabled={loading}
            onClick={() => {
              history([]);
              pick(-1);
              type("");
            }}
          >
            <RotateCcw />
            New chat
          </button>
          <button aria-label="Close analyst" onClick={close}>
            <X />
          </button>
        </div>
        <div className="split">
          <div className="talk">
            <div className="thread" ref={thread} aria-live="polite">
              {!turns.length && (
                <>
                  <h2>What would you like to know?</h2>
                  <p>
                    Ask about a total, compare groups or explore a trend. Try a
                    question below.
                  </p>
                </>
              )}
              {turns.map((t, i) => (
                <div className="turn" key={i}>
                  <div className="bubble">{t.query}</div>
                  <div className="reply">
                    <MessageCircleQuestion />
                    <div>
                      {t.message}
                      {t.plan && (
                        <button
                          aria-pressed={i === selected}
                          onClick={() => {
                            pick(i);
                            view("Chart");
                          }}
                        >
                          <ChartColumn />
                          {title(t.plan, columns)}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {loading && <p>Calculating…</p>}
              {!loading && (
                <div className="ideas">
                  {choices.map((s, i) => (
                    <button key={i} disabled={!run} onClick={() => ask(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="composer">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  ask(question);
                }}
              >
                <div className="askField">
                  <input
                    ref={entry}
                    aria-label="Ask a question"
                    autoComplete="off"
                    value={question}
                    disabled={loading}
                    maxLength={500}
                    onChange={(e) => type(e.target.value)}
                    placeholder={prior ? "Ask a follow-up…" : "Ask a question…"}
                  />
                  <button
                    disabled={!run || loading || !question.trim()}
                    aria-label="Send question"
                  >
                    <Send />
                  </button>
                </div>
              </form>
              <GroqSettings enabled={!!key} busy={loading} change={setKey} />
            </div>
          </div>
          <div className="output" key={selected}>
            <div className="scope">
              <Database />
              {source} · {rows.length.toLocaleString("en-US")} rows
            </div>
            {plan && result ? (
              <>
                <div className="resultTitle">
                  <h2>{title(plan, columns)}</h2>
                  <div className="switch">
                    {[ChartColumn, Table2, Code2].map((Icon, i) => {
                      const label = ["Chart", "Table", "Calculation"][i];
                      return (
                        <button
                          key={i}
                          aria-label={label}
                          title={label}
                          aria-pressed={tab === label}
                          onClick={() => view(label)}
                        >
                          <Icon />
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p>
                  {plan.group < 0
                    ? "All matching rows"
                    : (plan.period === "none"
                        ? plan.order === "high"
                          ? "Top "
                          : "Bottom "
                        : "First ") +
                      plan.limit +
                      " groups maximum"}{" "}
                  ·{" "}
                  {result
                    .reduce((s, r) => s + r.rows, 0)
                    .toLocaleString("en-US")}{" "}
                  rows represented
                </p>
                {tab === "Calculation" ? (
                  <>
                    <Calculation
                      columns={columns}
                      plan={plan}
                      filters={filters}
                    />
                  </>
                ) : !result.length ? (
                  <p>No matching rows.</p>
                ) : tab === "Table" ? (
                  <div className="overflow-auto">
                    <table>
                      <thead>
                        <tr>
                          <th>Group</th>
                          <th>Rows</th>
                          <th>Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.map((r, i) => (
                          <tr key={i}>
                            <td>{r.label}</td>
                            <td>{r.rows}</td>
                            <td>{format(r.amount, cash(plan))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : plan.group === -1 ? (
                  <strong className="answer">
                    {format(result[0].amount, cash(plan))}
                  </strong>
                ) : plan.period !== "none" && result.length > 1 ? (
                  <div className="tileGraph">
                    <Chart
                      label={title(plan, columns) + " trend"}
                      option={{
                        grid: {
                          left: 6,
                          right: 15,
                          top: 12,
                          bottom: 8,
                          containLabel: true,
                        },
                        tooltip: {
                          trigger: "axis",
                          renderMode: "richText",
                          confine: true,
                          valueFormatter: (n: number) => format(n, cash(plan)),
                        },
                        xAxis: {
                          type: "category",
                          data: result.map((r) => r.label),
                          axisLabel: { color: axis, hideOverlap: true },
                        },
                        yAxis: {
                          type: "value",
                          axisLabel: { color: axis },
                          splitLine: { lineStyle: { color: line } },
                        },
                        series: [
                          {
                            type: "line",
                            data: result.map((r) => r.amount),
                            itemStyle: { color: colors[0] },
                            areaStyle: { opacity: 0.08 },
                          },
                        ],
                      }}
                    />
                  </div>
                ) : (
                  <div className="answerBars">
                    {result.map((r, i) => (
                      <div key={i}>
                        <div>
                          {r.label}
                          <b>{format(r.amount, cash(plan))}</b>
                        </div>
                        <span>
                          <i
                            style={{
                              width:
                                (100 * Math.abs(r.amount || 0)) / chartMax +
                                "%",
                              background:
                                (r.amount ?? 0) < 0
                                  ? "var(--bad)"
                                  : "var(--accent)",
                            }}
                          />
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="answer-actions">
                  {onPin && result.some((r) => r.rows) && (
                    <button
                      className="btn dark"
                      onClick={() => {
                        try {
                          onPin(plan, tab === "Table");
                          setPinMessage(
                            "Pinned. Save the dashboard to keep this card.",
                          );
                        } catch (e) {
                          setPinMessage(
                            e instanceof Error
                              ? e.message
                              : "Could not pin this result.",
                          );
                        }
                      }}
                    >
                      <Pin />
                      Pin to dashboard
                    </button>
                  )}
                  {!!result.length && (
                    <button
                      className="btn"
                      onClick={() => downloadResult("Result", result)}
                    >
                      <Download />
                      Export result
                    </button>
                  )}
                  {tab !== "Calculation" && (
                    <button className="btn" onClick={() => view("Calculation")}>
                      <Code2 />
                      View calculation
                    </button>
                  )}
                </div>
                {pinMessage && <p role="status">{pinMessage}</p>}
              </>
            ) : (
              <>
                <h2>Available fields</h2>
                <p>
                  Use these names in your question. Filter with “where Field =
                  value”.
                </p>
                {columns.map((c, i) => (
                  <button
                    key={i}
                    className="field"
                    disabled={loading}
                    onClick={() => {
                      type((question + " " + c.name).trim().slice(0, 500));
                      entry.current?.focus();
                    }}
                  >
                    {c.name}
                    <span>{c.type}</span>
                  </button>
                ))}
              </>
            )}
            {failed ? (
              <p role="alert">
                Could not start DuckDB. Check the connection and reopen
                TheAnalyst.
              </p>
            ) : (
              !run && (
                <div className="privacy">
                  <LoaderCircle className="animate-spin" />
                  Starting DuckDB…
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
