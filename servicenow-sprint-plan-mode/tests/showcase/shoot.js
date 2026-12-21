#!/usr/bin/env node
// Takes the README's before / after pictures from the mock board, with made-up data.
// "Before" is the same page with the script left out, so the script is the only difference.
//   node tests/showcase/shoot.js            writes docs/images/*.png
//   node tests/showcase/shoot.js card       only pictures whose name contains "card"
const fs = require("fs");
const path = require("path");
const { start } = require("../lib/harness");
const mock = require("../lib/mock");

const OUT = path.join(__dirname, "..", "..", "docs", "images");
const only = process.argv[2] || "";

// ---- made-up data -------------------------------------------------------------------
Object.assign(mock.SPRINTS.S1, { short_description: "Sprint 25", start_date: "2026-12-14 08:00:00" });
Object.assign(mock.SPRINTS.S2, { short_description: "Sprint 26", start_date: "2026-12-28 08:00:00" });
Object.assign(mock.ENHANCEMENTS, {
  E1: { number: "ENHC0001001", short_description: "Self-service room booking" },
  E2: { number: "ENHC0001002", short_description: "Faster onboarding" }
});
Object.assign(mock.THEMES, { T1: "Workplace", T2: "Operations" });
Object.assign(mock.PRODUCTS, { P1: "Booking app" });
Object.assign(mock.PROJECTS.PR1, { short_description: "Office move", manager: "Sam Rivera" });
Object.assign(mock.USERS, { U1: "Kim Kay", U2: "Ann Lee", U3: "Sam Rivera" });
mock.STATES.splice(0, mock.STATES.length, ["1", "Ready"], ["2", "Work in progress"], ["4", "Testing"], ["3", "Complete"]);

const LABELS = { urgent: ["Urgent", "rgb(39, 142, 252)", "rgb(31, 113, 201)"], ops: ["Ops review", "rgb(76, 175, 80)", "rgb(60, 140, 64)"] };
const story = (o) => ({ sprint: "S1", theme: "T1", product: "P1", project: "", enhancement: "E1", ...o });

