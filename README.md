# QuickLook

A phone-first web app that gives a petrophysicist a fast first look at a well:
upload a LAS file, view the curves, and get quick-look results (Vsh, porosity,
Sw and net pay).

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

In Stage 1 there is no real login, database, file parsing or AI. Wells are kept
in memory and reset when the page is refreshed. The dashed "Stage 1 preview"
boxes let you see each state of a screen.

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
