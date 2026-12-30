import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";

// Supabase client for the browser. The session is kept in cookies.
export function createClient() {
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
}
