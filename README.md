# QuickLook

A phone-first web app that gives a petrophysicist a fast first look at a well:
upload LAS files, view the curves, and get quick-look results (Vsh, porosity,
Sw and net pay) with parameters and cutoffs set per formation.

This is a capstone project. **All data is synthetic (made up).**

## Status

| Stage | What | State |
| --- | --- | --- |
| 1 | Clickable screens with sample data | Done |
| 2 | Calculations, unit tests, synthetic LAS wells | Done |
| 3 | Supabase login and private data | Done (login in the browser still to be tested by hand) |
| 4 | Deploy to Vercel | Done: https://quicklook-tau.vercel.app |
| 5 | AI summary | Code done and deployed checks pass; needs the API key, then a test by hand |
| 6 | Security check | Not started |

Login, the wells table and file storage use Supabase. The AI summary is
written by Claude through a server route.

## Login and private data (Stage 3)

- **Login:** email and password with Supabase Auth: sign up, log in, log out
  and password reset by email. The session is kept in cookies.
- **Protected pages:** `proxy.ts` checks the session on every request. Signed-out
  visitors to My Wells, Upload, a well or its results are sent to the login page.
- **Wells table:** one row per well with a `user_id`, the well name, the file
  path and the formations with their parameters.
- **Private bucket:** each LAS file is stored in the private `las-files` bucket
  as `<user id>/<well id>.las`, at most 5 MB.
- **Row level security:** on both the table and the bucket, a signed-in user
  can read, add, change and delete only their own rows and files. Signed-out
  visitors can reach nothing.
- The SQL for all of this is in `supabase/migrations/`.

### How it was tested

A database test created two test users, A and B, and acted as each in turn.
Everything was rolled back afterwards, so no test data was left.

| Check | Result |
| --- | --- |
| A sees own well and file | Yes |
| B sees A's wells or files | 0 rows |
| B changes or deletes A's well | 0 rows changed |
| B adds a well in A's name | Refused |
| B adds a row that points at A's file | Refused |
| B uploads into, moves or deletes in A's folder | Refused |
| Signed-out visitor reads wells or files | Refused |

Sign up, log in, log out and password reset in the browser were not tested
automatically.

### Shared Supabase project

The free plan allows two projects, so QuickLook shares one Supabase project
with another app of the same owner. QuickLook uses only the `wells` table and
the `las-files` bucket. The two apps share user accounts: an account made in
one can log in to the other, but row level security still limits each user to
their own rows and files. Sign-up does not need email confirmation in this
project.

### Set up

1. Copy `.env.example` to `.env.local` and fill in the project URL and the
   publishable key. `.env.local` is ignored by Git.
2. Apply the SQL in `supabase/migrations/` to the project.
3. In the Supabase dashboard, under Authentication > URL Configuration, the
   Site URL must be the address of the app (`http://localhost:3000` on your
   computer; the Vercel address after Stage 4).

Only the publishable key is used. No secret key is needed by this app, and
none should ever be put in a `NEXT_PUBLIC_` variable or committed.

## Live site (Stage 4)

**https://quicklook-tau.vercel.app**

- The code is on GitHub (`Asmaalsaeedi369/log-app`, public) and the Vercel
  project `quicklook` is linked to it. Every push to `main` deploys again.
- Vercel holds two settings, `NEXT_PUBLIC_SUPABASE_URL` and
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Both are public by design. No secret
  key is used.
- In Supabase, under Authentication > URL Configuration, the Site URL should
  be `https://quicklook-tau.vercel.app` and Redirect URLs should include
  `https://quicklook-tau.vercel.app/**` and `http://localhost:3000/**`.
  Password reset emails need this.

Checked on the live site without logging in: the login page loads, My Wells,
Upload, a well and its results all redirect to login, no `.env` file is
served, and the browser code contains only the publishable key. Git history
was scanned for secret keys before the push and none were found.

## AI summary (Stage 5)

"Explain these results" on the Results screen asks Claude for a short summary.

