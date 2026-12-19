// F10: if ServiceNow's board markup changes (simulated here by removing the card footer
// section and the swimlanes), the script warns once in the console and skips those parts
// instead of misplacing them.
const { start } = require("./lib/harness");

module.exports = async (check) => {
  const h = await start({ settings: { compactFooter: true } });
  try {
    const b = h.board();
    await h.until(() => b.evaluate(() => !!document.querySelector(".spm-card-tools")), 8000, "badges");
    await b.evaluate(() => {
      document.querySelectorAll(".vtb-card-component-meta-wrapper").forEach((m) => m.classList.remove("vtb-card-component-meta-wrapper"));
      document.querySelectorAll("li.swim-lane-li").forEach((s) => s.classList.replace("swim-lane-li", "swim-lane-renamed"));
    });
    await h.wait(2000);
    const footer = h.log.warnings.filter((w) => w.includes("Card footer"));
    const totals = h.log.warnings.filter((w) => w.includes("Swimlanes"));
    check("one warning for the missing card footer section", footer.length === 1, h.log.warnings);
    check("one warning for the missing swimlanes", totals.length === 1, h.log.warnings);
    check("warnings name the version and how to switch the part off", footer[0] && /v\d+\.\d+\.\d+/.test(footer[0]) && /⚙/.test(footer[0]), footer[0]);
    check("no page errors", h.log.errors.length === 0, h.log.errors);
  } finally { await h.close(); }
};