const BOARD_CSS = `
  body, .sn-vtb { background:#e9edf0 !important; }
  .board-header { padding:12px 16px !important; border-bottom:1px solid #d5dbe0; }
  .vtb-quick-panel-content { background:#fff; padding:4px 12px; }
  .v-lane-headers ul, .vtb-lanes-sortable { padding:0 12px !important; gap:10px !important; }
  .v-lane-headers ul { margin:10px 0 0 !important; }
  .v-lane-header-item, li.vtb-lane { width:316px !important; }
  .vtb-lane-header { background:#dce2e7 !important; color:#2e3d49 !important; font-weight:bold; border-radius:4px 4px 0 0; min-height:24px; align-items:center; }
  .lane-count { font-weight:normal; color:#5b6b78; }
  li.vtb-lane { background:#dce2e7 !important; border-radius:0 0 4px 4px; padding-bottom:6px; }
  li.vtb-card { border-radius:3px; box-shadow:0 1px 2px rgba(20,40,60,.25); }
  li.vtb-card .sn-card-component_summary { margin-top:4px; font-size:13px; color:#4b5a66; }
  .checklist-progress-indicator-row { margin:8px 0 2px; font-size:12px; color:#5b6b78; }
  .checklist-title { margin-right:6px; }
  .progress { height:4px; background:#dfe5e9; border-radius:2px; margin-top:4px; }
  .progress-bar { height:4px; background:#4a8f5c; border-radius:2px; }
  li.vtb-card .sn-widget-list { margin-top:8px !important; font-size:12px; color:#5b6b78; }
  li.vtb-card .vtb-card-component-meta-wrapper { margin-top:8px; }
  /* the board's one-line footer: avatar left, number and time right */
  .vtb-card-component-meta-wrapper { display:flex; align-items:center; } .vtb-compact-sla-checklist { display:none; } .vtb-card-component_meta_last { margin-left:auto; }
  .sn-controls { overflow:hidden; padding:6px 0; } #activity-stream-textarea { box-sizing:border-box; border:1px solid #c5ced6; border-radius:3px; }
  .vtb-card-details-stream .sn-widget-list li { list-style:none; } .vtb-card-details-stream .sn-widget-list-table-cell:first-child { display:inline-block; width:130px; color:#5b6b78; }
  .modal-content { border-radius:4px; box-shadow:0 8px 30px rgba(10,30,50,.35); overflow:hidden; }
  .vtb-card-details-modal, .vtb-classic-form-modal { background:rgba(30,45,58,.55); }
  .aside-info dl { margin:0; padding:14px 16px; font:13px Arial; }
  .aside-info dt { color:#5b6b78; font-size:12px; margin-top:10px; } .aside-info dd { margin:2px 0 0; color:#2e3d49; }
  .vtb-card-details-stream .h-card { list-style:none; border:1px solid #dfe5e9; border-radius:3px; padding:10px 12px; margin:8px 0; font-size:13px; }
  .vtb-card-details-stream ul { padding:0; margin:0; }
  .sn-card-component-createdby { font-weight:bold; } .date-calendar { display:inline; margin-left:8px; } .sn-card-component-time { color:#5b6b78; font-size:12px; }
  .sn-navhub { padding:8px; border-bottom:1px solid #dfe5e9; } .btn { background:#fff; border:1px solid #c5ced6; border-radius:3px; padding:5px 10px; }
  .vtb-card-details-title label { font-size:18px; font-weight:bold; } .vtb-card-details-description { margin:10px 0 14px; }
  .modal-header .close { float:right; } .modal-title { display:inline-block; margin:0 0 0 10px; font-size:16px; } .vtb-card-details-swap-btn-group { display:inline-block; }
  .btn.icon-chevron-up::before { content:"\\2191"; } .btn.icon-chevron-down::before { content:"\\2193"; }
`;
const FORM_CSS = `
  body { color:#2e3d49; }
  .form-header { background:#fff !important; border-bottom:1px solid #d5dbe0; padding:10px 14px !important; align-items:center; }
  .form-header button { background:#fff; border:1px solid #b9c4cd; border-radius:3px; padding:5px 12px; }
  .form-group { display:flex; gap:10px; padding:4px 0; align-items:flex-start; }
  .form-group > label { flex:0 0 130px; text-align:right; padding-top:5px; color:#4b5a66; font-size:12px; }
  .form-group input, .form-group select, .form-group textarea { flex:1; min-width:0; box-sizing:border-box; border:1px solid #c5ced6; border-radius:3px; padding:5px 8px; font:13px Arial; background:#fff; }
  .form-group textarea { min-height:52px; }
  .form-group > div { flex:1; display:flex; gap:8px; align-items:flex-start; } .form-group button { background:#fff; border:1px solid #b9c4cd; border-radius:3px; padding:5px 12px; }
  [id="element.rm_story.acceptance_criteria"] { height:auto !important; }
  [id="element.rm_story.acceptance_criteria"]::after { content:"Every floor has a plan. A free desk can be booked in two clicks."; flex:1; border:1px solid #c5ced6; border-radius:3px; padding:5px 8px; min-height:40px; }
  .tabs { padding:8px 14px; border-top:1px solid #d5dbe0; color:#4b5a66; } .related_links { padding:8px 14px; }
`;

const DESC = "Pick a free desk on a map of the floor.";
const day = (n, time) => { const d = new Date(Date.now() - n * 864e5), p = (x) => String(x).padStart(2, "0"); return `${p(d.getMonth() + 1)}-${p(d.getDate())}-${d.getFullYear()} ${time}`; };
const activity = () => [
  ["note", "Kim Kay", day(4, "14:30:04"), "Floor plans for levels 1 to 3 are in"],
  ["change", "Kim Kay", day(7, "09:00:00"), [["Sprint", "Sprint 25"], ["Points", "8"]]],
  ["note", "Ann Lee", day(15, "10:12:40"), "Waiting for the level 3 drawing"],
  ["change", "Kim Kay", day(20, "08:05:00"), [["State", "Work in progress"]]],
  ["change", "Kim Kay", day(41, "08:00:00"), [["Assigned to", "Kim Kay"], ["State", "Ready"]]]];

