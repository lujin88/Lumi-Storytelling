# Handoff

Project manager writes this. Current state only, one page max. Lu's decisions go in `decisions.md`.

State as of 2026-12-24, main `8685e4b` (#112, merged 2026-12-15). Nothing is live: the app runs only on `http://127.0.0.1:4317`, there has been no deploy, and Lu tests only at that address. All work goes through PRs, and every PR needs the `verify` check (#74). The project was idle from 2026-12-15 to 2026-12-24. This page was last updated on 2026-10-28.

## 现在在做什么
- Row 15 (#111): Lumi has a fixed place on every step, and her speech bubble is the page title. main was merged in on 2026-12-24 (`2a54ff3`, keeps #112's analytics and feedback). verify passes with 306/306 tests. It waits for Lu to merge because it rewrites `bar.md` mechanism 2.
- Lumi redesign intent (Lu, decisions 2026-12-24): Lumi should be the guide at the centre of every step, as the character is in Duolingo, not patches in scattered spots. Whether #111 delivers this is under review. Options go to Lu separately, and no new redesign has started.
- Nobody else is working. Dark mode D, the analytics legal items and the full-site sign-off have no owner (see 下一步).

## 等 Lu 决定的事
1. Merge #111, including its `bar.md` mechanism 2 change.
2. Analytics (row 6): whether to add a PostHog key at all. If yes, legal's conditions come first (legal review of #109, 2026-12-11):
   - a privacy page, linked from the consent notice's "Details" link. The text exists only in #110, and the app does not have the page yet.
   - IP dropping switched on in the PostHog project (the option name is still to be confirmed).
   - a DPA with PostHog Inc. (SCC or DPF). Legal suggests asking a lawyer.
   - The fourth condition, the "don't write other people's names or contacts" hint on the feedback tick, is done in #112.
3. #110 (consent, Settings and privacy-page copy): needs a cross-review and a native-speaker review before it merges.
4. Native-speaker review: 18 lines plus #73's 5 lines in `docs/product-specs/copy/native-review-2026-10-27.md`. Still open since 2026-10-28.
5. Team instructions in Buzz Desktop are out of date (Jimeng `server/`, clip status). PM proposed new text on 2026-10-28, and it still waits for Lu's OK.
6. #80 (full-body Lumi on step 2, design only): kept open. #111 does not replace it. #111 uses a 72px avatar on every step, while #80 proposes a 320×360 full-body stage on step 2. It belongs with the Lumi redesign options.

## 最近完成的
- 2026-12-24: closed the superseded PRs #109 (replaced by #112), #94 (row 5 merged as #86), #50 (`bar.md` v2 #79), #64 ("no video provider" decision) and #35 (replaced by #57, #45 and #80). No branches were deleted, and #28 stays open as an archive.
- 2026-12-24: main merged into #111. Its conflict with #112 is resolved.
- 2026-12-15 merged: #112, row 6 version B (opt-in usage data and a feedback box next to the score). Analytics stay off until a key is set.
- 2026-11-23 to 12-07 merged: rows 7, 9–12, 14, 16–25 (see `docs/plans/rows.md`).
- 2026-11-25 merged: #86, row 5 (the rule score became a completeness count; the quality score comes from the model only).

## 下一步
- **Definition of done** (decisions 2026-10-25 and 2026-10-28): a full-site visual QA, covering the 5 steps, Settings and Help at 1512, 1905 and 390 in light and dark, then a fix batch, then one full-site sign-off against `bar.md`. **This has never been run.** Release is not asked about before it passes, and a deploy still needs Lu's separate OK. The `vercel.json` config is ready.
- Dark mode D: Lu chose D on 2026-10-28 (decisions; #78 recorded it but never merged). The design handoff is #75. **It is not built**, because main has no D styles. Build D, then the dark contrast fixes, then visual QA in light and dark. This should happen before the full-site QA, or that QA is wasted on the old dark theme.
- Row tracking: rows are assigned in the `#lumi-storytelling` Buzz threads by Lu's message ids (for example "Lu #31889"). The repo has no tracker of its own, so `docs/plans/rows.md` maps row numbers to PRs from the PR titles. Some row numbers were used twice (15, 16, 17 and 18), so read a row number together with its PR number.
- Stale: `docs/plans/active/round-1-kickoff.md` (last entry 2026-10-22) and `QUALITY_SCORE.md` (2026-10-22; Accessibility "not audited"). Update or close them before the sign-off.
- Export size limit (2^29-24) was measured in Chrome 156 only. Safari and Firefox are still to confirm.
