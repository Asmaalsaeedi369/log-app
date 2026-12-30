// POST /api/summary  { "wellId": "<uuid>" }
//
// Writes a short AI summary of one well's results. This runs on the server
// only, so the AI key never reaches the browser.
//
// - The caller must be signed in.
// - Each user may ask 10 times an hour and 30 times a day.
// - The server loads the user's own well (row level security applies),
//   recalculates the results itself and sends only those results to the AI.
//   Numbers sent by the browser are never used.
// - The answer is rejected if it contains a number that was not sent.

import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { buildFacts, checkSummary, summaryPrompt, SUMMARY_SYSTEM } from "@/lib/ai-summary";
import { computeWell } from "@/lib/quicklook";
import { supabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { loadWell } from "@/lib/wells-db";

const MODEL = "claude-opus-5-6";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (status: number, code: string, message: string) =>
  NextResponse.json({ error: code, message }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  // Only this site's own pages may call the route.
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return fail(403, "forbidden", "This request is not allowed.");
  }
  if (!supabaseConfigured) return fail(503, "not-set-up", "Login is not set up.");

  // 1. Signed in? getClaims checks the session's signature.
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return fail(401, "signed-out", "Log in to get a summary.");

  // 2. A valid request?
  let wellId: unknown;
  try {
    // The body is read as text and measured, not trusted from a header.
    const length = Number(request.headers.get("content-length") ?? "0");
    if (length > 1000) return fail(413, "too-large", "The request is too large.");
    const body = await request.text();
    if (body.length > 1000) return fail(413, "too-large", "The request is too large.");
    wellId = (JSON.parse(body) as { wellId?: unknown } | null)?.wellId;
  } catch {
    return fail(400, "bad-request", "The request could not be read.");
  }
  if (typeof wellId !== "string" || !UUID.test(wellId)) {
    return fail(400, "bad-request", "The well id is not valid.");
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return fail(503, "not-set-up", "The AI summary is not set up on this server yet.");
  }

  // 3. The user's own well. Another user's well is simply not found.
  const well = await loadWell(supabase, wellId);
  if (!well) return fail(404, "not-found", "This well could not be found.");

  // 4. Under the limit? The database checks and records the request in one step.
  const claim = await supabase.rpc("claim_ai_summary");
  if (claim.error) return fail(503, "limit-check-failed", "Could not check your limit. Try again.");
  if (claim.data !== true) {
    return fail(429, "limit", "The limit has been reached: 10 summaries an hour and 30 a day for each user, and a daily limit for the whole site. Try again later.");
  }

  // 5. Results are calculated here, by the tested calculation code.
  const facts = buildFacts(well, computeWell(well));

  // 6. Ask the AI to put those results into words.
  let text = "";
  try {
    const client = new Anthropic({ timeout: 45_000, maxRetries: 1 });
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: SUMMARY_SYSTEM,
      messages: [{ role: "user", content: summaryPrompt(facts) }],
    });
    if (response.stop_reason !== "end_turn") {
      return fail(502, "ai-failed", "The AI did not finish the summary. Try again.");
    }
    for (const block of response.content) {
      if (block.type === "text") text += block.text;
    }
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      return fail(503, "not-set-up", "The AI summary is not set up correctly on this server.");
    }
    if (error instanceof Anthropic.RateLimitError) {
      return fail(503, "ai-busy", "The AI service is busy. Try again in a minute.");
    }
    // Do not pass the AI service's own error text on to the browser.
    return fail(502, "ai-failed", "Could not get a summary. Your results are not affected.");
  }

  // 7. Reject an answer with a number that was not in the results.
  const check = checkSummary(text, facts);
  if (!check.ok) {
    return fail(502, "check-failed", "The summary did not pass the number check, so it is not shown. Try again.");
  }

  return NextResponse.json({ summary: text.trim() }, { headers: { "Cache-Control": "no-store" } });
}