- **Server only.** The browser calls `POST /api/summary` with the well's id
  and nothing else. The Anthropic key is read on the server from
  `ANTHROPIC_API_KEY` and never reaches the browser.
- **Login required.** The route checks the session's signature. Signed-out
  requests get 401.
- **Per-user limit.** 10 summaries an hour and 30 a day for each user. The
  database checks the limit and records the request in one step
  (`claim_ai_summary()`); users cannot add, change or delete those records.
- **Only calculated results are sent.** The server loads the user's own well,
  recalculates with the tested calculation code and sends net pay, averages,
  formations and pay intervals. No log curves, no file, no parameters and
  nothing about the user are sent. Numbers from the browser are never used.
- **The AI does not calculate or invent numbers.** Every number is formatted
  before it is sent, the instructions forbid calculating, and the answer is
  thrown away if it contains any number that was not sent.
- Well and formation names are cut to 40 ordinary characters before sending.
- The summary is labelled "AI-generated. Check before use."

Model: `claude-opus-5-6`, low effort, with Anthropic's default fallback if the
model declines. This model needs 30-day data retention on the Anthropic
account (the default).

### Set up

- On Vercel: Settings > Environment Variables > add `ANTHROPIC_API_KEY` as
  **Sensitive** for Production, then redeploy.
- On your computer: `ant auth login`   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart

Without a key the button shows "The AI summary is not set up on this server
yet" and everything else works.

### How it was tested

- Unit tests (`lib/ai-summary.test.ts`): what is sent contains results only;
  an answer with an invented, calculated or comma-hidden number is rejected;
  names are cleaned.
- Database test with two test users, rolled back: 10 requests allowed and the
  next refused; a user cannot insert, delete or backdate records; each user
  has their own allowance; requests older than an hour stop counting; the
  daily limit applies; signed-out calls are refused.
- Route: signed out 401, forged session cookie 401, another site's origin
  403, GET 405.
- **Not tested:** a real summary from the AI, because no API key was
  available and the login cannot be automated.

## Calculations and tests

All calculations are in one file, `lib/quicklook.ts`. Run the tests with:

```
npm test
```

- `lib/quicklook.test.ts`: the formulas, limits, cutoffs, missing values, rock
  types and net pay. It starts with a worked example you can check by hand:
  GR 45, RT 20, RHOB 2.32, NPHI 0.20 with the default parameters gives
  Vsh 0.25, PHIT 0.20, PHIE 0.15, Sw 0.333, and is pay.
- `lib/las.test.ts`: the LAS 2.0 reader, including NULL values, metres to feet,
  and the files it must reject.
- `lib/samples.test.ts`: the synthetic wells from file to result (the clear-pay
  well shows pay; the water and shale wells show none).

Formulas, each with the formation's own parameters:

```
Vsh  = (GR - GRclean) / (GRshale - GRclean)        limited to 0-1
PHID = (RHOma - RHOB) / (RHOma - RHOfl)
PHIT = (PHID + NPHI) / 2                           limited to 0-0.40 (total porosity)
PHIE = PHIT - Vsh x PHITshale, limited to 0-PHIT   (effective porosity)
Sw   = ((a x Rw) / (PHIE^m x RT))^(1/n)            limited to 0-1; 1 if PHIE < 0.01
Pay  = Vsh <= Vsh cutoff, PHIE >= porosity cutoff and Sw <= Sw cutoff
Net pay = number of pay samples x depth step
```

**KTH, the gamma ray without uranium.** A LAS file may have a KTH curve (also
read under the names CGR, HCGR, GRKT and KTHGR). It is drawn dashed on the GR
track. Each formation chooses "Vsh from" GR or KTH on Results; a file with KTH
starts on KTH. GR clean and GR shale then apply to that curve, and changing
the choice picks GR shale and PHIT shale again. A well with no KTH curve
always uses GR. FALCON-9 shows the difference: its uranium-rich sand is pay
with KTH and is missed with total GR.

**Shale values picked from the log.** When a file is loaded, each formation
gets its own GR shale and PHIT shale:

