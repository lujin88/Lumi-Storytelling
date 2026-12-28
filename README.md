# Lumi Storytelling

A design-led prototype that turns a messy project into a story you can present: notes in, a story, slides, a script and follow-up answers out.

## Use it

1. On GitHub click **Code → Download ZIP**, then unzip it. Keep the whole folder together: `index.html` needs the `assets/` folder next to it. Copied on its own, the app still runs but Lumi's animation and the icons are missing.
2. Double-click `index.html` (tested in Chrome). Drafts stay in your browser, with one exception: without a Gemini key, voice input uses your browser's built-in speech recognition, and Chrome sends that audio to its own service. Once you connect a key, what you write and any images you add are sent to the provider (Claude, OpenAI or Gemini) that handles that feature.
3. No key yet? The sample project runs without one. To write with AI, open **Settings** and paste your own Claude key; OpenAI and Gemini keys are optional. Lumi calls the providers straight from the page. No Lumi server sits in between, and the local `server/` only serves the files (it has no `/api` routes).

**Keys and double-click.** A page opened as a file does not keep keys: close the tab and you paste them again. To keep them, install [Node.js](https://nodejs.org), run `node server` in this folder and open http://127.0.0.1:4317. Keys are then saved in that browser only.

Checked on a fresh ZIP of `main` (2026-11-28): the page loads from `file://`, all three providers answer a key check from `file://` (a made-up key gets a readable 401 or 400, not a network block), steps 1 to 5 run on the sample project, and Download gives a ZIP with the presentation, script, outline, design system and project data. Not checked: a real key (so no real story generation), Safari, Firefox, Windows.

## The five steps
1. **Gather**: what it's for, who's listening, how long, and your notes.
2. **Story**: Lumi drafts the answers; you polish; Lumi reviews before you move on.
3. **Slides & script**: pick a style, edit slides, switch between outline and full script.
4. **Follow-ups**: the questions your audience will ask, ordered by what they care about.
5. **Download**: presentation, script, outline, design system and project data.

## What's in this repo
| Path | What |
|---|---|
| `index.html` | The prototype |
| `server/` | Local static server. Run `node server`, then open http://127.0.0.1:4317 so saved keys persist |
| `design-system/` | Tokens, components and rules the prototype follows |
| `docs/product-specs/prd.md` | The PRD |
| `AGENTS.md` | How agents work in this repo |

AI features use your own keys (a Claude key to write with AI; OpenAI and Gemini optional), set in Settings and kept in your browser. Keys are saved only when Lumi is opened over http(s); opened as a file, they last until the page closes.

## Hosted version (static, bring your own key)

`index.html` plus `assets/` is the whole app. Deploy the repo root as a static site (Vercel, no build command, no env vars). `vercel.json` sets a CSP whose `connect-src` limits `fetch`/XHR calls from the page to `'self'`, `data:`, `blob:`, `api.anthropic.com`, `api.openai.com` and `generativelanguage.googleapis.com`, plus `eu.i.posthog.com` for the optional usage data below (nothing is sent to it unless a key is set and the visitor allows it). This is defense in depth, not a guarantee that an injected script cannot exfiltrate a key: because `index.html` is a single file with inline scripts, `script-src` allows `'unsafe-inline'`, and `connect-src` does not restrict top-level page navigation (such as setting `location.href` or calling `window.open`). Keys stay in the visitor's browser (localStorage) and are not part of any download or ZIP. The three providers answer browser calls with CORS (checked 2026-11-26 with fake keys: Anthropic needs `anthropic-dangerous-direct-browser-access: true`), so no proxy is needed.

Neither the hosted version nor the local `server/` has an `/api` route; step 5 only offers downloads and nothing is sent to GitHub. `connect-src` also allows `data:` and `blob:` because OpenAI image edit and video export fetch those.

### Usage data (off until a key is set)

With no `window.LUMI_ANALYTICS_KEY` the page shows, stores and sends nothing about usage. To turn it on, set the env var `LUMI_ANALYTICS_KEY` (the local `node server` injects it into the page) or add `<script>window.LUMI_ANALYTICS_KEY='phc_…'</script>` before the main script in the deployed `index.html` (a PostHog EU project key; keys are public by design, never commit a real one without Lu's OK). Then every visitor is asked first; nothing is recorded before "Allow", and Settings can stop it (which deletes the random id). 「详情」 / Details on the consent bar and in Settings opens the usage-data notice (中/EN on the same page). Events (`lumi_step_view`, `lumi_step_exit`, `lumi_ai_error`, `lumi_score_shown`, `lumi_feedback`, `lumi_feedback_note`) go to `https://eu.i.posthog.com/capture/` by `sendBeacon`, carry only the fields listed in `USAGE_FIELDS` (no URL, no geo lookup, no person profile, no session recording), and never include notes or keys. A written story leaves only when the person ticks the box next to the score. Still open before a real key (legal, 2026-12-11): fill the 待确认 placeholders on the privacy page (controller, retention, contact email), turn on Discard client IP data in the PostHog project, and sign a DPA.
