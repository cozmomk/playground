// Sketch layout footer: clicking the checklist or the work-note pill opens the card the board's
// default way (its own card click), double-clicking the points still edits them without opening the
// card, and hovering shows exactly one tooltip at a time (no native title alongside).
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ settings: { sketchCards: true } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => { const a = document.querySelector("[id='STRY0000001_id'] .spm-sk-activity"), p = document.querySelector("[id='STRY0000001_id'] .spm-sk-prog");
      return a && a.offsetParent !== null && p && p.offsetParent !== null; }), 8000, "footer");
    await h.wait(400);
    const titles = await b.evaluate(() => [...document.querySelectorAll("[id='STRY0000001_id'] :is(.spm-sk-prog, .spm-sk-activity, .spm-sk-notes, .spm-sk-age, .spm-sk-check)[title], [id='STRY0000001_id'] :is(.spm-sk-prog, .spm-sk-activity) [title]")].map((e) => e.className));
    check("no native title tooltips on the checklist or work notes (they doubled up with the script's own)", titles.length === 0, titles);

    await b.hover("[id='STRY0000001_id'] .spm-sk-activity");
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-note-tip").length === 1), 3000, "note tip");
    await b.hover("[id='STRY0000001_id'] .spm-sk-prog");
    await h.wait(300);
    const tips = await b.evaluate(() => [...document.querySelectorAll(".spm-note-tip")].map((t) => t.textContent));
    check("moving from the work notes to the checklist leaves exactly one tooltip: the checklist's", tips.length === 1 && /Checklist: 1 of 3 done/.test(tips[0]) && /Review with the team/.test(tips[0]), tips);

    const views = () => b.evaluate(() => ({ quick: window.quickViews, forms: window.formsOpened, tips: document.querySelectorAll(".spm-note-tip").length }));
    await b.click("[id='STRY0000001_id'] .spm-sk-prog");
    const v1 = await views();
    check("clicking the checklist opens the card the board's way, and closes the tooltip", v1.quick === 1 && v1.forms === 0 && v1.tips === 0, v1);
    await b.click("[id='STRY0000001_id'] .spm-sk-activity");
    await h.wait(300);
    const v2 = await views();
    check("clicking the work-note pill opens the card too, with no tooltip left over", v2.quick === 2 && v2.forms === 0 && v2.tips === 0, v2);
    await b.dblclick("[id='STRY0000001_id'] .spm-sk-pts");
    await h.wait(200);
    const v3 = await b.evaluate(() => ({ quick: window.quickViews, editing: !!document.querySelector("[id='STRY0000001_id'] input") }));
    check("double-clicking the points still edits them, without opening the card", v3.quick === 2 && v3.editing, v3);
    await b.press("[id='STRY0000001_id'] input", "Escape");
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
