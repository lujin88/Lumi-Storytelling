# Rows → PRs

Rows are assigned in the `#lumi-storytelling` Buzz threads (Lu's message ids such as "Lu #31889"); that thread is the source of truth. This page is an index built from PR titles on 2026-12-24 and updated on 2026-12-28 so the repo can answer "where is row N" and track post-row PRs. Some numbers were reused (15, 16, 17, 18): cite the PR number with the row number. Rows with no PR title match (1, 2, 3, 4, 8, 13) are tracked only in Buzz; 13 was the research review.

## Row index

| Row | PR | State | What |
|---|---|---|---|
| 5 | #86 | merged 2026-11-25 | Rule score becomes completeness (6 questions); quality score only from the model quoting the answer |
| 5 (redo test) | #94 | closed 2026-12-24 | Do-not-merge test; row 5 is #86 |
| 6 A | #109 | closed 2026-12-24 | Usage data version A, superseded by B |
| 6 B | #112 | merged 2026-12-15 | Opt-in usage data + feedback next to the score; off until a PostHog key is set (privacy page added in #115, vote labels fixed in #117) |
| 7 | #84 | merged 2026-11-23 | Purpose buttons 96px, step 3 bottom padding |
| 9 | #85 | merged 2026-11-25 | Purpose label 14/500, duration selected not bold |
| 10 | #88 | merged 2026-11-25 | Story slides: 6 answers into causal slides and a connected script |
| 11 | #87 | merged 2026-11-25 | Score card face stays inside the ring in motion |
| 12 | #89 | merged 2026-11-26 | Dark hover uses `--selected` |
| 14 | #95 | merged 2026-11-29 | Cut unnecessary UI text (copy review, option A) |
| 15 | #91 | merged 2026-11-26 | Flaky cheer test fixed |
| 15 | #111 | merged 2026-12-26 | Option F: Lumi on the left with progress & replies in her speech bubble on all 5 steps and both views; updated `bar.md` mechanism 2 |
| 16 | #92, #97 | merged | Dead loop removed; step 4 overflow at ≤720px and Help FAQ #5 |
| 17 | #93, #99 | merged | CSP limits in README; step 1 option A layout + 721–1000 wrap |
| 18 | #98, #100, #101 | merged | README: what leaves the browser; GitHub publish docs aligned |
| 19 | #102 | merged 2026-11-30 | All CSS font sizes to even px |
| 20 | #103 | merged 2026-11-30 | Dead GitHub publish code removed |
| 21 | #104 | merged 2026-11-30 | Exported slides and design-system use even px |
| 22 | #105 | merged 2026-11-30 | Test race fix |
| 23 | #106 | merged 2026-11-30 | Preview font shorthand fix |
| 24 | #107 | merged 2026-12-07 | StoryScore preview follows dark mode |
| 25 | #108 | merged 2026-12-07 | Download card states file count, single file vs ZIP |

## Post-row PRs (2026-12-24 – 2026-12-28)

| PR | State | What |
|---|---|---|
| #110 | **open** | Usage-data bilingual copy spec (consent bar, Settings, feedback, privacy page); UI copy implemented in #112/#115/#117, spec tracks open legal `待确认` items |
| #113 | **open** | Docs sync: `handoff.md`, `decisions.md`, and `docs/plans/rows.md` to 2026-12-28 state |
| #114 | merged 2026-12-24 | Direction D: one question at a time, Lumi centered (refined by Option F in #111) |
| #115 | merged 2026-12-26 | Row 6 follow-up: in-app usage-data privacy page, `Details` links, Help link, local `LUMI_ANALYTICS_KEY` injection (off until key set) |
| #116 | merged 2026-12-26 | Fix result slide number, takeaways, download readiness, skip/undo step 2 follow-ups, `lumi-project.json` round-trip fields and HTML/image-URL escaping |
| #117 | merged 2026-12-28 | Ask which metric is the result when two share a name, validate browser-stored values before render, mobile 390/320 fixes, English privacy page vote labels (`Fair`/`Off`) |

Update this page in the same PR that opens or merges a row.
