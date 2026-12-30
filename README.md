# QuickLook

A phone-first web app that gives a petrophysicist a fast first look at a well:
upload LAS files, view the curves, and get quick-look results (Vsh, porosity,
Sw and net pay) with parameters and cutoffs set per formation.

This is a capstone project. **All data is synthetic (made up).**

## Status

| Stage | What | State |
| --- | --- | --- |
| 1 | Clickable screens with sample data | Done |
| 2 | Calculations, unit tests, synthetic LAS wells | Not started |
| 3 | Supabase login and private data | Not started |
| 4 | Deploy to Vercel | Not started |
| 5 | AI summary | Not started |
| 6 | Security check | Not started |

In Stage 1 there is no real login, database or AI. Wells are kept in memory and
reset when the page is refreshed. LAS files are read in the browser, and the
quick-look calculations already run (their unit tests come in Stage 2). The
dashed "Stage 1 preview" boxes let you see each state of a screen.

## Conventions

- Depth is in feet. A LAS file in metres is converted to feet.
- Required curves: DEPT, GR, RT, RHOB, NPHI. Optional: DT, CALI, BS.
- Only unwrapped LAS 2.0, up to 5 MB per file.
- Formation tops are read from the `~Other` section, one per line, as
  `FORMATION: name @ depth`. On the Formation track you can tap to add a top,
  drag a top to move it, and tap a name to rename or remove it.
- Each formation has its own GR clean, GR shale and cutoffs. Drag the handles
  on the log, or use the steppers on the Results screen.

## Export

"Export LAS" and "Export PDF" (Well View and Results) save Vsh, PHIE, Sw, the
lithology volumes and the pay flag for the whole log, with the formation tops
and parameters used. The LAS export can be uploaded back into QuickLook.

## Test files

`npm run make-wells` writes synthetic LAS files to `public/samples`: five good
wells (clear pay, water-bearing, mostly shale, two formations with a hot sand,
and one with NULL gaps and washouts) and three files that must be rejected.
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
