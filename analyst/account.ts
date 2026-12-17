import type { Config, Item } from "./schema.ts";
export type Account = {
  user: string;
  items: Item[];
  mode: "local" | "site" | "google" | "visitor";
  add?: (c: Config) => Promise<string>;
  update?: (id: string, c: Config) => Promise<void>;
  remove?: (id: string) => Promise<void>;
  login?: () => Promise<void>;
  logout?: () => Promise<void>;
};
function device(): Account {
  const key = "theanalyst.device.v1";
  const read = (): Item[] => JSON.parse(localStorage.getItem(key) || "[]");
  const write = (items: Item[]) =>
    localStorage.setItem(key, JSON.stringify(items));
  return {
    mode: "local",
    user: "This browser",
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
export async function account(): Promise<Account> {
  const url = import.meta.env.VITE_SUPABASE_URL,
    key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (url && key) {
    const { createClient } = await import("@supabase/supabase-js");
    const client = createClient(url, key);
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (!data.session)
      return {
        user: "Guest",
        items: [],
        mode: "visitor",
        login: async () => {
          const { error } = await client.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: new URL("?workspace=1", location.origin + import.meta.env.BASE_URL).href },
          });
          if (error) throw error;
        },
      };
    const uid = data.session.user.id;
    client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (session && session.user.id !== uid))
        location.reload();
    });
    const { data: items, error: err } = await client
      .from("analyses")
      .select("id,config")
      .order("created", { ascending: false });
    if (err) throw err;
    return {
      mode: "google",
      user: data.session.user.email || "My account",
      items,
      logout: async () => {
        const { error } = await client.auth.signOut();
        if (error) throw error;
        location.reload();
      },
      add: async (config) => {
        const { data, error } = await client
          .from("analyses")
          .insert({ config })
          .select("id")
          .single();
        if (error) throw error;
        return data.id;
      },
      update: async (id, config) => {
        const { error } = await client
          .from("analyses")
          .update({ config })
          .eq("id", id)
          .select("id")
          .single();
        if (error) throw error;
      },
      remove: async (id) => {
        const { error } = await client.from("analyses").delete().eq("id", id);
        if (error) throw error;
      },
    };
  }
  return device();
}
