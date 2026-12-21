// Quiet style (prototype, with the sketch layout): no pill borders, the points number bold, the
// checklist as a bar with "done/total" (items on hover), work notes as a plain "bubble 12 · 15d",
// amber text when stale, missing fields as red text, label tabs as tinted chips.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ settings: { sketchCards: true, quietCards: true } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => { const a = document.querySelector("[id='STRY0000003_id'] .spm-sk-activity"); return a && a.offsetParent !== null; }), 8000, "ready");
    await h.wait(500);
    const q = await b.evaluate(() => {
      const k = (n) => document.getElementById(n + "_id"), cs = (e) => e && getComputedStyle(e), vis = (e) => !!e && e.offsetParent !== null && cs(e).display !== "none";
      const c1 = k("STRY0000001"), c2 = k("STRY0000002"), c3 = k("STRY0000003");
      return {
        quiet: c1.classList.contains("spm-quiet"),
        borders: [c1.querySelector(".spm-sk-pts"), c1.querySelector(".vtb-card-assignees-meta")].map((e) => cs(e).borderTopWidth),
        bold: cs(c1.querySelector(".spm-sk-pts .spm-n")).fontWeight, pts: c1.querySelector(".spm-sk-pts").innerText,
        boxesHidden: !vis(c1.querySelector(".spm-sk-check")), prog: vis(c1.querySelector(".spm-sk-prog")) ? c1.querySelector(".spm-sk-prog").textContent : null,
        progTip: c1.querySelector(".spm-sk-prog").title, progDone: c3.querySelector(".spm-sk-prog").textContent,
        stale: cs(c3.querySelector(".spm-sk-activity")).color, fresh: cs(c1.querySelector(".spm-sk-activity")).color,
        missText: vis(c2.querySelector(".spm-sk-misstext")) ? c2.querySelector(".spm-sk-misstext").textContent : null, circlesHidden: !vis(c2.querySelector(".spm-sk-miss")),
        chip: (() => { const t = c3.querySelector(".spm-sk-tab"); return { bg: cs(t).backgroundColor, radius: cs(t).borderTopLeftRadius }; })(),
        oneLine: (() => { const e = c1.querySelector(".spm-enh-sub").getBoundingClientRect(), p = c1.querySelector(".spm-proj-sub").getBoundingClientRect(); return Math.abs(e.top - p.top) < 2; })()
      };
    });
    check("quiet style applies with the sketch layout", q.quiet, q);
    check("no pill borders around the avatar and points; the number is bold", q.borders.every((w) => w === "0px") && Number(q.bold) >= 700 && q.pts === "5 pts", q);
    check("checklist as a progress bar with 1/3 and its items on hover; boxes hidden", q.boxesHidden && q.prog === "1/3" && /☐ Write the spec\n✓ Review with the team/.test(q.progTip), q);
    check("a finished checklist reads ✓ 2/2", q.progDone === "✓ 2/2", q.progDone);
    check("stale work notes in amber text, fresh ones not", q.stale === "rgb(161, 92, 0)" && q.fresh !== q.stale, q);
    check("missing fields as red text instead of circles", q.circlesHidden && /^No /.test(q.missText || "") && /Enhancement/.test(q.missText) && /Product/.test(q.missText), q);
    check("label tabs as tinted chips", q.chip.bg !== "rgb(39, 142, 252)" && q.chip.radius === "3px", q.chip);
    check("Enhancement and Project on one line", q.oneLine, q);
    await h.page.screenshot({ path: process.env.SPM_SHOT || "/dev/null" }).catch(() => {});
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
