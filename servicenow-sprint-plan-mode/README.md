# ServiceNow Sprint Plan Mode (Chrome extension)

Helps with sprint-planning rollover on ServiceNow Visual Task Boards:

1. Open a `STRY…` story → after a 3-second countdown (with a **Skip this story** button) it clicks **Copy Story**.
2. On the copy → State is set to Closed/Complete (green); Points and **Update** are highlighted yellow. Fix the points and click Update.
3. Back on the original → Sprint is set to the next sprint (green), Points are copied from the copy (yellow), **Update** is highlighted yellow. Review and click Update.

A status bar in the top-right of the form shows which step you are on.

## Install

1. `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → select this folder.
2. **Reload any ServiceNow tab that was already open** (content scripts don't inject into existing tabs).
3. Turn the mode on with the floating **Sprint Plan Mode** button (bottom-right) or **Alt+Shift+S**.
4. Open DevTools (F12) → Console and look for `[Sprint Plan Mode] loaded …` to confirm it's running.

Requires Chrome 111+ (uses `"world": "MAIN"` so the script can use ServiceNow's `g_form`).

## Configuration

Edit the `CFG` block at the top of `content.js`:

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
