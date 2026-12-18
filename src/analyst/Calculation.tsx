import { compile, type Filter, type Plan } from "./analyst.ts";
import type { Column } from "./schema.ts";
export function Calculation({
  plan,
  columns,
  filters,
}: {
  plan: Plan;
  columns: Column[];
  filters?: Filter[];
}) {
  const sql = compile(plan, columns, filters);
  return (
    <div className="calculation">
      <h3>Read-only SQL</h3>
      <pre>{sql.sql}</pre>
      {sql.args.map((v, i) => (
        <p key={i}>
          Parameter {i + 1} = {v}
        </p>
      ))}
      {(plan.metric >= 0 ||
        plan.group >= 0 ||
        plan.filter >= 0 ||
        !!filters?.length) && <h3>Fields used</h3>}
      {columns.map(
        (c, i) =>
          ([plan.group, plan.metric, plan.filter].includes(i) ||
            filters?.some((f) => f.index === i)) && (
            <div className="field" key={i}>
              <code>c{i}</code>
              {c.name}
              <span>{c.type}</span>
            </div>
          ),
      )}
      <p>
        Row count includes every matching row. Other calculations skip missing
        values.
      </p>
    </div>
  );
}
