// Where a confirm or reset link may send the user afterwards. Only these
// pages are accepted. A free-form path is not safe: "/\evil.example" starts
// with one slash, but a browser reads it as another site.
const NEXT_PAGES = ["/wells", "/reset"];

export function nextPage(wanted: string | null): string {
  return wanted !== null && NEXT_PAGES.includes(wanted) ? wanted : "/wells";
}
