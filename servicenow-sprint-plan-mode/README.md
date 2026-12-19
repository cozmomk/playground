# ServiceNow Sprint Plan Mode

Helps with sprint-planning rollover on ServiceNow Visual Task Boards.

**On the board:** every story card gets a small **points badge** next to its number (`– pts` when empty). **Double-click** it to edit; **Enter** saves straight to the story, **Esc** cancels. The **⇥** icon next to it (**Copy to next sprint**) opens that story's form (through its STRY number link, not the card's quick view) and starts Copy Story, which lands you in the side-by-side view below. ⇥ is not shown on Complete, Closed or Cancelled stories, which also covers the copies. It honours the 12-hour copy guard (asks before copying a story again) and copies once per click. With **One-line card footer** switched on in ⚙ (off by default), the card footer is laid out on **one line**: avatar on the left; missing-field icons, points, ⇥, STRY number and age on the right (the age is shortened with "…" on narrow cards). If a story has an **Enhancement**, its short description is shown as a subheader under the card title, in the same shade as the STRY number (hover for the Enhancement number). Tiny red icons **E**, **T** and **P** show on a card when its **Enhancement**, **Theme** or **Product** is empty (hover for "Missing …"); fields marked "not needed" for that story are left out, and icons are not shown on Complete, Closed or Cancelled stories. Card data refreshes every 20 seconds. The badges and icons stay on the cards when Sprint Plan Mode is off; ⇥ is then hidden until the mode is turned back on. Totals, badges, icons, ⇥ and the Enhancement subheader use the board's own text colour and font, and are sized relative to the board's text (no fixed pixel sizes), so they follow your theme and any change ServiceNow makes to its fonts. Cards are found by their STRY number, so this works with the board's own layout; `boardCards: false` turns it off.

**Settings (⚙ next to the Sprint Plan Mode button):** switch individual parts on or off: points on cards, the one-line card footer, the Enhancement under card titles, the story size bar, missing-field icons, point totals, ⇥ Copy to next sprint, the side-by-side view and the condensed form, and set the **sprint capacity** (80 points by default). Saved in this browser for this ServiceNow instance.

**Story size bar:** a thin bar along the bottom of each card's points pill shows the story's share of the sprint capacity (8 pts = 10% of 80): neutral up to 10%, amber up to 25%, red above. Hover the pill for the exact share.

**Point totals:** the board shows totals of the **visible** cards' points: **Σ** pills after each column header's card count (all swimlanes, centred in the header), **Σ** pills after each swimlane header's count (all columns), and a pill at the top of each column within a swimlane. The pills use the board's own card colours and font. Cards or swimlanes hidden by a board filter are left out; a collapsed swimlane still counts. Totals update as points change or filters are applied, and are shown whether the mode is on or off; `boardTotals: false` turns them off.

Rolling a story over:

1. Open a `STRY…` story → a yellow **Copy Story** button appears in the top bar, next to **Update** (the real one is in a menu). Click it. (Auto-clicking is off by default; see `autoClickCopy`.)
2. On the copy → State is set to Closed/Complete (green); Points and **Update** are highlighted yellow. Fix the points and click Update.
3. Back on the original → Sprint is set to the next sprint (green), Points are copied from the copy (yellow), **Update** is highlighted yellow. Review and click Update.

A status box at the bottom-left of the page (not inside the popups) shows:

- **✔ the latest thing that happened**, for example `STRY0027996 copied → STRY0027997 "Copy of fake story"` or `STRY0027996 sprint changed from BA 2026-10-05 to BA 2026-10-19 (not saved yet)`;
- **⚡ Next:** what to do now, in plain words;
- **▸ History**: click to expand every step taken in this tab, newest first.

✕ collapses the box to a small "show status" link. With no story open, it shows the latest action and what to do next. Turning Sprint Plan Mode **off** removes everything the script added (highlights, the Copy Story button, the status box and red outlines). It does not undo field values it already changed on an unsaved form.

**Side-by-side:** while the copy is open, ServiceNow's story popup moves to the **left** half of the board and the original opens in a matching popup on the **right** half, same size, with ServiceNow's own form inside. Each has a label bar:

- **left — COPY · Complete — work that was done** (green): set State (done for you), the actual Points and notes on progress, then **Update** to close it;
- **right — ORIGINAL · Work planned** (blue): its **Sprint** is moved to the next sprint (green) and its **Points** follow the copy's as you type (yellow). Check them and click **Save** (Update works too: it saves and keeps the popup open).