function data() {
  const db = {
    STRY0002041: story({ sd: "Room photos in search", state: "1", pts: "5", lane: "A", assignee: "U2", createdDays: 24, stepDays: 6, enhancement: "E1",
      desc: "Add a photo of each room to the search results." }),
    STRY0002044: story({ sd: "Remind me about a booking", state: "1", pts: "3", lane: "A", assignee: "U3", createdDays: 12, stepDays: 4, theme: "", product: "",
      desc: "Send an email the day before." }),
    STRY0002038: story({ sd: "Book a desk from the floor plan", state: "2", pts: "8", lane: "B", assignee: "U1", createdDays: 41, stepDays: 20, project: "PR1", desc: DESC,
      checklist: [2, 4], items: [["Import the floor plans", true], ["Pick a desk on the map", true], ["Block double bookings", false], ["Accessibility check", false]],
      journal: { count: 6, daysAgo: 4, text: "Floor plans for levels 1 to 3 are in" }, labels: [LABELS.urgent],
      ac: "<p>Every floor has a plan</p><ul><li>A free desk can be booked in two clicks</li><li>A booked desk shows who has it</li></ul>",
      files: [["floor-plan-level-1.png", 248000], ["booking-flow.pdf", 91000]],
      tasks: [["STSK0003011", "Draw the desk markers", "Complete", "Kim Kay"]] }),
    STRY0002040: story({ sd: "New starter checklist", state: "2", pts: "5", lane: "B", assignee: "U2", createdDays: 30, stepDays: 9, enhancement: "E2", theme: "T2", product: "", desc: "What to do in the first week.",
      journal: { count: 3, daysAgo: 17, text: "Waiting for the final list from HR" } }),
    STRY0002035: story({ sd: "Cancel from the calendar", state: "4", pts: "3", lane: "C", assignee: "U3", createdDays: 38, stepDays: 3, desc: "Delete the event, free the room.",
      checklist: [3, 3], items: [["Build", true], ["Unit tests", true], ["Try it on a phone", true]],
      journal: { count: 5, daysAgo: 1, text: "Works on desktop, checking phones today" }, labels: [LABELS.ops] }),
    STRY0002033: story({ sd: "Filter rooms by size", state: "3", pts: "2", lane: "D", assignee: "U1", createdDays: 45, stepDays: 2, desc: "Show rooms with enough seats.",
      checklist: [2, 2], items: [["Build", true], ["Test", true]], journal: { count: 4, daysAgo: 2, text: "Released and announced" } })
  };
  const info = [["State", "Work in progress"], ["Assigned to", "Kim Kay"], ["Assignment group", "Workplace apps"], ["Sprint", "Sprint 25"], ["Points", "8"]];
  const extra = { activity: activity(), storyDesc: DESC, noSwimlanes: true, boardTitle: "Workplace apps: Current Sprint", sprintCapacity: 40, group: "Workplace apps",
    columns: [["A", "Ready"], ["B", "Work in progress"], ["C", "Testing"], ["D", "Complete"]],
    peopleChips: [["Ann Lee", "AL"], ["Kim Kay", "KK"], ["Sam Rivera", "SR"]],
    boardCss: BOARD_CSS, formCss: FORM_CSS, asideInfo: `<dl>${info.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>` };
  for (const [k, value] of Object.entries(extra)) Object.defineProperty(db, k, { value, enumerable: false });
  return db;
}