- GR shale is the middle GR value of the shaly half of the formation (above
  the midpoint between its 5% and 95% GR values). A formation with less than
  30 API of GR contrast uses the whole well instead.
- PHIT shale is the middle total porosity of the samples with Vsh of 0.9 or
  more, in the formation or, if it has too few, in the whole well.
- If the log has no clear shale, the defaults stay (GR shale 120, PHIT shale
  0.20). GR clean is not picked.

The "Pick GR shale and PHIT shale from the log" button on Results repeats the
pick for one formation. Wells saved before this change keep their saved GR
shale until the button is used. These are quick-look picks: check them
against the log before trusting them.

Defaults: GRclean 20, GRshale 120, RHOma 2.65, RHOfl 1.0, a 1, m 2, n 2,
Rw 0.05, cutoffs Vsh 0.40, PHIE 0.10, Sw 0.50. A LAS NULL is a missing value:
nothing is calculated from it and it is never pay. Net pay assumes a regular
depth step.

## Conventions

- Depth is in feet. A LAS file in metres is converted to feet.
- Required curves: DEPT, GR, RT (deep resistivity), RHOB, NPHI. Optional: RM
  (medium resistivity; ILM or LLS also accepted), RS (shallow resistivity; RXO,
  MSFL or SFLU also accepted), DT, CALI, BS.
- Only unwrapped LAS 2.0, up to 5 MB per file.
- Formation tops are read from the `~Other` section, one per line, as
  `FORMATION: name @ depth`. On the Formation track you can tap to add a top,
  drag a top to move it, and tap a name to rename or remove it.
- Each formation has its own GR clean, GR shale and cutoffs. Drag the handles
  on the log, or use the steppers on the Results screen.

## Rock types

- Each formation has a matrix: sandstone (2.65 g/cc), limestone (2.71) or
  dolomite (2.87). Choosing one sets the matrix density and a neutron
  correction, because NPHI is in sandstone units (limestone -0.04, dolomite
  -0.07 v/v). These corrections are approximate quick-look values.
- Salt and anhydrite are found automatically at each depth: NPHI below 0.05
  with RHOB below 2.10 g/cc is salt, and with RHOB above 2.90 g/cc is
  anhydrite. They get zero porosity and are never pay.
- In a LAS file the matrix can follow a formation top:
  `FORMATION: Reef @ 9120.0 | MATRIX=limestone`.

## Fluids and scales

- The pore space is coloured by fluid: water is PHIE x Sw, and the rest is
  hydrocarbon. The hydrocarbon is shown as gas where density porosity is more
  than 0.04 v/v above neutron porosity (crossover), otherwise as oil. This is
  a quick-look flag, not a fluid identification.
- Tap a scale in a track header to change its left and right numbers. Scales
  apply to every well and reset when the page is refreshed.
- The Results screen shows formation names, lithology, Vsh, PHIT and PHIE,
  and Sw as tracks. The grey band between PHIT and PHIE is water bound to
  the shale.
- Results (net pay and averages) are given for the whole well and for each
  formation.

## Export

"Export LAS" and "Export PDF" (Well View and Results) save Vsh, PHIE, Sw, the
lithology volumes and the pay flag for the whole log, with the formation tops
and parameters used. The LAS export can be uploaded back into QuickLook.

## Test files

`npm run make-wells` writes synthetic LAS files to `public/samples`: nine good
wells (clear pay, water-bearing, mostly shale, two formations with a hot sand,
one with NULL gaps and washouts, a dolomite and limestone reservoir under
anhydrite and salt, a sandstone over a limestone, a sand with gas over oil over water, and a
spectral gamma ray well with a uranium-rich sand) and three files that must be rejected.
They can be downloaded from the Upload screen.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Screens

- `/login` - log in / sign up
- `/wells` - My Wells
- `/upload` - upload a LAS file
- `/wells/[id]` - Well View (three-track log)
- `/wells/[id]/results` - Results, Parameters and AI summary

## Tech

Next.js, TypeScript and Tailwind CSS. Supabase and Vercel are added in later
stages.
