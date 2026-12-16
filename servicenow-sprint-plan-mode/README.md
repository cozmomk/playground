# ServiceNow Sprint Plan Mode

Helps with sprint-planning rollover on ServiceNow Visual Task Boards:

1. Open a `STRY…` story → after a 3-second countdown (with a **Skip this story** button) it clicks **Copy Story**.
2. On the copy → State is set to Closed/Complete (green); Points and **Update** are highlighted yellow. Fix the points and click Update.
3. Back on the original → Sprint is set to the next sprint (green), Points are copied from the copy (yellow), **Update** is highlighted yellow. Review and click Update.

A status bar in the top-right of the form shows which step you are on.

## Install

Use **one** of these. If both are installed, the script runs only once.

### Option A: Tampermonkey userscript (installs from GitHub, auto-updates)

1. Install the [Tampermonkey](https://www.tampermonkey.net/) browser extension.
2. Open the install link: <https://raw.githubusercontent.com/cozmomk/playground/main/servicenow-sprint-plan-mode/sprint-plan-mode.user.js>
3. Click **Install** on the Tampermonkey page that opens.
4. Reload any ServiceNow tab that was already open.

Tampermonkey checks the same link for new versions. In Chrome you may also need to allow userscripts: Tampermonkey's own setup page explains how.

### Option B: Unpacked Chrome extension

1. Download this folder (or the repo ZIP) and keep it somewhere permanent.
2. `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → select this folder.
3. **Reload any ServiceNow tab that was already open** (content scripts don't inject into existing tabs).

Requires Chrome 111+ (uses `"world": "MAIN"` so the script can use ServiceNow's `g_form`).

### Using it

1. Turn the mode on with the floating **Sprint Plan Mode** button (bottom-right) or **Alt+Shift+S**.
2. Open DevTools (F12) → Console and look for `[Sprint Plan Mode] loaded …` to confirm it's running.

## Configuration

Edit the `CFG` block at the top of `content.js` (or of the installed userscript in Tampermonkey's editor; an update will overwrite your edits there):

| Setting | Default | Purpose |
| --- | --- | --- |
| `copyLinkText` | `["copy story"]` | Label of the copy UI action |
| `closedStateLabels` | `["closed", "complete", "closed complete"]` | State option to choose on the copy (first match wins) |
| `pointsField` / `sprintField` | `story_points` / `sprint` | Field names on the story table |
| `copyDelayMs` | `3000` | Countdown before Copy Story is clicked |

It runs on any ServiceNow instance (`*.service-now.com` and `*.servicenowservices.com`). If yours uses a custom domain, add it to `matches` in `manifest.json`. On every other page the script stays idle: it only acts on story forms while the mode is on.

## How the next sprint is found

1. Same assignment group as the current sprint, earliest `start_date` after the current one (Table API, using the session token).
2. Fallback: a sprint whose name is the current name's trailing `YYYY-MM-DD` + 14 days.
3. If neither is found, the Sprint field is highlighted yellow for you to pick manually.

Field names were not checked against a live instance; adjust `CFG` if something isn't found.

## Editing the code

`content.js` is the source. `sprint-plan-mode.user.js` is the same code with a Tampermonkey header. After changing `content.js`, rebuild the userscript and bump `@version` in it (and `version` in `manifest.json`) so Tampermonkey picks up the update:

```bash
{ sed '/^\/\/ Generated from content.js/q' sprint-plan-mode.user.js; echo; cat content.js; } > tmp.user.js && mv tmp.user.js sprint-plan-mode.user.js
```