// ---- pictures -----------------------------------------------------------------------
const CARD = "[id='STRY0002038_id']";
const open = (withScript, viewport) => start({ seed: data(), settings: withScript ? { cardStyle: "metric", capacity: 20 } : undefined, script: withScript, scale: 2, viewport });
const ready = async (h, on) => {
  if (on) await h.until(() => h.board().evaluate((c) => /20d/.test(document.querySelector(`${c} .spm-sk-step`)?.textContent || "") &&
    /2\/4/.test(document.querySelector(`${c} .spm-sk-prog`)?.textContent || "") && /Floor plans/.test(document.querySelector(c).textContent) &&
    !!document.querySelector(".spm-ring")?.style.background, CARD), 15000, "cards enhanced");
  await h.wait(on ? 1500 : 300);
  await h.page.mouse.move(2, 2);
  await h.wait(200);
};

const pictures = {
  async board(on, file) {
    const h = await open(on, { width: 1312, height: 640 });
    try {
      await ready(h, on);
      await h.page.evaluate(() => document.querySelectorAll("#sn-spm-gear, #sn-spm-toggle-v2").forEach((e) => { e.style.visibility = "hidden"; }));
      const bottom = await h.board().evaluate(() => Math.max(...[...document.querySelectorAll("li.vtb-lane")].map((e) => e.getBoundingClientRect().bottom)));
      const f = await (await h.page.$("#gsft_main")).boundingBox();
      await h.page.screenshot({ path: file, clip: { x: 0, y: f.y, width: 1312, height: Math.min(f.height, Math.ceil(bottom) + 12) } });
    } finally { await h.close(); }
  },
  async card(on, file) {
    const h = await open(on, { width: 1312, height: 640 });
    try {
      await ready(h, on);
      await (await h.board().$(CARD)).screenshot({ path: file });
    } finally { await h.close(); }
  },
  async story(on, file) {
    const h = await open(on, { width: 1100, height: 1500 });
    try {
      await ready(h, on);
      await h.board().evaluate(() => { window.cardDetailsOn = true; });
      await h.board().click(`${CARD} .sn-card-component_headline`);
      if (on) await h.until(() => h.board().evaluate(() => document.querySelectorAll(".spm-uv-side .spm-uv-f").length > 6 && /booking-flow/.test(document.querySelector(".spm-uv-panels")?.textContent || "")), 8000, "story view");
      await h.wait(1200);
      await h.page.mouse.move(2, 2);
      await h.page.evaluate(() => document.querySelectorAll("#sn-spm-gear, #sn-spm-toggle-v2").forEach((e) => { e.style.visibility = "hidden"; }));
      await (await h.board().$(".vtb-card-details-modal .modal-content")).screenshot({ path: file });
    } finally { await h.close(); }
  },
  async rollover(on, file) {
    const h = await open(on, { width: 1312, height: 940 });
    try {
      if (on) {
        await h.turnOn();
        await h.clickRollover("STRY0002038");
        await h.until(() => h.log.copies.length === 1 && h.ref(), 12000, "side by side");
        await h.until(() => h.ref().evaluate(() => g_form.getValue("sprint") === "S2"), 8000, "next sprint");
        await h.until(() => h.main().evaluate(() => !!document.getElementById("rm_story.work_notes")), 5000, "notes");
        await h.main().fill("[id='rm_story.story_points']", "5");
        await h.main().fill("[id='rm_story.work_notes']", "Map and desk picker done. Double bookings move to the next sprint.");
        await h.wait(1500);
      } else {
        await h.board().click(`${CARD} a.open-record-button`);
        await h.until(() => h.main(), 5000, "form");
        await h.wait(1200);
      }
      await h.page.screenshot({ path: file, clip: { x: 0, y: 78, width: 1312, height: on ? 862 : 610 } });
    } finally { await h.close(); }
  }
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, take] of Object.entries(pictures)) {
    if (!name.includes(only)) continue;
    for (const on of [false, true]) {
      const file = path.join(OUT, `${name}-${on ? "after" : "before"}.png`);
      await take(on, file);
      console.log(path.relative(process.cwd(), file));
    }
  }
})().catch((e) => { console.error(e); process.exit(1); });
