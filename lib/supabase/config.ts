// The Supabase project URL and publishable key. Both are public by design:
// they only identify the project. Row level security protects the data.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

// False until .env.local has been filled in.
export const supabaseConfigured = SUPABASE_URL !== "" && SUPABASE_KEY !== "";

export const LAS_BUCKET = "las-files";
