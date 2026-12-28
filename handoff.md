# Handoff

Project manager writes this. Current state only, one page max. Lu's decisions go in `decisions.md`.

State as of 2026-12-28, main `a278c6e` (#117, merged 2026-12-28). Nothing is live: the app runs only on `http://127.0.0.1:4317`, there has been no deploy, and Lu tests only at that address. All work goes through PRs, and every PR needs the `verify` check (#74).

## 现在在做什么
- Open PR sync: #113 (this doc sync to post-#117 state) and #110 (usage-data copy spec, synced with `main` after #115 and #117's English `Fair`/`Off` privacy-page fix) are updated for Lu to review.
- No active feature build is in flight. Dark mode D (#75), the remaining analytics legal items, and the full-site visual sign-off have no owner (see 下一步).

## 等 Lu 决定的事
1. Merge #113 (this handoff, decisions and rows index update); once merged, close superseded #78 (dark mode D decision is carried into `decisions.md`).
2. #110 (usage-data copy spec): review and merge as the bilingual copy spec tracking the remaining `待确认` legal placeholders and native-speaker review (all UI copy is already in `index.html` via #112, #115 and #117), or close if `index.html` + `README.md` are enough.
3. Analytics (row 6): whether to add a PostHog key (`LUMI_ANALYTICS_KEY`) at all. The in-app privacy page is now built (#115, English vote labels fixed in #117), and analytics stay off without a key. Before setting any real key, legal's remaining conditions come first:
   - fill the `待确认` placeholders on the privacy page (controller, retention period, contact email, how to delete already-sent data) and add legal's requested legal-basis, rights and FDPIC/EU complaint sentences (noted on #110);
   - turn on **Discard client IP data** in the PostHog EU project;
   - sign a DPA with PostHog Inc. (SCC or DPF; legal suggests asking a lawyer).
4. Native-speaker review: 18 lines plus #73's 5 lines in `docs/product-specs/copy/native-review-2026-10-27.md`, plus #110's privacy copy review notes.
5. Open legacy PRs to decide: #80 (step 2 full-body Lumi design, superseded in practice by Option F #111 unless Lu wants to revisit), #66 (help FAQ copy), and #75 (dark mode D handoff, waiting to be built). #28 stays open as an archive.
6. Team instructions in Buzz Desktop (Jimeng `server/`, clip status): proposed on 2026-10-28, still awaiting Lu's OK.

## 最近完成的
- 2026-12-28 merged: #117 — ask which metric is the result when two share a name, validate all browser-stored values before render (including ~1M-char notes), mobile 390/320 fixes, and English privacy page vote labels (`Yes`/`No` → `Fair`/`Off`); 550 Playwright tests pass.
- 2026-12-26 merged: #116 — fix result slide number, takeaways, download readiness, skip/undo step 2 follow-ups, `lumi-project.json` round-trip fields, and HTML/image-URL escaping.
- 2026-12-26 merged: #111 — row 15 / Option F: Lumi on the left (128px / 96px) with progress bar and replies in her speech bubble across all five steps and both views; updated `bar.md` mechanism 2, `decisions.md`, and `design-system/README.md`.
- 2026-12-26 merged: #115 — in-app usage-data privacy page (`Details` link in consent bar and Settings, Help link, local `LUMI_ANALYTICS_KEY` injection; stays off without a key, keeps `待确认` placeholders).
- 2026-12-24 merged: #114 (Direction D one-question-at-a-time lesson layout, later refined by Option F #111); closed superseded PRs #109, #94, #50, #64, #35.

## 下一步
- **Definition of done** (decisions 2026-10-25 and 2026-10-28): a full-site visual QA covering the 5 steps, Settings and Help at 1512, 1905 and 390 in light and dark, then a fix batch, then one full-site sign-off against `bar.md`. **This has never been run.** Release is not asked about before it passes, and a deploy still needs Lu's separate OK (`vercel.json` is ready).
- **Dark mode D**: Lu chose D on 2026-10-28 (design handoff #75; decision carried into `decisions.md` from unmerged #78). **It is still not built** (main has no D styles). Build D, then dark contrast fixes, then full-site visual QA in light and dark.
- **Row tracking**: rows are assigned in `#lumi-storytelling` Buzz threads by Lu's message ids (for example "Lu #31889"). `docs/plans/rows.md` indexes row numbers and recent post-row PRs (#110–#117). Some row numbers were reused (15, 16, 17, 18), so cite the PR number alongside the row.
- **Stale docs**: `docs/plans/active/round-1-kickoff.md` (last entry 2026-10-22) and `QUALITY_SCORE.md` (2026-10-22; Accessibility "not audited"). Update or close them before sign-off.
- **Browser check**: export size limit (2^29-24) was measured in Chrome 156 only; Safari and Firefox are still to confirm.
