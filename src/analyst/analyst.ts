import { numeric, type Column } from "./schema.ts";
export const operations = {
  sum: "Total",
  avg: "Average",
  median: "Median",
  count: "Row count",
  distinct: "Unique count",
  min: "Minimum",
  max: "Maximum",
};
export type Op = keyof typeof operations;
export type Plan = {
  op: Op;
  metric: number;
  group: number;
  period: "none" | "month" | "year";
  limit: number;
  order: "high" | "low";
  filter: number;
  value: string;
};
export type Answer = { label: string; amount: number | null; rows: number };
export const initial: Plan = {
  op: "count",
  metric: -1,
  group: -1,
  period: "none",
  limit: 10,
  order: "high",
  filter: -1,
  value: "",
};
export type Decision = { plan: Plan } | { message: string; choices?: string[] };
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function validate(input: unknown, cols: Column[]): Plan {
  const fail = () => {
    throw Error(
      "That calculation is not supported. Try one measure and one grouping column.",
    );
  };
  if (!input || typeof input !== "object")
    throw Error("No calculation supplied.");
  const p = input as Plan;
  const field = (i: number) => Number.isInteger(i) && i >= 0 && i < cols.length;
  if (
    Object.keys(input).some((k) => !Object.hasOwn(initial, k)) ||
    typeof p.op !== "string" ||
    !Object.hasOwn(operations, p.op)
  )
    fail();
  if (
    p.op === "count"
      ? p.metric !== -1
      : !field(p.metric) ||
        (p.op !== "distinct" && cols[p.metric].type !== "Number")
  )
    fail();
  if (p.group !== -1 && !field(p.group)) fail();
  if (
    !["none", "month", "year"].includes(p.period) ||
    (p.period !== "none" && cols[p.group]?.type !== "Date")
  )
    fail();
  if (
    !Number.isInteger(p.limit) ||
    p.limit < 1 ||
    p.limit > 50 ||
    !["high", "low"].includes(p.order)
  )
    fail();
  if (
    typeof p.value !== "string" ||
    p.value.length > 160 ||
    (p.filter === -1 && p.value !== "") ||
    (p.filter !== -1 && (!field(p.filter) || !p.value.trim()))
  )
    fail();
  return { ...p };
}
export type Filter = { index: number; value: string; month?: boolean };
export function compile(input: Plan, cols: Column[], filters: Filter[] = []) {
  const p = validate(input, cols);
  const g = "c" + p.group,
    m = "c" + p.metric;
  const expr =
    p.op === "count"
      ? "COUNT(*)"
      : p.op === "distinct"
        ? "COUNT(DISTINCT " + m + ")"
        : p.op.toUpperCase() + "(" + m + ")";
  const label =
    p.group < 0
      ? "'All rows'"
      : p.period === "none"
        ? "CAST(" + g + " AS VARCHAR)"
        : "strftime(" +
          g +
          ", '" +
          (p.period === "month" ? "%Y-%m" : "%Y") +
          "')";
  const conditions =
    p.filter < 0
      ? []
      : ["lower(CAST(c" + p.filter + " AS VARCHAR)) = lower(?)"];
  const args = p.filter < 0 ? [] : [p.value];
  if (p.filter >= 0 && cols[p.filter].type === "Number") {
    if (!numeric(p.value.trim())) throw Error("Use a number for this filter.");
    conditions[0] = "c" + p.filter + " = CAST(? AS DOUBLE)";
    args[0] = p.value.trim().replaceAll(",", "");
  }
  for (const f of filters) {
    if (
      !Number.isInteger(f.index) ||
      !cols[f.index] ||
      cols[f.index].type !== (f.month ? "Date" : "Text")
    )
      throw Error("Invalid dashboard filter");
    conditions.push(
      f.month
        ? "substr(CAST(c" + f.index + " AS VARCHAR), 1, 7) = ?"
        : "c" + f.index + " = ?",
    );
    args.push(f.value);
  }
  const sql =
    "SELECT " +
    label +
    " AS label,\n       " +
    expr +
    " AS amount, COUNT(*) AS matched\nFROM records" +
    (conditions.length ? "\nWHERE " + conditions.join(" AND ") : "") +
    (p.group >= 0
      ? "\nGROUP BY 1\nORDER BY " +
        (p.period === "none"
          ? "amount " +
            (p.order === "high" ? "DESC" : "ASC") +
            " NULLS LAST, label"
          : "label ASC NULLS LAST") +
        "\nLIMIT " +
        p.limit
      : "");
  return { sql, args };
}
// Nearest-neighbor intent classification on word and bigram features.
const examples: Record<Op, string[]> = {
  sum: [
    "total",
    "sum",
    "add up",
    "combined",
    "altogether",
    "how much",
    "sum up",
    "grand total",
  ],
  median: ["median", "middle value"],
  avg: [
    "average",
    "mean",
    "avg",
    "on average",
    "typical value",
    "arithmetic mean",
  ],
  count: [
    "count",
    "how many",
    "number of",
    "row count",
    "how many rows",
    "record count",
  ],
  distinct: [
    "distinct",
    "unique",
    "different",
    "how many distinct",
    "how many different",
    "how many unique",
    "count distinct",
    "unique count",
  ],
  min: ["minimum", "min", "smallest", "lowest", "least", "smallest value"],
  max: ["maximum", "max", "largest", "highest", "biggest", "largest value"],
};
function features(s: string) {
  const w = norm(s).split(" ").filter(Boolean);
  return new Set([...w, ...w.slice(1).map((v, i) => w[i] + " " + v)]);
}
const model = Object.entries(examples).flatMap(([op, phrases]) =>
  phrases.map((s) => ({ op: op as Op, tokens: features(s) })),
);
function classify(s: string) {
  const words = features(s);
  let best = 0,
    intent: Op | undefined;
  for (const { tokens, op } of model) {
    const score =
      [...tokens].filter((t) => words.has(t)).length /
      Math.sqrt(tokens.size * Math.max(1, words.size));
    if (score > best) {
      best = score;
      intent = op;
    }
  }
  return intent;
}
function match(text: string, cols: Column[]) {
  const use: number[] = [];
  let rest = " " + text + " ";
  for (const { i, s } of cols
    .map((c, i) => ({ i, s: norm(c.name) }))
    .sort((a, b) => b.s.length - a.s.length)) {
    const pattern = new RegExp(" " + s + "s?(?= )", "u");
    if (s && pattern.test(rest)) {
      use.push(i);
      rest = rest.replace(pattern, " ");
    }
  }
  return { use, rest: norm(rest) };
}
const help =
  "I can calculate totals, averages, medians, counts, unique counts, minimums and maximums. Name one column and optionally a group.";
