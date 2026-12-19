// One-line card footer: off by default; when on, avatar, points, number and age on one line
// with nothing overlapping (the board's number link is a full-width block); off restores it.
const { start } = require("./lib/harness");

const measure = (b) => b.evaluate(() => {
  const c = document.getElementById("STRY0000001_id"), cr = c.getBoundingClientRect();
  const box = (sel) => { const r = c.querySelector(sel).getBoundingClientRect(); return { l: r.left - cr.left, r: r.right - cr.left, w: r.width, mid: r.top + r.height / 2 }; };
  const av = box(".vtb-card-assignees-meta span"), pts = box(".spm-card-tools"), num = box("a.open-record-button"), age = box("sn-time-ago");
  const mids = [av.mid, pts.mid, num.mid, age.mid];
  return { oneLine: Math.max(...mids) - Math.min(...mids) <= 4, overlap: pts.l < av.r || num.l < pts.r, ageVisible: age.w > 0, inside: age.r <= cr.width + 1 };
});

module.exports = async (check) => {
  const off = await start();
  try {
    await off.until(() => off.board().evaluate(() => !!document.querySelector(".spm-card-tools")), 8000, "badges");
    check("off by default", !(await measure(off.board())).oneLine);
  } finally { await off.close(); }

  const h = await start({ settings: { compactFooter: true } });
  try {
    await h.until(() => h.board().evaluate(() => !!document.querySelector(".spm-card-tools")), 8000, "badges");
    await h.wait(800);
    const on = await measure(h.board());
    check("on: avatar, points, number and age on one line", on.oneLine, on);
    check("on: nothing overlaps, age visible, all inside the card", !on.overlap && on.ageVisible && on.inside, on);
    await h.page.evaluate(() => localStorage.setItem("sn_spm_settings", JSON.stringify({ compactFooter: false })));
    await h.wait(1000);
    const left = await h.board().evaluate(() => document.querySelectorAll("[data-spm-orig-css]").length);
    check("switching it off restores the board's own styles", left === 0 && !(await measure(h.board())).oneLine, left);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
