// ==UserScript==
// @name         ServiceNow Sprint Plan Mode
// @namespace    https://github.com/cozmomk/playground
// @version      2.6.0
// @description  Copy Story -> close copy -> roll original to next sprint, on ServiceNow Visual Task Boards
// @match        https://*.service-now.com/*
// @match        https://*.servicenowservices.com/*
// @run-at       document-idle
// @grant        none
// @sandbox      raw
// @inject-into  page
// @updateURL    https://raw.githubusercontent.com/cozmomk/playground/main/servicenow-sprint-plan-mode/sprint-plan-mode.user.js
// @downloadURL  https://raw.githubusercontent.com/cozmomk/playground/main/servicenow-sprint-plan-mode/sprint-plan-mode.user.js
// @homepageURL  https://github.com/cozmomk/playground/tree/main/servicenow-sprint-plan-mode
// ==/UserScript==
// Generated from content.js: edit content.js, then rebuild this file (see README).

/*
 * ServiceNow Sprint Plan Mode  v2
 * Runs in the page's MAIN world (manifest "world": "MAIN") so it can use
 * ServiceNow's own g_form API and g_ck session token. The v1 script ran in
 * the extension's isolated world, where g_form does not exist, so it could
 * only type text into the Sprint box (which ServiceNow ignores on save).
 *
 * Flow (per story, while Sprint Plan Mode is ON):
 *   A. Open a STRY story          -> "Copy Story" highlighted; YOU click it (no auto-click by default)
 *   B. Copy opens                 -> State = Closed/Complete (green), Points + Update (yellow)
 *      You click Update           -> copy's points are remembered
 *   C. Original story reappears   -> Sprint = next sprint (green), Points = copy's (yellow), Update (yellow)
 *      You click Update           -> back to idle
 *
 * Toggle: floating button (bottom-right), or Alt+Shift+S in any ServiceNow frame.
 */
