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
        progTip: ((c1.querySelector(".spm-sk-prog")._spmTip || {}).lines || []).join("\n"), progDone: c3.querySelector(".spm-sk-prog").textContent,
        stale: cs(c3.querySelector(".spm-sk-activity")).color, fresh: cs(c1.querySelector(".spm-sk-activity")).color,
        missText: vis(c2.querySelector(".spm-sk-misstext")) ? c2.querySelector(".spm-sk-misstext").textContent : null, circlesHidden: !vis(c2.querySelector(".spm-sk-miss")),
        chip: (() => { const t = c3.querySelector(".spm-sk-tab"); return { bg: cs(t).backgroundColor, radius: cs(t).borderTopLeftRadius }; })(),
        proj: (() => { const e = c1.querySelector(".spm-enh-sub"), p = c1.querySelector(".spm-proj-sub"), er = e.getBoundingClientRect(), pr = p.getBoundingClientRect(), kr = c1.getBoundingClientRect();
          return { text: p.textContent, below: pr.top >= er.bottom - 1, inside: pr.right <= kr.right + 0.5 && pr.width > 20, color: cs(p).color, icon: getComputedStyle(p, "::before").width !== "auto" && getComputedStyle(p, "::before").content !== "none", tip: p.title }; })(),
        top: (() => { const t = c3.querySelector(".spm-sk-top"), num = t && t.querySelector(".spm-sk-num"), tabs = t && t.querySelector(".spm-sk-tabs");
          const head = c3.querySelector(".vtb-card-header-wrapper").getBoundingClientRect(), hl = c3.querySelector(".sn-card-component_headline").getBoundingClientRect(), kr = c3.getBoundingClientRect();
          const nr = num && num.getBoundingClientRect(), tr = tabs && tabs.lastElementChild.getBoundingClientRect();
          return { num: num && num.textContent, sameRow: !!(nr && tr) && Math.abs((nr.top + nr.bottom) / 2 - (tr.top + tr.bottom) / 2) < 3,
            numAlignedWithTitle: !!nr && Math.abs(nr.left - hl.left) < 2, tagsRight: !!tr && tr.right > kr.left + kr.width * 0.6, aboveTitle: !!nr && nr.bottom <= head.top + 1,
            titleHasNoNum: !c3.querySelector(".vtb-card-header-wrapper .spm-sk-num"), clearOfCorner: !!tr && tr.right <= kr.right - 20,
            gap: nr ? Math.round(hl.top - nr.bottom) : null }; })(),
        topGap: (() => { const t = c1.querySelector(".spm-sk-top"), hl = c1.querySelector(".sn-card-component_headline"), kr = c1.getBoundingClientRect();
          return { aboveNum: Math.round(t.getBoundingClientRect().top - kr.top), numToTitle: Math.round(hl.getBoundingClientRect().top - t.getBoundingClientRect().bottom) }; })(),
        labelledGap: (() => { const t = c3.querySelector(".spm-sk-top"), kr = c3.getBoundingClientRect(); return Math.round(t.getBoundingClientRect().top - kr.top); })(),
        plainTop: (() => { const t = c1.querySelector(".spm-sk-top"); return t && t.querySelector(".spm-sk-num")?.textContent; })()
      };
    });
    check("quiet style applies with the sketch layout", q.quiet, q);
    // The #number and labels move to the top line; they must not be added again on every refresh
    const count = () => b.evaluate(() => ["STRY0000001", "STRY0000003"].map((x) => { const c = document.getElementById(x + "_id");
      return `${c.querySelectorAll(".spm-sk-num").length}/${c.querySelectorAll(".spm-sk-tabs").length}`; }).join(" "));
    const first = await count(); await h.wait(2000); const later = await count();
    check("exactly one #number and one label row per card, stable over time", first === "1/0 1/1" && later === first, { first, later });
    check("no pill borders around the avatar and points; the number is bold", q.borders.every((w) => w === "0px") && Number(q.bold) >= 700 && q.pts === "5 pts", q);
    check("checklist as a progress bar with 1/3 and its items on hover; boxes hidden", q.boxesHidden && q.prog === "1/3" && /☐ Write the spec\n✓ Review with the team/.test(q.progTip), q);
    check("a finished checklist reads ✓ 2/2", q.progDone === "✓ 2/2", q.progDone);
    check("stale work notes in amber text, fresh ones not", q.stale === "rgb(161, 92, 0)" && q.fresh !== q.stale, q);
    check("missing fields as red text instead of circles", q.circlesHidden && /^No /.test(q.missText || "") && /Enhancement/.test(q.missText) && /Product/.test(q.missText), q);
    check("label tabs as tinted chips", q.chip.bg !== "rgb(39, 142, 252)" && q.chip.radius === "3px", q.chip);
    check("top line: #number on the left (aligned with the title), labels on the right, clear of the ⇥ corner", q.top.num === "#3" && q.top.sameRow &&
      q.top.numAlignedWithTitle && q.top.tagsRight && q.top.aboveTitle && q.top.titleHasNoNum && q.top.clearOfCorner, q.top);
    check("cards without labels still get the #number on the top line", q.plainTop === "#1", q.plainTop);
    check("#number sits right above the title, with only the card's own top padding above it", q.topGap.numToTitle <= 4 && q.topGap.aboveNum <= 12, q.topGap);
    check("a card with labels has no extra space at the top (same as one without)", Math.abs(q.labelledGap - q.topGap.aboveNum) <= 2, { labelled: q.labelledGap, plain: q.topGap.aboveNum });
    await h.turnOn(); await h.wait(700);
    const g = await b.evaluate(() => { const btn = document.querySelector("[id='STRY0000001_id'] > .spm-roll"), r = btn.getBoundingClientRect();
      const range = document.createRange(); range.selectNodeContents(btn); const t = range.getBoundingClientRect();
      return { dx: Math.round((t.left + t.right) / 2 - (r.left + r.width * 2 / 3)), dy: Math.round((t.top + t.bottom) / 2 - (r.top + r.height / 3)) }; });
    check("⇥ centred in its corner triangle", Math.abs(g.dx) <= 3 && Math.abs(g.dy) <= 3, g);
    check("Project on its own line under the Enhancement: blue, with a folder icon, inside the card", q.proj.text === "Kahua Project Delivery" && q.proj.below &&
      q.proj.inside && q.proj.color === "rgb(21, 101, 192)" && q.proj.icon && /^Project/.test(q.proj.tip), q.proj);
    // Narrow card: the Project line still shows, cut short with "…" (v3.17.0 pushed it off the edge)
    const narrow = await b.evaluate(async () => { const c = document.getElementById("STRY0000001_id"); c.style.width = "110px";
      await new Promise((r) => setTimeout(r, 700));
      const p = c.querySelector(".spm-proj-sub"), pr = p.getBoundingClientRect(), kr = c.getBoundingClientRect();
      return { visible: pr.width > 30 && pr.right <= kr.right + 0.5 && pr.left >= kr.left, cut: p.scrollWidth > p.clientWidth, overflow: getComputedStyle(p).textOverflow }; });
    check("on a narrow card the Project line still shows, cut short with an ellipsis", narrow.visible && narrow.cut && narrow.overflow === "ellipsis", narrow);
    await h.page.screenshot({ path: process.env.SPM_SHOT || "/dev/null" }).catch(() => {});
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
