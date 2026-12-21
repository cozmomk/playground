// ⚙ settings panel: options grouped under headings by where they apply (board cards, board
// columns and swimlanes, story form), the capacity under the size bar, and changes still saved.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start();
  try {
    await h.until(() => h.page.evaluate(() => !!document.getElementById("sn-spm-gear")), 5000, "gear");
    await h.page.click("#sn-spm-gear");
    await h.until(() => h.page.evaluate(() => !!document.getElementById("sn-spm-settings")), 3000, "panel");
    const layout = await h.page.evaluate(() => {
      const out = []; let cur = null;
      for (const n of document.getElementById("sn-spm-settings").children) {
        if (n.classList.contains("spm-settings-section")) { cur = { section: n.dataset.section, title: n.firstChild.textContent, keys: [] }; out.push(cur); }
        else if (cur && n.dataset.key) cur.keys.push(n.dataset.key);
        else if (cur && n.querySelector("input[type=number]")) cur.keys.push("capacity");
      }
      return out;
    });
    const want = [
      { section: "cards", keys: ["sketchCards", "quietCards", "points", "sizeBar", "capacity", "enhTitle", "projectOnCards", "missing", "compactFooter", "rollover"] },
      { section: "lanes", keys: ["totals"] },
      { section: "form", keys: ["sideBySide", "condensed"] }];
    check("three sections in order: board cards, columns and swimlanes, story form",
      JSON.stringify(layout.map((l) => l.section)) === JSON.stringify(want.map((w) => w.section)), layout);
    check("each option sits under the section where it applies, capacity under the size bar",
      want.every((w, i) => layout[i] && JSON.stringify(layout[i].keys) === JSON.stringify(w.keys)), layout);
    await h.page.click("#sn-spm-settings [data-key='totals'] input");
    const saved = await h.page.evaluate(() => JSON.parse(localStorage.getItem("sn_spm_settings") || "{}").totals);
    check("changing an option still saves it", saved === false, saved);
    await h.page.screenshot({ path: process.env.SPM_SHOT || "/dev/null", clip: await h.page.evaluate(() => {
      const r = document.getElementById("sn-spm-settings").getBoundingClientRect(); return { x: r.x - 8, y: r.y - 8, width: r.width + 16, height: r.height + 16 }; }) }).catch(() => {});
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