(() => {
  // Page window: plain `window` in the extension; `unsafeWindow` if a
  // userscript manager sandboxes the script.
  const W = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
  const VERSION = "2.6.0";
  const prior = W.__snSprintPlanLoaded;  // set by any v2.x copy that ran first in this frame
  if (prior === VERSION) return;          // same version twice (extension + userscript): run once
  W.__snSprintPlanLoaded = VERSION;       // makes older v2.x copies that load after us exit

  // ---- Settings you may need to tweak --------------------------------------
  const CFG = {
    table: "rm_story",
    copyLinkText: ["copy story"],                 // UI action label(s), case-insensitive
    closedStateLabels: ["closed", "complete", "closed complete"], // first match wins
    pointsField: "story_points",
    sprintField: "sprint",
    autoClickCopy: false,                         // true = click Copy Story for you after a countdown
    copyDelayMs: 3000,                            // countdown length when autoClickCopy is true
    copyGuardMs: 12 * 60 * 60 * 1000,             // never copy the same story twice within 12 h
    requiredFields: ["enhancement", "theme", "product"], // outlined red when empty (never blocks)
    sideBySide: true,                             // show the other story (original/copy) on the left
    workflowTtlMs: 30 * 60 * 1000                 // forget a half-finished flow after 30 min
  };

  const KEY_MODE = "sn_spm_on";
  // On/off flags of older versions (v1.0 Claude-chat extension; v2.0-2.2). Older versions
  // auto-clicked Copy Story and could loop; we keep their flags OFF so they stay idle.
  const OLD_MODE_KEYS = ["sn_vtb_sprint_plan_mode", "sn_spm_mode"];
  const OLD_BUTTON_IDS = ["sn-sprint-plan-toggle", "sn-spm-toggle"];
  const KEY_WF = "sn_spm_workflow";
  const KEY_COPIED = "sn_spm_copied";        // { STRY…: timestamp } stories copied recently, all tabs
  const KEY_LAST_AUTO = "sn_spm_last_auto";  // last auto-click, all tabs
  const TAG = "[Sprint Plan Mode]";
  const log = (...a) => console.info(TAG, ...a);

  log(`v${VERSION} loaded in`, window === window.top ? "TOP frame" : "iframe", location.pathname);

  // ---- Older copies: switch them off and warn -------------------------------
  let oldFound = prior && prior !== VERSION ? `older v2 script (${prior === true ? "v2.0-2.2" : prior})` : "";
  const suppressOldVersions = () => {
    for (const k of OLD_MODE_KEYS) if (localStorage.getItem(k) !== "false") localStorage.setItem(k, "false");
    for (const id of OLD_BUTTON_IDS) {
      const b = document.getElementById(id);
      if (b && b.style.display !== "none") {
        b.style.setProperty("display", "none", "important");
        oldFound = oldFound || (id === "sn-sprint-plan-toggle" ? "original v1.0 extension" : "older v2 script");
      }
    }
    if (!oldFound || !document.body || document.getElementById("sn-spm-warn")) return;
    console.warn(TAG, "Found and switched off:", oldFound);
    const w = document.createElement("div");
    w.id = "sn-spm-warn";
    w.style.cssText =
      "position:fixed;bottom:70px;right:24px;z-index:2147483647;max-width:360px;background:#b00020;" +
      "color:#fff;padding:10px 14px;border-radius:6px;font:600 13px Arial,sans-serif;" +
      "box-shadow:0 4px 12px rgba(0,0,0,.3)";
    w.textContent = `⚠ Another Sprint Plan Mode is installed (${oldFound}). It has been switched off, ` +
      "but please remove it: chrome://extensions and the Tampermonkey dashboard should list only v" + VERSION + ".";
    document.body.appendChild(w);
  };
  suppressOldVersions();

  // ---- State ---------------------------------------------------------------
  // The on/off setting is kept in localStorage and mirrored in a cookie, so it survives
  // if the page wipes localStorage (reported: opening a story turned the mode off).
  const COOKIE = "sn_spm_on";
  const readCookie = () => (document.cookie.match(/(?:^|;\s*)sn_spm_on=([01])/) || [])[1];
  const writeCookie = (v) => {
    document.cookie = `${COOKIE}=${v ? 1 : 0}; path=/; max-age=${60 * 60 * 24 * 30}; SameSite=Lax; Secure`;
  };
  const isOn = () => {
    const v = localStorage.getItem(KEY_MODE);
    if (v !== null) return v === "true";
    const c = readCookie();
    if (c === "1") {
      console.warn(TAG, "On/off setting was missing from localStorage (wiped by the page?); restored ON from cookie.");
      localStorage.setItem(KEY_MODE, "true");
      return true;
    }
    return false;
  };
  const setOn = (v) => { localStorage.setItem(KEY_MODE, String(v)); writeCookie(v); };

  // Diagnostics: log any change to the setting made by another page or frame
  window.addEventListener("storage", (e) => {
    if (e.key === KEY_MODE) log(`setting changed ${e.oldValue} -> ${e.newValue} by`, e.url);
    else if (e.key === null) console.warn(TAG, "localStorage was cleared by", e.url);
  });

  const getWf = () => {
    try {
      const wf = JSON.parse(sessionStorage.getItem(KEY_WF));
      if (wf && Date.now() - (wf.ts || 0) < CFG.workflowTtlMs) return wf;
    } catch {}
    return { step: "IDLE" };
  };
  const setWf = (wf) => sessionStorage.setItem(KEY_WF, JSON.stringify({ ...wf, ts: Date.now() }));
  const resetWf = () => setWf({ step: "IDLE" });

  // Stories already copied (guards against duplicate copies, even across reloads and tabs)
  // Also mirrored in a cookie, so a localStorage wipe can't re-enable a duplicate copy
  const getCopied = () => {
    try {
      const ls = localStorage.getItem(KEY_COPIED);
      if (ls) return JSON.parse(ls) || {};
      const m = document.cookie.match(/(?:^|;\s*)sn_spm_copied=([^;]*)/);
      return m ? JSON.parse(decodeURIComponent(m[1])) || {} : {};
    } catch { return {}; }
  };
  const markCopied = (num) => {
    const c = getCopied();
    const now = Date.now();
    for (const k of Object.keys(c)) if (now - c[k] > CFG.copyGuardMs) delete c[k];
    c[num] = now;
    const json = JSON.stringify(c);
    localStorage.setItem(KEY_COPIED, json);
    document.cookie = `sn_spm_copied=${encodeURIComponent(json)}; path=/; max-age=${Math.ceil(CFG.copyGuardMs / 1000)}; SameSite=Lax; Secure`;
  };
  const copiedAt = (num) => {
    const t = getCopied()[num];
    return t && Date.now() - t < CFG.copyGuardMs ? t : 0;
  };

  // ---- UI helpers ----------------------------------------------------------
  const PALETTE = {
    green: ["#d4edda", "#28a745", "#155724"],
    yellow: ["#fff3cd", "#ffc107", "#856404"]
  };
  const touched = new Map();   // element -> its original inline styles, restored on OFF
  const highlight = (el, color) => {
    if (!el) return;
    if (!touched.has(el)) {
      touched.set(el, ["background-color", "outline", "color"].map((p) =>
        [p, el.style.getPropertyValue(p), el.style.getPropertyPriority(p)]));
    }
    const [bg, border, fg] = PALETTE[color];
    el.style.setProperty("background-color", bg, "important");
    el.style.setProperty("outline", `3px solid ${border}`, "important");
    el.style.setProperty("color", fg, "important");
  };

  // Messages sit in a dock at the bottom-left of the form frame, clear of the header buttons
  const dock = () => {
    let d = document.getElementById("sn-spm-dock");
    if (!d) {
      d = document.createElement("div");
      d.id = "sn-spm-dock";
      d.style.cssText =
        "position:fixed;bottom:8px;left:8px;z-index:2147483647;max-width:440px;" +
        "display:flex;flex-direction:column;gap:6px;font:600 13px Arial,sans-serif";
      document.documentElement.appendChild(d);
      const css = document.createElement("style");
      css.textContent =
        ".sn-spm-missing{outline:3px solid #dc3545 !important;background-color:#f8d7da !important}";
      document.head.appendChild(css);
    }
    d.style.left = document.getElementById("sn-spm-ref-panel") ? "calc(50vw + 8px)" : "8px";
    return d;
  };
  const dockBox = (id, bg) => {
    let b = document.getElementById(id);
    if (!b) {
      b = document.createElement("div");
      b.id = id;
      b.style.cssText = `background:${bg};color:#fff;padding:8px 12px;border-radius:6px;` +
        "box-shadow:0 4px 12px rgba(0,0,0,.3)";
      dock().appendChild(b);
    }
    return b;
  };
  const smallButton = (label, onClick) => {
    const a = document.createElement("button");
    a.type = "button";
    a.textContent = label;
    a.style.cssText = "margin-left:8px;padding:2px 8px;border-radius:4px;border:0;cursor:pointer";
    a.onclick = onClick;
    return a;
  };

  // ---- Activity log + status box ------------------------------------------
  // Every change the script makes (or sees you make) is logged for this tab, and the status
  // box shows the latest one, the next thing to do, and an expandable history.
  const KEY_LOG = "sn_spm_log";
  const KEY_LOG_OPEN = "sn_spm_log_open";
  const getLog = () => {
    try { return JSON.parse(sessionStorage.getItem(KEY_LOG)) || []; } catch { return []; }
  };
  const logEvent = (msg, onceKey) => {
    const l = getLog();
    if (onceKey && l.some((e) => e.k === onceKey)) return;   // don't repeat on page reloads
    l.push({ t: Date.now(), msg, k: onceKey || null });
    sessionStorage.setItem(KEY_LOG, JSON.stringify(l.slice(-40)));
    log(msg);
    renderBanner();
  };
  const el = (tag, text, css) => {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (css) e.style.cssText = css;
    return e;
  };
  const hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  let current = null;   // { text, action } of the current "Next:" instruction
  const renderBanner = () => {
    if (!current || !isOn() || !document.body) return;
    const b = dockBox("sn-spm-banner", "#1f2d3d");
    b.replaceChildren();
    const l = getLog();
    const last = l[l.length - 1];
    if (last) b.appendChild(el("div", `✔ ${last.msg}`, "font-weight:400;opacity:.9;margin-bottom:6px"));
    const next = el("div");
    next.appendChild(el("span", "⚡ Next: ", "color:#ffc107"));
    next.appendChild(el("span", current.text));
    if (current.action) next.appendChild(smallButton(current.action.label, current.action.onClick));
    next.appendChild(smallButton("×", () => clearBanner()));
    b.appendChild(next);
    if (l.length) {
      const open = sessionStorage.getItem(KEY_LOG_OPEN) === "1";
      const t = el("div", `${open ? "▾" : "▸"} History (${l.length})`,
        "margin-top:6px;font-weight:400;opacity:.8;cursor:pointer;user-select:none");
      t.onclick = () => { sessionStorage.setItem(KEY_LOG_OPEN, open ? "0" : "1"); renderBanner(); };
      b.appendChild(t);
      if (open) {
        const list = el("div", "", "margin-top:4px;max-height:180px;overflow:auto;font-weight:400;font-size:12px");
        for (const e of l.slice().reverse()) list.appendChild(el("div", `${hhmm(e.t)}  ${e.msg}`, "padding:2px 0"));
        b.appendChild(list);
      }
    }
  };
  const banner = (text, action) => { current = { text, action }; renderBanner(); };
  const clearBanner = () => { current = null; document.getElementById("sn-spm-banner")?.remove(); };

  // Turning the mode off removes everything the script added to the page
  const cleanupUi = () => {
    clearInterval(countdown);
    for (const [node, saved] of touched) {
      for (const [prop, val, prio] of saved) val ? node.style.setProperty(prop, val, prio) : node.style.removeProperty(prop);
    }
    touched.clear();
    document.querySelectorAll(".sn-spm-missing").forEach((n) => n.classList.remove("sn-spm-missing"));
    document.getElementById("sn-spm-copy-btn")?.remove();
    document.getElementById("sn-spm-dock")?.remove();
    removeSplit();
    document.getElementById("sn-spm-role-bar")?.remove();
    current = null;
    handledKey = null;
  };

  // Floating toggle: top frame only
  const ensureToggle = () => {
    if (window !== window.top || !document.body) return;
    let btn = document.getElementById("sn-spm-toggle-v2");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "sn-spm-toggle-v2";
      btn.type = "button";
      btn.style.cssText =
        "position:fixed;bottom:20px;right:24px;z-index:2147483647;padding:10px 16px;" +
        "border-radius:6px;border:0;color:#fff;font:600 13px Arial,sans-serif;" +
        "cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.25)";
      btn.addEventListener("click", (e) => {
        if (!e.isTrusted) return log("ignored a scripted click on the toggle button");
        toggle("button");
      });
      document.body.appendChild(btn);
    }
    btn.textContent = isOn() ? "⚡ Sprint Plan Mode: ON" : "Sprint Plan Mode: OFF";
    btn.style.backgroundColor = isOn() ? "#28a745" : "#343a40";
  };

  function toggle(source) {
    setOn(!isOn());
    resetWf();
    handledKey = null;
    clearInterval(countdown);
    log("mode", isOn() ? "ON" : "OFF", "via", source);
    ensureToggle();
    if (!isOn()) cleanupUi();
  }

  document.addEventListener("keydown", (e) => {
    if (e.isTrusted && e.altKey && e.shiftKey && e.code === "KeyS") { e.preventDefault(); toggle("Alt+Shift+S"); }
  }, true);

  // ---- ServiceNow helpers --------------------------------------------------
  const gf = () => W.g_form;

  const onStoryForm = () => {
    const g = gf();
    try { return g && g.getTableName && g.getTableName() === CFG.table; } catch { return false; }
  };

  const storyNumber = () => (gf().getValue("number") || "").trim();

  const updateButton = () =>
    document.getElementById("sysverb_update") || document.getElementById("sysverb_update_bottom");

  const findCopyLink = () =>
    Array.from(document.querySelectorAll("a, button, input[type=button], input[type=submit]"))
      .find((el) => CFG.copyLinkText.includes((el.textContent || el.value || "").trim().toLowerCase()));

  const setClosedState = () => {
    const sel = gf().getControl("state");
    if (!sel || !sel.options) return false;
    for (const label of CFG.closedStateLabels) {
      const opt = Array.from(sel.options).find((o) => o.text.trim().toLowerCase() === label);
      if (opt) {
        const from = sel.options[sel.selectedIndex]?.text.trim() || "(empty)";
        gf().setValue("state", opt.value);
        highlight(sel, "green");
        return { from, to: opt.text.trim() };
      }
    }
    return false;
  };

  // Table API call using the session token ServiceNow exposes as g_ck
  const api = async (path) => {
    const r = await fetch(path, {
      credentials: "same-origin",
      headers: { Accept: "application/json", "X-UserToken": W.g_ck || "" }
    });
    if (!r.ok) throw new Error(`HTTP ${r.status} for ${path}`);
    return (await r.json()).result;
  };

  // "BA 2026-12-14" -> "BA 2026-12-28"
  const nameplus14 = (label) => {
    const m = (label || "").trim().match(/^(.*?)(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const d = new Date(Date.UTC(+m[2], +m[3] - 1, +m[4] + 14));
    return m[1] + d.toISOString().slice(0, 10);
  };

  // Next sprint = same assignment group, earliest start_date after the current one.
  // Fallback: sprint whose name is the current name's date + 14 days.
  const findNextSprint = async () => {
    const curId = gf().getValue(CFG.sprintField);
    const curName = gf().getDisplayBox(CFG.sprintField)?.value || "";
    const F = "sys_id,short_description,start_date,end_date,assignment_group";

    if (curId) {
      const cur = await api(`/api/now/table/rm_sprint/${curId}?sysparm_fields=${F}&sysparm_exclude_reference_link=true`);
      if (cur && cur.start_date) {
        let q = `start_date>${cur.start_date}^ORDERBYstart_date`;
        if (cur.assignment_group) q = `assignment_group=${cur.assignment_group}^` + q;
        const next = await api(`/api/now/table/rm_sprint?sysparm_query=${encodeURIComponent(q)}&sysparm_limit=1&sysparm_fields=${F}&sysparm_exclude_reference_link=true`);
        if (next && next[0]) return { id: next[0].sys_id, name: next[0].short_description, from: curName };
      }
    }
    const guess = nameplus14(curName);
    if (guess) {
      const hit = await api(`/api/now/table/rm_sprint?sysparm_query=${encodeURIComponent("short_description=" + guess)}&sysparm_limit=1&sysparm_fields=${F}`);
      if (hit && hit[0]) return { id: hit[0].sys_id, name: hit[0].short_description, from: curName };
    }
    return null;
  };

  // ---- Required fields (outlined red when empty; never blocks) --------------
  const apiValues = {};   // sys_id -> values of required fields that aren't on this form view
  const checkRequired = () => {
    const g = gf();
    const missing = [];
    const offForm = [];
    for (const f of CFG.requiredFields) {
      let ctl = null, label = f;
      try { ctl = g.getDisplayBox(f) || g.getControl(f); } catch {}
      try { label = (g.getLabelOf(f) || f).trim(); } catch {}
      if (ctl) {
        const empty = !String(g.getValue(f) || "").trim();
        ctl.classList.toggle("sn-spm-missing", empty);
        if (empty) missing.push(label);
      } else {
        offForm.push(f);
      }
    }
    // Fields not on this form view: read the saved record once
    const id = g.getUniqueValue && g.getUniqueValue();
    if (offForm.length && id && id !== "-1") {
      if (!apiValues[id]) {
        apiValues[id] = "loading";
        api(`/api/now/table/${CFG.table}/${id}?sysparm_fields=${offForm.join(",")}&sysparm_exclude_reference_link=true`)
          .then((r) => { apiValues[id] = r || {}; })
          .catch((e) => { apiValues[id] = { _error: e.message }; });
      } else if (typeof apiValues[id] === "object" && !apiValues[id]._error) {
        for (const f of offForm) {
          if (!String(apiValues[id][f] || "").trim()) missing.push(`${f[0].toUpperCase()}${f.slice(1)} (not on this form)`);
        }
      }
    }
    const note = document.getElementById("sn-spm-missing-note");
    if (!missing.length) { note?.remove(); return; }
    const text = `Missing: ${missing.join(", ")}. Fill in before saving (not required by the script).`;
    if (note && note.dataset.text === text) return;
    const n = dockBox("sn-spm-missing-note", "#b02a37");
    n.dataset.text = text;
    n.textContent = "⚠ " + text;
  };

  // A "Copy Story" button in the form header, next to Update (the real one is in a menu)
  const addCopyButton = (onClick) => {
    if (document.getElementById("sn-spm-copy-btn")) return;
    const b = document.createElement("button");
    b.id = "sn-spm-copy-btn";
    b.type = "button";
    b.textContent = "Copy Story";
    const upd = updateButton();
    b.className = upd ? upd.className.replace(/\baction_context\b/g, "") : "btn btn-default";
    b.style.setProperty("margin-right", "4px");
    highlight(b, "yellow");
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); onClick(); });
    if (upd && upd.parentNode) upd.parentNode.insertBefore(b, upd);
    else { b.style.cssText += ";position:fixed;top:8px;right:8px;z-index:2147483647"; document.body.appendChild(b); }
  };

  // ---- Side-by-side view ---------------------------------------------------
  // The other story (original or copy) loads in a panel on the left half of the story window,
  // and each side gets a coloured label. ServiceNow's overlay is widened to make room.
  const ROLE = {
    ORIGINAL: { color: "#6f42c1", label: "ORIGINAL" },
    COPY: { color: "#0d6efd", label: "COPY" }
  };
  const KEY_SPLIT = "sn_spm_split";   // "0" = user hid the side-by-side view (this tab)
  const splitWanted = () => CFG.sideBySide && sessionStorage.getItem(KEY_SPLIT) !== "0";
  const isRefFrame = () => {
    try { return !!window.frameElement && window.frameElement.id === "sn-spm-ref-frame"; } catch { return false; }
  };
  const quoted = (t) => (t ? ` "${t}"` : "");

  // ServiceNow's story overlay (the dialog holding this frame), if there is one
  const overlayNodes = () => {
    try {
      const fe = window.frameElement;
      const dlg = fe && fe.closest(".modal-dialog, [role=dialog], .modal-content");
      return [...new Set([dlg, dlg && dlg.closest(".modal-dialog")].filter(Boolean))];
    } catch { return []; }
  };
  const widenOverlay = () => {
    for (const node of overlayNodes()) {
      if (node.dataset.snSpmWidth === undefined) {   // original size, kept on the overlay itself
        node.dataset.snSpmWidth = node.style.width;
        node.dataset.snSpmMaxWidth = node.style.maxWidth;
      }
      node.style.width = "96vw";
      node.style.maxWidth = "96vw";
    }
  };
  const restoreOverlay = () => {
    for (const node of overlayNodes()) {
      if (node.dataset.snSpmWidth === undefined) continue;
      node.style.width = node.dataset.snSpmWidth;
      node.style.maxWidth = node.dataset.snSpmMaxWidth;
      delete node.dataset.snSpmWidth;
      delete node.dataset.snSpmMaxWidth;
    }
  };

  let splitSavedMargin = null;
  const removeSplit = () => {
    document.getElementById("sn-spm-ref-panel")?.remove();
    if (splitSavedMargin !== null && document.body) {
      splitSavedMargin ? document.body.style.setProperty("margin-left", splitSavedMargin)
        : document.body.style.removeProperty("margin-left");
      splitSavedMargin = null;
    }
    restoreOverlay();
    const d = document.getElementById("sn-spm-dock");
    if (d) d.style.left = "8px";
  };

  // role = what THIS form is; other = { role, num, sd, id } shown on the left
  const showSideBySide = (role, num, sd, other) => {
    // Label on this form
    let bar = document.getElementById("sn-spm-role-bar");
    if (!bar) {
      bar = el("div");
      bar.id = "sn-spm-role-bar";
      document.body.prepend(bar);
    }
    bar.replaceChildren();
    bar.style.cssText = `background:${ROLE[role].color};color:#fff;padding:6px 12px;` +
      "font:700 14px Arial,sans-serif;display:flex;align-items:center;gap:8px";
    bar.appendChild(el("span", `${ROLE[role].label} — ${num}${quoted(sd)}`));
    if (other && other.id) {
      const want = splitWanted();
      bar.appendChild(smallButton(want ? `Hide ${ROLE[other.role].label.toLowerCase()}` :
        `Show ${ROLE[other.role].label.toLowerCase()} side-by-side`, () => {
        sessionStorage.setItem(KEY_SPLIT, want ? "0" : "1");
        showSideBySide(role, num, sd, other);
      }));
    }
    if (!other || !other.id || !splitWanted()) { removeSplit(); return; }
    if (document.getElementById("sn-spm-ref-panel")) return;

    splitSavedMargin = document.body.style.getPropertyValue("margin-left");
    widenOverlay();
    document.body.style.setProperty("margin-left", "50vw", "important");

    const panel = el("div", "",
      "position:fixed;top:0;left:0;bottom:0;width:50vw;z-index:2147483646;display:flex;" +
      `flex-direction:column;background:#fff;border-right:4px solid ${ROLE[other.role].color}`);
    panel.id = "sn-spm-ref-panel";
    panel.appendChild(el("div", `${ROLE[other.role].label} — ${other.num}${quoted(other.sd)}  (reference)`,
      `background:${ROLE[other.role].color};color:#fff;padding:6px 12px;font:700 14px Arial,sans-serif`));
    const f = el("iframe", "", "flex:1;border:0;width:100%");
    f.id = "sn-spm-ref-frame";
    f.src = `/${CFG.table}.do?sys_id=${encodeURIComponent(other.id)}`;
    panel.appendChild(f);
    document.documentElement.appendChild(panel);
    const d = document.getElementById("sn-spm-dock");
    if (d) d.style.left = "calc(50vw + 8px)";
  };

  // ---- Workflow ------------------------------------------------------------
  let handledKey = null;   // stops re-running a step on the same page
  let countdown = null;

  const processForm = () => {
    if (!isOn() || !document.body || !onStoryForm()) return;
    const num = storyNumber();
    if (!num.startsWith("STRY")) return;
    checkRequired();
    if (isRefFrame()) return;   // the side-by-side reference panel: view only

    const wf = getWf();
    const key = `${wf.step}:${num}`;
    if (handledKey === key) return;
    handledKey = key;

    // A: original story open -> wait for Copy Story to be clicked
    if (wf.step === "IDLE") {
      removeSplit();
      const link = findCopyLink();
      if (!link) { banner(`${num} has no "Copy Story" action, so it can't be rolled over here.`); return; }
      const sd = gf().getValue("short_description") || "";

      // Whoever clicks Copy Story (you, the header button, or auto-click), this records it
      let armed = false;
      const arm = () => {
        if (armed) return;
        armed = true;
        highlight(link, "yellow");
        link.addEventListener("click", () => {
          if (!isOn()) return;
          clearInterval(countdown);
          markCopied(num);
          setWf({ step: "COPY_OPEN", orig: num, origId: gf().getUniqueValue(), origSd: sd });
          logEvent(`Copy Story clicked on ${num}${sd ? ` "${sd}"` : ""}`);
          banner("wait for ServiceNow to open the copy.");
        }, { capture: true, once: true });
      };

      addCopyButton(() => {
        const prevAt = copiedAt(num);
        if (prevAt && !confirm(`${num} was already copied at ${new Date(prevAt).toLocaleTimeString()}. Copy it again?`)) return;
        arm();
        link.click();
      });

      const prev = copiedAt(num);
      if (prev) {
        banner(`nothing. ${num} was already copied at ${hhmm(prev)}, so it won't be copied again. ` +
          "Use Copy Story (top bar) only if you really need a second copy.");
        return;
      }

      arm();
      if (!CFG.autoClickCopy) {
        banner(`click the yellow Copy Story button in the top bar to make a closed copy of ${num}.`);
        return;
      }

      const last = Number(localStorage.getItem(KEY_LAST_AUTO)) || 0;
      if (Date.now() - last < 60 * 1000) {
        banner(`click Copy Story in the top bar (auto-copy is paused: max one per minute).`);
        return;
      }
      let left = Math.ceil(CFG.copyDelayMs / 1000);
      const cancel = { label: "Skip this story", onClick: () => { clearInterval(countdown); banner(`nothing; ${num} was skipped.`); } };
      banner(`copying ${num} in ${left}s…`, cancel);
      countdown = setInterval(() => {
        left -= 1;
        if (left > 0) return banner(`copying ${num} in ${left}s…`, cancel);
        clearInterval(countdown);
        localStorage.setItem(KEY_LAST_AUTO, String(Date.now()));
        link.click();
      }, 1000);
      return;
    }

    // B: the copy is open
    if (wf.step === "COPY_OPEN") {
      if (num === wf.orig) {
        // ServiceNow showed the original again instead of the copy. Never start over by
        // ourselves (that re-copied in a loop in v2.1); wait for the copy or a manual reset.
        banner(`open the new copy of ${num} from the board (ServiceNow showed the original again), or Reset to start over.`, {
          label: "Reset", onClick: () => { resetWf(); handledKey = null; clearBanner(); }
        });
        return;
      }
      const copySd = gf().getValue("short_description") || "";
      logEvent(`${wf.orig} copied → ${num}${copySd ? ` "${copySd}"` : ""}`, `copied:${num}`);
      const st = setClosedState();
      if (st && st.from !== st.to) logEvent(`${num} state changed from ${st.from} to ${st.to} (not saved yet)`, `state:${num}`);
      const pts = gf().getControl(CFG.pointsField);
      if (pts) { highlight(pts, "yellow"); pts.focus(); pts.select?.(); }
      const upd = updateButton();
      if (upd) {
        highlight(upd, "yellow");
        upd.addEventListener("click", () => {
          if (!isOn()) return;
          const points = gf().getValue(CFG.pointsField);
          setWf({ step: "ROLLOVER", orig: wf.orig, origId: wf.origId, origSd: wf.origSd,
            copy: num, copyId: gf().getUniqueValue(), copySd: gf().getValue("short_description") || "", points });
          logEvent(`${num} saved and closed with ${points || "no"} points (Update pressed)`, `saved:${num}`);
        }, { capture: true, once: true });
      }
      banner((st ? "" : "set State to Closed/Complete yourself (no such option was found). Then ") +
        `set Points (yellow) to the actual points, then click Update (yellow) to save and close the copy. ` +
        `${wf.orig} will reopen for the sprint change.`);
      showSideBySide("COPY", num, gf().getValue("short_description") || "",
        { role: "ORIGINAL", num: wf.orig, sd: wf.origSd, id: wf.origId });
      return;
    }

    // C: back on the original
    if (wf.step === "ROLLOVER") {
      if (num !== wf.orig) {
        banner(`open ${wf.orig} (the original) to move it to the next sprint, or Reset to start over.`, { label: "Reset", onClick: () => { resetWf(); handledKey = null; clearBanner(); } });
        return;
      }
      if (wf.points !== undefined && wf.points !== "") {
        const oldPts = gf().getValue(CFG.pointsField) || "";
        gf().setValue(CFG.pointsField, wf.points);
        highlight(gf().getControl(CFG.pointsField), "yellow");
        if (String(oldPts) !== String(wf.points)) {
          logEvent(`${num} points changed from ${oldPts || "(empty)"} to ${wf.points} to match ${wf.copy || "the copy"} (not saved yet)`, `pts:${num}:${wf.points}`);
        }
      }
      const upd = updateButton();
      if (upd) {
        highlight(upd, "yellow");
        upd.addEventListener("click", () => {
          if (!isOn()) return;
          const sprintName = gf().getDisplayBox(CFG.sprintField)?.value || "";
          logEvent(`${num} saved with sprint ${sprintName} (Update pressed). Rollover done.`, `done:${num}`);
          resetWf();
        }, { capture: true, once: true });
      }
      showSideBySide("ORIGINAL", num, gf().getValue("short_description") || "",
        { role: "COPY", num: wf.copy, sd: wf.copySd, id: wf.copyId });
      banner(`wait: looking up the next sprint for ${num}…`);
      findNextSprint()
        .then((next) => {
          if (!next) {
            highlight(gf().getDisplayBox(CFG.sprintField), "yellow");
            banner(`pick the next sprint for ${num} with the 🔍 next to Sprint (it couldn't be found automatically), check Points (yellow), then click Update.`);
            return;
          }
          gf().setValue(CFG.sprintField, next.id, next.name);
          highlight(gf().getDisplayBox(CFG.sprintField), "green");
          logEvent(`${num} sprint changed from ${next.from || "(empty)"} to ${next.name} (not saved yet)`, `sprint:${num}:${next.id}`);
          banner(`check Sprint (green) and Points (yellow) on ${num}, then click Update (yellow) to save. That finishes this story.`);
        })
        .catch((err) => {
          console.error(TAG, err);
          highlight(gf().getDisplayBox(CFG.sprintField), "yellow");
          banner(`pick the next sprint for ${num} with the 🔍 next to Sprint (lookup failed: ${err.message}), check Points (yellow), then click Update.`);
        });
    }
  };

  let lastMode = null;
  const watchMode = () => {
    const now = isOn();
    if (lastMode !== null && now !== lastMode) {
      log(`mode is now ${now ? "ON" : "OFF"} (stored value: ${localStorage.getItem(KEY_MODE)}, cookie: ${readCookie()})`);
      if (now) handledKey = null; else cleanupUi();
    }
    lastMode = now;
  };
  const tick = () => { suppressOldVersions(); watchMode(); ensureToggle(); processForm(); };
  tick();
  setInterval(tick, 500);
})();
