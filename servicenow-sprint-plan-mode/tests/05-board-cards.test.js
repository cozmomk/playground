// Board cards: one badge per card (the v3.0.0 bug added them forever), missing-field icons,
// ⇥ only with the mode on and not on Complete stories, points editing, Enhancement subheader
// under the title, totals of visible cards only, and no layout warnings on a normal board.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start();
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => document.querySelectorAll(".spm-card-tools").length >= 3), 8000, "badges");
    const count = () => b.evaluate(() => [...document.querySelectorAll("li.vtb-card:not(.ng-hide)")].map((c) => c.querySelectorAll(".spm-card-tools").length).join(","));
    const first = await count(); await h.wait(2500); const later = await count();
    check("exactly one badge per card, stable over time", first === later && /^1(,1)*$/.test(later), { first, later });

    const card = (n) => b.evaluate((n) => { const c = document.getElementById(n + "_id"); return {
      pts: c.querySelector(".spm-pts span")?.textContent, icons: [...c.querySelectorAll(".spm-miss span")].map((i) => i.textContent).join(""),
      roll: c.querySelector(".spm-roll")?.offsetParent !== null, sub: c.querySelector(".spm-enh-sub")?.textContent || null,
      subAfterTitle: c.querySelector(".spm-enh-sub")?.previousElementSibling?.classList.contains("vtb-card-header-wrapper") || false }; }, n);
    const c1 = await card("STRY0000001"), c2 = await card("STRY0000002"), c3 = await card("STRY0000003");
    check("points badges show the story points", c1.pts === "5 pts" && c2.pts === "3 pts", { c1, c2 });
    check("missing-field icons: T on STRY0000001, E+P on STRY0000002, none on the Complete story", c1.icons === "T" && c2.icons === "EP" && c3.icons === "", { c1: c1.icons, c2: c2.icons, c3: c3.icons });
    check("⇥ hidden while the mode is off", !c1.roll && !c2.roll);
    check("Enhancement subheader directly under the card title", c1.sub === "Reliance reconciliation" && c1.subAfterTitle, c1);
    check("no subheader without an Enhancement", c2.sub === null, c2);

    await h.turnOn();
    await h.wait(800);
    check("⇥ shown with the mode on, but not on the Complete story", (await card("STRY0000001")).roll && !(await card("STRY0000003")).roll);

    await b.dblclick("[id='STRY0000002_id'] .spm-pts");
    await b.fill("[id='STRY0000002_id'] input", "4");
    await b.press("[id='STRY0000002_id'] input", "Enter");
    await h.until(() => h.log.patches.some((p) => p.n === "STRY0000002"), 4000, "points saved");
    check("double-click edit saves points with one PATCH and doesn't open the card", h.db.STRY0000002.pts === "4" && await b.evaluate(() => window.quickViews === 0 && window.formsOpened === 0), h.log.patches);

    await h.wait(1200);
    const totals = await b.evaluate(() => ({
      cols: [...document.querySelectorAll("li.v-lane-header-item")].map((x) => x.querySelector(".spm-total-col")?.textContent).join(" | "),
      lane: document.querySelector(".spm-total-lane")?.textContent,
      cells: [...document.querySelectorAll("li.vtb-lane")].map((x) => x.querySelector(".spm-total-cell")?.textContent).join(" | ") }));
    check("totals count visible cards only (hidden 13-pt card excluded)", totals.cols === "Σ 5 pts | Σ 6 pts" && totals.lane === "Σ 11 pts" && totals.cells === "5 pts | 6 pts", totals);
    check("no layout warnings on a normal board", h.log.warnings.length === 0, h.log.warnings);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
