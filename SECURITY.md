# Security check (Stage 6)

Reviewed on 30 December 2026. All well data in this project is synthetic.

## What was reviewed

- The server code: the AI summary route, the email-link route and the
  session check that runs before every page.
- The LAS file reader, which runs in the browser and on the server.
- The database: tables, row level security, storage rules, functions, grants.
- The live site's response headers and its behaviour when signed out.
- The Git history, for secret keys.
- The dependencies (`npm audit --omit=dev`: 0 known vulnerabilities).
- Supabase's own security advisor.

Only real findings are listed. Each one was reproduced or read directly in
the code or settings.

## Findings fixed

### 1. A crafted LAS file could freeze the file reader (high)

- **What:** two patterns that read LAS header lines got extremely slow on one
  long line. A `FORMATION:` line with 5,000 spaces took 36 seconds to read; one
  with 10,000 took over 5 minutes.
- **Risk:** a signed-in user could upload such a file (a few kilobytes) and
  then call the AI summary route for it. Each call tied up a server function
  until it timed out, before the summary limit was counted, so it could be
  repeated without limit. It also froze that user's own browser tab.
- **Fix:** header lines longer than 400 characters are ignored. The reader
  also now refuses files over 5 MB, more than 100,000 depth steps or more than
  200 curves, and keeps at most 100 formations (`lib/las.ts`).
- **How tested:** unit tests read files with a 200,000-character header line
  and a 200,000-character curve line in under a second, and check each limit
  (`lib/las.test.ts`). The old pattern was timed separately to confirm the
  problem.

### 2. AI cost was limited per user, but sign-up is open (high)

- **What:** each user is limited to 10 summaries an hour and 30 a day, but
  anyone can create accounts, and sign-up does not confirm the email address.
- **Risk:** someone could create many accounts and run up the bill on the
  Anthropic account behind the AI summary.
- **Fix:** the database function that counts summaries now also stops at 200
  summaries a day for the whole site
  (`supabase/migrations/20261231000000_security_hardening.sql`).
- **How tested:** in the database, in a transaction that was rolled back: with
  199 summaries recorded that day a user was allowed one; a brand-new user
  was then refused; after the records were aged two days the user was allowed
  again.
- **Still to do by the owner:** see "Left open" 1 and 2.

### 3. An email link could send the user to another site (medium)

- **What:** after a confirm or reset link, the app sends the user to the page
  named in the link's `next` value. The check accepted any path starting with
  one `/`. Browsers read `/\evil.example` as another site, so it passed.
- **Risk:** a real QuickLook email link could be made to end on a look-alike
  site that asks for the password. It needed a valid link for that user, so
  it could not be used on its own.
- **Fix:** only `/wells` and `/reset` are accepted; anything else goes to
  `/wells` (`lib/next-page.ts`).
- **How tested:** unit tests with nine hostile values, each checked to stay on
  the site (`lib/next-page.test.ts`). Before the fix, the same check resolved
  `/\evil.example` to `https://evil.example/`. On a local production build a
  link with a bad token and a hostile `next` went to `/auth/error`.
- **Not tested:** a full run with a real email link.

### 4. No browser security headers (medium)

- **What:** the site sent only the HTTPS header that Vercel adds. There was no
  content security policy and nothing to stop another site showing QuickLook
  inside a frame.
- **Risk:** another site could frame the app and trick a signed-in user into
  clicking (for example "Delete well"). If a script injection bug were ever
  added, nothing would limit what it could load or where it could send data.
- **Fix:** every response now has a content security policy (own site and the
  Supabase project only, no frames, no plugins), `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, a referrer policy and a permissions
  policy (`next.config.ts`).
- **How tested:** on a local production build the headers were present on
  pages and files. The wells list and a Results screen loaded while signed in
  with no blocked requests in the browser console.
- **Limit:** scripts and styles still allow `'unsafe-inline'`, which Next.js
  needs without a per-request nonce. The policy blocks outside scripts and
  outside connections, not inline script.

### 5. Small hardening (low)

- **What and fix:** the AI route trusted the request's stated size; it now
  measures the body. Signed-in users held table rights the app never uses
  (truncate, references, trigger) on `wells`; these were removed.
- **Risk:** none known. Truncate was not reachable through the API.
- **How tested:** truncate as a signed-in user is refused in the database.

## Left open (the owner's decision)

1. **Sign-up does not confirm the email address (medium).** Anyone can create
   an account with any address, including someone else's, and the sign-up
   form says when an address already has an account. Fix: in Supabase, turn on
   Authentication > Sign In / Providers > Email > Confirm email. The app
   already handles the confirm link. This setting is shared with the other
   app in the same Supabase project.
2. **No spend limit on the AI key is known to be set (medium).** The site-wide
   limit caps requests, not money. Fix: set a monthly spend limit in the
   Claude Console.
3. **No limit on how many wells a user stores (low).** Each file is limited to
   5 MB, but a user can upload many, and the free plan has 1 GB. Not fixed:
   a count limit on the table would not stop direct uploads to the user's own
   storage folder.
4. **Leaked-password protection is off (low).** Supabase's advisor reports
   it. The sign-up form asks for 8 characters, but the minimum length set on
   the server was not checked and may be lower. Fix: Authentication > Policies in Supabase (leaked
   password protection needs a paid plan).
5. **The Supabase project is shared with another app (low).** An account made
   for that app can also log in to QuickLook. It would see only its own
   (empty) well list.
6. **A formation or well name can carry words to the AI (low).** Names are cut
   to 40 plain characters, and the answer is rejected if it contains a link,
   markup or a number that was not sent. A user can still influence the
   wording of their own summary, and a number typed into a name becomes an
   allowed number in that summary. It affects no one else.

## Checked and found sound

- **User B cannot open user A's well or file.** Tested in Stage 3 with two
  test users (read, change, delete, insert as A, upload into A's folder, and
  signed-out access were all refused). The rules were read again in this
  review and are unchanged.
- **No secret keys in the browser or in GitHub.** The Git history was searched
  for Anthropic keys, Supabase secret keys, tokens and private keys: none.
  Only `.env.example` (placeholders) was ever committed. The browser receives
  only the Supabase publishable key, which is meant to be public.
- **The AI key stays on the server.** It is read only in
  `app/api/summary/route.ts`. Errors from the AI service are not passed on to
  the browser.
- **The AI route** refuses signed-out callers (401), a forged session cookie
  (401), another site's origin (403) and other methods (405).
- **Pages that need login** redirect signed-out visitors to the login page.
- **A wrong file** shows a clear message and does not crash.
- **Text from LAS files** is shown as text, never as HTML.

## Not covered

- Supabase's and Vercel's own platforms and account security (passwords and
  two-step login on those accounts).
- Sign-up, login and password-reset rate limits, which are Supabase defaults
  and were not tested.
- A real AI summary under attack conditions (for example, many at once).
