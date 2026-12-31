# Architecture

## Structure
- `index.html`: everything. One `<style>`, one `<script>`, images inlined as data URIs.
- `design-system/`: the visual standard (tokens, components, rules). Not loaded by the page.
- `prompts/`: the prompts sent to Claude, OpenAI and Gemini, one `.md` each, with an example in `prompts/examples/`. `node scripts/embed-prompts.js` copies them into `index.html` as `<script type="text/plain" id="prompt-NAME">`; `tests/prompts.spec.js` fails if the copies drift.
- `server/`: local static server for `index.html` and `assets/`, listens on `127.0.0.1:4317`. No API routes, no keys.

## Data flow
User input (composer, uploads, clicks) → global `state` → `render()` rebuilds the page from template strings → `persist()` saves to `localStorage` (`lumi-workbench-v1`).
AI calls go straight from the browser to the provider with the user's key: step 3 send → Claude Messages (structured output decides text or image edit) → OpenAI image edits only for an image edit; mic → Gemini `generateContent`, or the browser's own speech recognition without Gemini. Errors show as one inline line on the page (`state.aiError`).

With Claude connected, step 2 and step 4 also call Claude (task 15); without it the rule code runs as before:
- Entering step 2 drafts the open answers from the notes (`draft-answers`). An answer is kept only if its `quote` is in the notes (whitespace and full-/half-width punctuation ignored); drafts are cached per notes text.
- Next on step 2 runs `review-answers` (follow-up questions only) and `score-story` together. The Claude score is cached per answer text and shown until the text changes; Lumi's jump always follows the rule score (`ruleAudit`). Code sets a dimension to 0 when its answer is empty or its quote isn't in it, and clamps scores to 0–2.
- Entering step 3 drafts the six slides and speaker script in causal order (`stake` → `challenge` → `reframe` → `decision` → `outcome` → `wisdom`) from step 2 (`story-slides`) with whichever connected provider is available (Claude, OpenAI or Gemini). Slides the user has edited on step 3 are never overwritten unless the user clicks "Rebuild from answers" (`rebuildMap`). Without a key, rules split the first sentence into a ≤20-character title (falling back to clipping when a comma clause is shorter than 6 characters), keep the full sentence in the points, and link adjacent slides with transitions that only name the next part, never a cause (`但是难的地方在于：` / `接下来是做法：` / …). The drafted takeaways never claim an insight, a trade-off or a result as the speaker's own: each is a plain label over a whole sentence of the answer. Telling who did what needs more than keyword rules, so do not add claim prefixes back without a way to read meaning. The rule script says every point, without removing repeats. Untouched drafts in a saved or imported project are redrafted on load; hand-edited text is kept.
- Entering step 4 drafts the empty answers from step 2 (`draft-defend`). Numbers not found in the step 2 answers are replaced with `[待补]` / `[Needed]` in code (on step 3 and step 4 alike).
- Every Claude call streams (`stream: true`); the reply is joined before it is parsed. One Claude task runs at a time; the busy line above the composer (`#aiStatus`, `aria-live="polite"`) names it and can cancel it, and a cancelled task writes nothing. Requests still stop after 10 minutes.

## Boundaries
- Event handling is delegated: `data-action="name:arg"` on elements, one handler on `document`.
- All UI text goes through `t(zh, en)`.
- Everything read back from the browser is untrusted. `readStored()` checks the top-level type; `cleanProject`, `cleanReview` and `cleanStyles` check the contents before the first render. An imported project file goes through the same `cleanProject` and `cleanReview`. A new saved field needs a check there (`tests/stored-values.spec.js`).
- The result number is picked by `pickResult()`. Metrics that share a name (加载时间, 审批时间) stay separate: the stated goal decides, otherwise step 2 asks and the slide shows a gap. A metric the notes exclude from the goals is never picked; `exclusions()` reads what each exclusion word applies to, so “excluding weekends” rules nothing out. `syncMetricQ()` removes the question once the outcome no longer needs it. The whole reply must be one metric's name, final value or unit (`choose()`, units in `UNITS`); anything else leaves the question open (`followupOpen()`). A reply is never story text, and editing the outcome never moves it to another metric.
- The rules read all of a text, however long, and never cut a line (`readText()`). Above `MAX_CHANGES` changes they pick nothing. Stored text that holds only spaces or line breaks counts as empty (`realText()`).
- Keys live in `localStorage` only; they are excluded from downloads and project ZIPs.
- Usage data (optional): off unless the page sets `window.LUMI_ANALYTICS_KEY` (the local server can inject this from env `LUMI_ANALYTICS_KEY`). With a key, nothing is sent before the visitor allows it (`lumi-usage-consent-v1`, id in `lumi-usage-id-v1`). 「详情」 opens the in-app usage-data notice. Events go by `sendBeacon` to `eu.i.posthog.com`, limited to the fields in `USAGE_FIELDS`; the score card's optional note and the answers the visitor filled in leave only when they press Send (answers only with the tick). See README, Usage data.
- Later CSS overrides earlier CSS; new rules are appended before `</style>`. Pending: consolidate into layers.