export function interpret(
  question: string,
  cols: Column[],
  before?: Plan,
  rows?: string[][],
): Decision {
  let raw = question.trim().replace(/[?.!]+$/, "");
  raw = raw
    .replace(/^compare (.+?) (?:across|by|for each) (.+)$/i, "$1 by $2")
    .replace(
      /^(?:show (?:me )?)?(?:the )?(?:monthly )?trend (?:in|of|for) (.+)$/i,
      "$1 by month",
    )
    .replace(
      /^(?:how (?:did|has) )?(.+?) (?:changed?|trend|trended) over time$/i,
      "$1 by month",
    )
    .replace(/\bover time$/i, "by month")
    .replace(/\b(?:broken down|grouped) by\b/i, "by")
    .replace(/\bmiddle value\b/i, "median")
    .replace(/^what about (monthly|yearly)$/i, "now $1");
  // Resolve exact category names against local rows only.
  const category = raw.match(
    /^(what about|how about|only|(.+?) (?:in|for|from))\s+(.+)$/i,
  );
  if (category && rows && !/\bwhere\b/i.test(raw) && (category[2] || before)) {
    const key = category[3].toLowerCase();
    const matches = cols.flatMap((c, i) =>
      c.type === "Text" && rows.some((r) => r[i].toLowerCase() === key)
        ? [i]
        : [],
    );
    if (matches.length > 1)
      return {
        message: "Which field should I filter?",
        choices: matches.map(
          (i) =>
            (category[2] || "Show that") +
            " where " +
            cols[i].name +
            " = " +
            category[3],
        ),
      };
    if (matches.length === 1)
      raw =
        (category[2] || "Show that") +
        " where " +
        cols[matches[0]].name +
        " = " +
        category[3];
  }
  raw = raw
    .replace(/\bhow much did we sell\b/i, "total sales")
    .replace(/\btotal (orders|rows|records|transactions)\b/i, "count $1");
  if (
    /\b(?:sum|total|average|median|mean|count|minimum|maximum|avg)\s+(?:and|or)\s+(?:sum|total|average|median|mean|count|minimum|maximum|avg)\b/i.test(
      raw,
    )
  )
    return { message: "Ask for one calculation at a time." };
  const where = raw.match(/\s+where\s+(.+?)\s*(?:=|\bis\b)\s*(.+)$/i);
  const q = norm(where ? raw.slice(0, where.index) : raw);
  if (/\b(forecast|predict)\b/.test(q))
    return {
      message:
        "Forecasting is not supported. I can summarize historical values by month if you have a Date column.",
    };
  if (/\bwhy\b/.test(q))
    return {
      message:
        "I cannot establish a cause from these rows. Try comparing the totals by group or month.",
    };
  if (
    !q ||
    /[;<>%]|https?:/i.test(raw) ||
    /\b(forecast|predict|why|percentile|growth|compare|difference|ratio|percentage|percent|correlation|drop|delete|sql|select|join|update|insert|export|yesterday|last|previous|quarter|between|excluding|except|minus|versus|vs)\b/.test(
      q,
    )
  )
    return { message: help };
  const follow =
    !!before &&
    (/^(and |now |instead |what about|how about|break|split|group|show that|by |filter |same |do that|make |use |change |top |bottom )/.test(
      q,
    ) ||
      /\b(it|that|those|instead|same)\b/.test(q) ||
      /^(average|avg|median|mean|sum|total|count|minimum|maximum|monthly|yearly)$/.test(
        q,
      ));
  const p = { ...(follow ? before! : initial) };
  if (where) {
    p.filter = cols.findIndex((c) => norm(c.name) === norm(where[1]));
    p.value = where[2].replace(/^["']|["']$/g, "").trim();
    if (p.filter < 0 || !p.value)
      return {
        message: "Use “where Column = value” with a column in this data.",
      };
  }
  const nums = cols.flatMap((c, i) => (c.type === "Number" ? [i] : []));
  const dates = cols.flatMap((c, i) => (c.type === "Date" ? [i] : []));
  const choices = (prefix: string) =>
    cols.slice(0, 8).map((c) => prefix + c.name);
  const rank = q.match(/\b(top|bottom)\s*(\d+)?\b/);
  const ranked =
    !!rank ||
    /\bwhich\b.*\b(highest|most|lowest|least|best|largest|smallest)\b/.test(q);
  if (ranked) {
    p.order = /\b(bottom|lowest|least|smallest)\b/.test(q) ? "low" : "high";
    p.limit = rank ? Number(rank[2] || 5) : 1;
    if (p.limit < 1 || p.limit > 50)
      return { message: "Choose between 1 and 50 groups." };
  }
  const parts = q.split(/\b(?:by|per|across|for each)\b/).map((x) => x.trim());
  if (parts.length > 2)
    return { message: "Choose a single grouping column for this chart." };
  let left = parts[0],
    right = parts[1];
  if (
    rank &&
    right &&
    match(left, cols).use.length &&
    match(right, cols).use.some((i) => cols[i].type === "Number")
  )
    [left, right] = [right, left.replace(/^(top|bottom)\s*\d*\s*/, "")];
  if (right && /\b(in|for|from|during)\s+\d{4}\b/.test(right))
    return {
      message:
        "Use the dashboard date filter before asking about a specific year.",
    };
  const time =
    /\b(monthly|yearly|annually)\b/.test(q) ||
    /^(month|year)$/.test(right || "");
  if (time) {
    if ((right && right !== "month" && right !== "year") || ranked)
      return {
        message:
          "Ask for one time grouping at a time, such as “Total sales by month”.",
      };
    if (dates.length !== 1)
      return {
        message:
          "I need exactly one Date column to group by month or year. Check your column types.",
      };
    p.group = dates[0];
    p.period = q.includes("month") ? "month" : "year";
    p.limit = 50;
  } else if (right !== undefined) {
    const { use, rest } = match(right, cols);
    if (
      use.length !== 1 ||
      rest.replace(/\b(instead|please|now)\b/g, "").trim()
    )
      return {
        message: "Which column should I group by?",
        choices: choices(left + " by "),
      };
    p.group = use[0];
    p.period = "none";
    if (!ranked) {
      p.limit = 10;
      p.order = "high";
    }
  }
  const { use, rest } = match(left, cols);
  const textFields = use.filter((i) => cols[i].type !== "Number");
  if (ranked && right === undefined && textFields.length === 1) {
    p.group = textFields[0];
    p.period = "none";
  }
  if (ranked && p.group < 0)
    return {
      message: "Which column should I rank?",
      choices: choices(q + " by "),
    };
  if (/\b(overall|ungrouped)\b/.test(q) && !right) {
    p.group = -1;
    p.period = "none";
  }
  const unknown = rest
    .replace(/\b(top|bottom) \d+\b/g, "")
    .split(" ")
    .filter(
      (w) =>
        w &&
        !/^(a|an|the|of|in|is|was|were|to|for|our|my|all|me|please|can|you|could|give|find|get|show|calculate|tell|what|whats|which|has|had|with|are|did|we|have|do|make|now|and|instead|about|break|down|split|group|it|that|those|this|same|use|change|filter|overall|ungrouped|value|values|most|best|top|bottom|per|monthly|yearly|annually|rows?|records?|transactions?|orders?|how|much|many|number|different|unique|distinct|median|mean|average|avg|arithmetic|typical|min|max|minimum|maximum|smallest|lowest|least|highest|biggest|largest|sum|up|add|total|combined|altogether|count|sales|revenue|grand)$/.test(
          w,
        ),
    );
  if (unknown.length)
    return {
      message:
        "I could not match “" +
        unknown.join(" ") +
        "” to a field or calculation. Use exact column names. For filters try “where Region = Europe”.",
    };
  const hints = rest
    .replace(/\b(orders?|sales|revenue)\b/g, "")
    .replace(
      ranked ? /\b(highest|most|lowest|least|largest|smallest)\b/g : /$^/g,
      "",
    );
  let op = classify(hints);
  if (/\b(distinct|unique|different)\b/.test(rest)) op = "distinct";
  if (
    /\b(average|avg|median|mean)\b/.test(hints) &&
    /\b(sum|total|maximum|minimum)\b/.test(hints)
  )
    return { message: "Please ask for one calculation at a time." };
  const metrics = use.filter((i) => cols[i].type === "Number");
  if (
    !op &&
    /\b(orders?|rows?|records?|transactions?)\b/.test(rest) &&
    !metrics.length &&
    !/\bsales\b/.test(rest)
  )
    op = "count";
  if (!op && (/\b(sales|revenue)\b/.test(rest) || metrics.length))
    op =
      follow &&
      metrics.length &&
      ["sum", "min", "max", "avg", "median"].includes(p.op)
        ? p.op
        : "sum";
  if (!op && follow) op = p.op;
  if (!op && right && left === "")
    return {
      message: "What should I calculate for each group?",
      choices: [
        "Count rows by " + right,
        ...nums
          .slice(0, 5)
          .map((i) => "Total " + cols[i].name + " by " + right),
      ],
    };
  if (!op) return { message: help };
  p.op = op;
  if (op === "count") {
    if (use.some((i) => i !== p.group))
      return {
        message: "Count per value or count unique values?",
        choices: [
          "Count rows by " + cols[use[0]].name,
          "Count distinct " + cols[use[0]].name,
        ],
      };
    p.metric = -1;
  } else if (op === "distinct") {
    if (use.length !== 1)
      return {
        message: "Which column should I count unique values in?",
        choices: choices("Count distinct "),
      };
    p.metric = use[0];
  } else {
    if (textFields.some((i) => i !== p.group))
      return {
        message:
          "This calculation needs a Number column. You can change the type in the preview.",
      };
    const money = nums.filter((i) =>
      /\b(sales|revenue|amount|price|value)\b/.test(norm(cols[i].name)),
    );
    const candidates = metrics.length
      ? metrics
      : /\b(sales|revenue|order value)\b/.test(rest)
        ? money
        : nums;
    const reuse =
      !metrics.length &&
      follow &&
      p.metric >= 0 &&
      cols[p.metric].type === "Number";
    if (!reuse) {
      if (candidates.length === 1) p.metric = candidates[0];
      else if (!candidates.length)
        return {
          message:
            "I need a matching numeric column. Check your column names and types.",
        };
      else
        return {
          message: "Which numeric column should I use?",
          choices: candidates
            .slice(0, 8)
            .map(
              (i) =>
                operations[op!] +
                " " +
                cols[i].name +
                (p.group >= 0
                  ? " by " +
                    (p.period === "none" ? cols[p.group].name : p.period)
                  : "") +
                (where ? where[0] : ""),
            ),
        };
    }
  }
  try {
    return { plan: validate(p, cols) };
  } catch {
    return { message: help };
  }
}
