import { createClient, type User } from "@supabase/supabase-js";
import { createContext, useEffect, useState } from "react";

// This public client identifier ships to browsers. Data access is enforced by RLS.
const url =
  import.meta.env.VITE_SUPABASE_URL ||
  "https://gnmlfjpuccigsadbatvz.supabase.co";
const key =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_QjCxZYjPRVhnsb99r9bt5Q_bG7-EOKF";
export const client =
  typeof window !== "undefined" && key.startsWith("sb_publishable_")
    ? createClient(url, key, { auth: { flowType: "pkce" } })
    : null;

export const Account = createContext<User | null>(null);
export function useAccountSession() {
  const [user, setUser] = useState<User | null | undefined>();
  useEffect(() => {
    if (!client) {
      setUser(null);
      return;
    }
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_, session) =>
      setUser(session?.user ?? null),
    );
    return () => subscription.unsubscribe();
  }, []);
  return user;
}
