import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL, supabaseConfigured } from "./config";

// Pages that need a signed-in user.
const PROTECTED = ["/wells", "/upload", "/reset"];

const isProtected = (path: string) =>
  PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));

// Runs before every page request. It refreshes the session cookies, sends
// signed-out visitors to the login page, and sends signed-in users past it.
export async function updateSession(request: NextRequest) {
  const path = request.nextUrl.pathname;

  if (!supabaseConfigured) {
    // No project connected yet: only the login page can be shown.
    if (isProtected(path)) return NextResponse.redirect(new URL("/login", request.url));
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers ?? {}).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });

  // Do not run code between createServerClient and getClaims. getClaims
  // checks the session's signature, so a forged cookie does not pass.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);

  const redirect = (to: string) => {
    const next = NextResponse.redirect(new URL(to, request.url));
    // Keep any refreshed session cookies on the redirect.
    response.cookies.getAll().forEach((cookie) => next.cookies.set(cookie));
    return next;
  };

  if (!signedIn && isProtected(path)) return redirect("/login");
  if (signedIn && path === "/login") return redirect("/wells");
  return response;
}