Saving the original on the right and then updating the copy finishes the story in one go. If you update the copy without saving the original, the original reopens on its own for the sprint change, as before. The second popup closes, and ServiceNow's popup goes back to its usual place, when you close the story, open another one, or turn the mode off. **Hide original / Hide copy** turns the second popup off for the rest of the tab; `sideBySide: false` turns it off entirely.

**Copy → original for empty fields:** when you fill in **Theme**, **Product**, **Enhancement** or **Project** on the copy and that field is empty on the original, it is filled in on the original too (highlighted yellow, logged, not saved until you Save/Update). A value already on the original is never overwritten, and once you change a filled-in field on the original by hand it is left alone. If the original reopens after the copy's Update instead, its empty fields are filled the same way. Configured with `syncToOriginal`.

**Deleting the copy:** if you delete the copy while both popups are up, ServiceNow closes its popup; the script checks that the copy is really gone and reopens the original on its own (where ServiceNow's popup usually sits), labelled, with **✕ Close**. The original can then be copied again. Changes the script had made to it but you hadn't saved are dropped; if you had already saved it with the next sprint, the popup says so, so you can change Sprint back if the story isn't rolling over. Cancelling the delete changes nothing.

**Condensed view:** both popups show only the fields in `condensedFields` (the Scrum view's main fields), with **Work notes** and **Enhancement** moved up right under Description so nothing important is hidden in other tabs. Work notes is found from its own input and label (on this form it sits in the Notes tab's activity area, and it can load a moment after the form), and is moved with its **Post** button once it appears.

**Enhancement details:** when an Enhancement is selected, its short description is shown right under the field (in both popups). **Show all fields** in the label bar switches both popups back to the full form; **Condensed view** switches back. Turning the mode off restores the form.

**Notes on the copy:** the copy's **Work notes** field is highlighted and labelled "Notes on progress or actions taken"; ServiceNow saves it with Update. If no Work notes field appears within a few seconds, a notes box appears in the COPY label bar instead and is saved as a work note just before the Update goes through.

**Missing fields:** on the original and the copy, empty **Enhancement**, **Theme**, **Product** and **Project** fields are outlined red right on the form and listed in a red note, which clears as you fill them in. This never blocks the workflow. A field that isn't on the current form view is checked from the saved record and listed as "(not on this form view)"; add it to the view with ServiceNow's Configure › Form Layout.

**Duplicate-copy safeguards (v2.2):** the script never clicks Copy Story twice for the same story within 12 hours, and if ServiceNow shows the original again instead of the copy, it waits (with a **Reset** button) instead of starting over. Version 2.1 started over in that case, which created copies in a loop.

**Older copies (v2.3):** if an older version is still installed (the original v1.0 extension or v2.0-2.2), v2.3 switches it off, hides its button and shows a red warning. Older versions auto-clicked Copy Story and could loop, so remove them: `chrome://extensions` and the Tampermonkey dashboard should list only one Sprint Plan Mode, version 2.3.1 or later.

**Settings that survive a storage wipe (v2.3.1):** the on/off setting and the "already copied" record are also kept in cookies, so the mode stays on and duplicates stay blocked even if ServiceNow clears localStorage when a story opens. The console (F12) logs every change to the on/off setting and what caused it.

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
| `autoClickCopy` | `false` | `true` = click Copy Story for you after a countdown (max one auto-click per minute) |
| `copyDelayMs` | `3000` | Countdown length when `autoClickCopy` is on |
| `condensedFields` | Scrum view's main fields | Fields kept visible in the condensed view |
| `moveUnderDescription` | `work_notes`, `enhancement` | Fields brought up under Description in the condensed view |
| `enhancementTable` | `rm_enhancement` | Table read for the Enhancement's short description |
| `boardCards` | `true` | Points badge and ⇥ Copy to next sprint on board cards |
| `noRolloverStates` | `/complete\|closed\|cancel/i` | States where ⇥ is hidden |
| `boardTotals` | `true` | Point totals per column, swimlane and cell (visible cards only) |
| `syncToOriginal` | `theme`, `product`, `enhancement`, `project` | Copied to the original when its field is empty |
| `cardMissingFields` | Enhancement (E), Theme (T), Product (P) | Fields flagged with an icon on board cards when empty |
| `sideBySide` | `true` | Show the copy (left) and original (right) side by side |
| `notesField` | `work_notes` | Field used for the copy's notes on progress |
| `requiredFields` | `enhancement`, `theme`, `product`, `project` | Fields to flag when empty (never blocks) |
| `copyGuardMs` | 12 hours | A story copied within this time is never copied again; the status bar offers **Copy again** |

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
