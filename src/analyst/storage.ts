import type { Config, Item } from "./schema.ts";
export type LayoutStorage = {
  items: Item[];
  add: (c: Config) => Promise<string>;
  update: (id: string, c: Config) => Promise<void>;
  remove: (id: string) => Promise<void>;
};
export async function browserStorage(): Promise<LayoutStorage> {
  const key = "theanalyst.device.v1";
  const read = (): Item[] => JSON.parse(localStorage.getItem(key) || "[]");
  const write = (items: Item[]) =>
    localStorage.setItem(key, JSON.stringify(items));
  return {
    items: read(),
    add: async (config) => {
      const id = crypto.randomUUID();
      write([{ id, config }, ...read()]);
      return id;
    },
    update: async (id, config) => {
      const items = read();
      if (!items.some((x) => x.id === id)) throw Error("View missing");
      write([{ id, config }, ...items.filter((i) => i.id !== id)]);
    },
    remove: async (id) => write(read().filter((i) => i.id !== id)),
  };
}
