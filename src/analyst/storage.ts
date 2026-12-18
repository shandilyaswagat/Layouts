import { aggregate } from "./schema.ts";
import { card, cap } from "./dashboard.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Config, Item } from "./schema.ts";
export type LayoutStorage = {
  items: Item[];
  add: (c: Config) => Promise<string>;
  update: (id: string, c: Config) => Promise<void>;
  remove: (id: string) => Promise<void>;
};
export function usable(item: Item): boolean {
  try {
    const { id, config: c } = item;
    if (
      typeof id !== "string" ||
      !id ||
      typeof c.name !== "string" ||
      typeof c.sheet !== "string" ||
      !Array.isArray(c.columns) ||
      !c.columns.every(
        (col) =>
          typeof col.name === "string" &&
          ["Number", "Text", "Date"].includes(col.type),
      )
    )
      return false;
    aggregate(c);
    if (c.demo && c.columns.length !== 6) return false;
    if (c.dashboard !== undefined) {
      if (!Array.isArray(c.dashboard) || c.dashboard.length > cap) return false;
      for (const x of c.dashboard) {
        card(x.plan, c.columns);
        if (
          typeof x.name !== "string" ||
          !["Number", "Line", "Table", "Bar"].includes(x.style) ||
          !Number.isInteger(x.width) ||
          x.width < 1 ||
          x.width > 6
        )
          return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}
export async function browserStorage(): Promise<LayoutStorage> {
  const key = "theanalyst.device.v1";
  const read = (): Item[] => JSON.parse(localStorage.getItem(key) || "[]");
  const write = (items: Item[]) =>
    localStorage.setItem(key, JSON.stringify(items));
  return {
    items: read().filter(usable),
    add: async (config) => {
      const id = crypto.randomUUID();
      write([{ id, config }, ...read()]);
      return id;
    },
    update: async (id, config) => {
      const items = read();
      if (!items.some((x) => x?.id === id)) throw Error("View missing");
      write([{ id, config }, ...items.filter((i) => i?.id !== id)]);
    },
    remove: async (id) => write(read().filter((i) => i?.id !== id)),
  };
}

// Allow only dashboard metadata across the network boundary.
export function settings({
  name,
  sheet,
  columns,
  group,
  measure,
  op,
  demo,
  dashboard,
}: Config): Config {
  return {
    name,
    sheet,
    columns: columns.map(({ name, type }) => ({ name, type })),
    group,
    measure,
    op,
    demo,
    dashboard: dashboard?.map(({ name, width, style, plan }) => {
      const { op, metric, group, period, limit, order } = plan;
      return {
        name,
        width,
        style,
        plan: {
          op,
          metric,
          group,
          period,
          limit,
          order,
          filter: -1,
          value: "",
        },
      };
    }),
  };
}

export async function accountStorage(
  db: SupabaseClient,
  owner: string,
): Promise<LayoutStorage> {
  const table = () => db.from("analyses");
  const { data, error } = await table()
    .select("id,config")
    .eq("owner", owner)
    .order("created", { ascending: false });
  if (error) throw error;
  return {
    items: data.filter(usable),
    async add(config) {
      const { data, error } = await table()
        .insert({ owner, config: settings(config) })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    async update(id, config) {
      const { error } = await table()
        .update({ config: settings(config) })
        .eq("owner", owner)
        .eq("id", id)
        .select("id")
        .single();
      if (error) throw error;
    },
    async remove(id) {
      const { error } = await table()
        .delete()
        .eq("owner", owner)
        .eq("id", id)
        .select("id")
        .single();
      if (error) throw error;
    },
  };
}
