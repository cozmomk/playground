// ==UserScript==
// @name         ServiceNow Sprint Plan Mode
// @namespace    https://github.com/cozmomk/playground
// @version      2.7.0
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
  const VERSION = "2.7.0";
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
    requiredFields: ["enhancement", "theme", "product", "project"], // outlined red when empty (never blocks)
    sideBySide: true,                             // copy on the left, original on the right
    notesField: "work_notes",                     // the copy's "Notes on progress or actions taken"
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
  // Styling follows ServiceNow's own look: Source Sans Pro, white cards, thin grey borders,
  // a coloured left edge, small pill tags and outlined buttons.
  const FONT = '"Source Sans Pro", SourceSansPro, Lato, "Helvetica Neue", Arial, sans-serif';
  const C = {
    navy: "#032d42", text: "#1d2a35", muted: "#5d6b77", border: "#c9d1d8", line: "#e6eaee",
    copy: "#2e7d32",       // COPY: complete, work that was done
    original: "#1565c0",   // ORIGINAL: work planned
    red: "#c62828"
  };
  const ensureStyles = () => {
    if (document.getElementById("sn-spm-style")) return;
    const css = document.createElement("style");
    css.id = "sn-spm-style";
    css.textContent = `
      .sn-spm-missing{outline:2px solid ${C.red} !important;outline-offset:1px;background-color:#fdecea !important}
      .spm-ui{font-family:${FONT};font-size:13px;color:${C.text};line-height:1.35;box-sizing:border-box}
      .spm-ui *{box-sizing:border-box}
      .spm-card{background:#fff;border:1px solid ${C.border};border-left:6px solid var(--spm-c);border-radius:4px;
        box-shadow:0 1px 3px rgba(3,45,66,.12)}
      .spm-head{display:flex;align-items:center;gap:10px;padding:8px 12px}
      .spm-card .spm-head + .spm-body{border-top:1px solid ${C.line}}
      .spm-tag{background:var(--spm-c);color:#fff;font-weight:700;font-size:11px;letter-spacing:.08em;
        padding:2px 9px;border-radius:10px;white-space:nowrap}
      .spm-title{font-weight:700;font-size:14px;color:var(--spm-c);white-space:nowrap}
      .spm-sub{color:${C.muted};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0}
      .spm-body{padding:10px 12px;display:grid;grid-template-columns:max-content 1fr;gap:8px 12px;align-items:center}
      .spm-label{color:${C.muted};text-align:right}
      .spm-hint{color:${C.muted};font-size:12px}
      .spm-input{width:100%;border:1px solid #b6bec5;border-radius:3px;padding:5px 8px;font:13px ${FONT};color:${C.text};background:#fff}
      .spm-input:focus{outline:2px solid #278efc;outline-offset:0;border-color:#278efc}
      textarea.spm-input{min-height:64px;resize:vertical}
      .spm-btn{border:1px solid #b6bec5;background:#fff;color:${C.text};border-radius:3px;padding:3px 10px;
        font:600 12px ${FONT};cursor:pointer;white-space:nowrap}
      .spm-btn:hover{background:#eef2f5}
      .spm-box{background:#fff;border:1px solid ${C.border};border-left:4px solid ${C.navy};border-radius:4px;
        padding:9px 12px;box-shadow:0 4px 14px rgba(3,45,66,.18)}
      .spm-box.spm-warn{border-left-color:${C.red};background:#fff6f6;color:#7f1d1d}
      .spm-last{color:${C.muted};margin-bottom:6px}
      .spm-last b{color:${C.copy}}
      .spm-next b{color:${C.navy}}
      .spm-row{display:flex;align-items:flex-start;gap:8px}
      .spm-link{color:#0b6ea8;cursor:pointer;margin-top:6px;user-select:none;font-size:12px}
      .spm-history{margin-top:4px;max-height:180px;overflow:auto;font-size:12px;color:${C.muted}}
      .spm-history div{padding:2px 0;border-top:1px solid ${C.line}}
    `;
    (document.head || document.documentElement).appendChild(css);
  };

  const PALETTE = {
    green: ["#e8f5e9", "#2e7d32", "#1b5e20"],
    yellow: ["#fff8e1", "#f2b400", "#5d4200"]
  };
  const touched = new Map();   // element -> its original inline styles, restored on OFF
  const highlight = (el, color) => {
    if (!el) return;
    if (!touched.has(el)) {
      touched.set(el, ["background-color", "outline", "outline-offset", "color"].map((p) =>
        [p, el.style.getPropertyValue(p), el.style.getPropertyPriority(p)]));
    }
    const [bg, border, fg] = PALETTE[color];
    el.style.setProperty("background-color", bg, "important");
    el.style.setProperty("outline", `2px solid ${border}`, "important");
    el.style.setProperty("outline-offset", "1px", "important");
    el.style.setProperty("color", fg, "important");
  };

  // Messages sit in a dock at the bottom of the story's own half, clear of the header buttons
  let mainSide = "left";   // which half the story form uses when the split view is on
  const placeDock = (d) => {
    const split = !!document.getElementById("sn-spm-ref-panel");
    d.style.left = split && mainSide === "right" ? "calc(50vw + 10px)" : "10px";
  };
  const dock = () => {
    ensureStyles();
    let d = document.getElementById("sn-spm-dock");
    if (!d) {
      d = document.createElement("div");
      d.id = "sn-spm-dock";
      d.className = "spm-ui";
      d.style.cssText = "position:fixed;bottom:10px;left:10px;z-index:2147483647;width:440px;" +
        "max-width:calc(50vw - 20px);display:flex;flex-direction:column;gap:6px";
      document.documentElement.appendChild(d);
    }
    placeDock(d);
    return d;
  };
  const dockBox = (id, warn) => {
    let b = document.getElementById(id);
    if (!b) {
      b = document.createElement("div");
      b.id = id;
      b.className = "spm-box" + (warn ? " spm-warn" : "");
      dock().appendChild(b);
    }
    return b;
  };
  const smallButton = (label, onClick) => {
    const a = document.createElement("button");
    a.type = "button";
    a.className = "spm-btn";
    a.textContent = label;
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
    const b = dockBox("sn-spm-banner");
    b.replaceChildren();
    const l = getLog();
    const last = l[l.length - 1];
    if (last) {
      const d = el("div"); d.className = "spm-last";
      d.append(el("b", "✔ "), el("span", last.msg));
      b.appendChild(d);
    }
    const row = el("div"); row.className = "spm-row";
    const next = el("div", "", "flex:1"); next.className = "spm-next";
    next.append(el("b", "Next: "), el("span", current.text));
    row.appendChild(next);
    if (current.action) row.appendChild(smallButton(current.action.label, current.action.onClick));
    const x = smallButton("✕", () => clearBanner()); x.title = "Close"; row.appendChild(x);
    b.appendChild(row);
    if (l.length) {
      const open = sessionStorage.getItem(KEY_LOG_OPEN) === "1";
      const t = el("div", `${open ? "▾ Hide history" : "▸ Show history"} (${l.length})`); t.className = "spm-link";
      t.onclick = () => { sessionStorage.setItem(KEY_LOG_OPEN, open ? "0" : "1"); renderBanner(); };
      b.appendChild(t);
      if (open) {
        const list = el("div"); list.className = "spm-history";
        for (const e of l.slice().reverse()) list.appendChild(el("div", `${hhmm(e.t)}  ·  ${e.msg}`));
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
    document.getElementById("sn-spm-card")?.remove();
    noteBox = null;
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
        "position:fixed;bottom:18px;right:22px;z-index:2147483647;padding:8px 16px;" +
        `border-radius:18px;border:0;color:#fff;font:600 13px ${FONT};` +
        "cursor:pointer;box-shadow:0 4px 14px rgba(3,45,66,.3)";
      btn.addEventListener("click", (e) => {
        if (!e.isTrusted) return log("ignored a scripted click on the toggle button");
        toggle("button");
      });
      document.body.appendChild(btn);
    }
    btn.textContent = isOn() ? "● Sprint Plan Mode: ON" : "○ Sprint Plan Mode: OFF";
    btn.style.backgroundColor = isOn() ? C.copy : C.navy;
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

  const recordId = () => {
    try { return (gf().getUniqueValue && gf().getUniqueValue()) || ""; } catch { return ""; }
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
    const id = recordId();
    if (offForm.length && id && id !== "-1") {
      if (!apiValues[id]) {
        apiValues[id] = "loading";
        api(`/api/now/table/${CFG.table}/${id}?sysparm_fields=${offForm.join(",")}&sysparm_exclude_reference_link=true`)
          .then((r) => { apiValues[id] = r || {}; })
          .catch((e) => { apiValues[id] = { _error: e.message }; });
      } else if (typeof apiValues[id] === "object" && !apiValues[id]._error) {
        for (const f of offForm) {
          if (!String(apiValues[id][f] || "").trim()) {
            missing.push(`${f[0].toUpperCase()}${f.slice(1)} (not on this form view)`);
          }
        }
      }
    }
    const note = document.getElementById("sn-spm-missing-note");
    if (!missing.length) { note?.remove(); return; }
    const text = `Missing: ${missing.join(", ")}. Fill in before saving (not required by the script).`;
    if (note && note.dataset.text === text) return;
    const n = dockBox("sn-spm-missing-note", true);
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

  // ---- Side-by-side view + label bars -------------------------------------
  // COPY (complete: work that was done) is always on the LEFT, ORIGINAL (work planned) on the
  // RIGHT. Whichever story this form is stays editable; the other one loads in a reference panel.
  const ROLE = {
    COPY: { color: C.copy, tag: "COPY", title: "Complete — work that was done", side: "left" },
    ORIGINAL: { color: C.original, tag: "ORIGINAL", title: "Work planned", side: "right" }
  };
  const KEY_SPLIT = "sn_spm_split";   // "0" = user hid the side-by-side view (this tab)
  const splitWanted = () => CFG.sideBySide && sessionStorage.getItem(KEY_SPLIT) !== "0";
  const isRefFrame = () => {
    try { return !!window.frameElement && window.frameElement.id === "sn-spm-ref-frame"; } catch { return false; }
  };
  const quoted = (t) => (t ? ` "${t}"` : "");

  const cardHead = (role, num, sd, extra) => {
    const h = el("div"); h.className = "spm-head";
    const tag = el("span", ROLE[role].tag); tag.className = "spm-tag";
    const title = el("span", ROLE[role].title); title.className = "spm-title";
    const sub = el("span", `${num}${quoted(sd)}`); sub.className = "spm-sub"; sub.title = sub.textContent;
    h.append(tag, title, sub);
    if (extra) h.appendChild(extra);
    return h;
  };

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

  let splitSaved = null;   // { prop, val } body margin we changed
  const removeSplit = () => {
    document.getElementById("sn-spm-ref-panel")?.remove();
    if (splitSaved && document.body) {
      splitSaved.val ? document.body.style.setProperty(splitSaved.prop, splitSaved.val)
        : document.body.style.removeProperty(splitSaved.prop);
      splitSaved = null;
    }
    restoreOverlay();
    const d = document.getElementById("sn-spm-dock");
    if (d) placeDock(d);
  };
  const addSplit = (role, other) => {
    if (document.getElementById("sn-spm-ref-panel")) return;
    mainSide = ROLE[role].side;
    const panelSide = ROLE[other.role].side;
    const prop = mainSide === "left" ? "margin-right" : "margin-left";
    splitSaved = { prop, val: document.body.style.getPropertyValue(prop) };
    widenOverlay();
    document.body.style.setProperty(prop, "50vw", "important");

    const panel = el("div", "",
      `position:fixed;top:0;bottom:0;${panelSide}:0;width:50vw;z-index:2147483646;display:flex;` +
      `flex-direction:column;background:#f4f6f8;padding:8px;gap:8px;` +
      `border-${panelSide === "left" ? "right" : "left"}:1px solid ${C.border}`);
    panel.id = "sn-spm-ref-panel";
    panel.className = "spm-ui";
    const head = el("div"); head.className = "spm-card"; head.style.setProperty("--spm-c", ROLE[other.role].color);
    const ro = el("span", "reference"); ro.className = "spm-hint";
    head.appendChild(cardHead(other.role, other.num, other.sd, ro));
    const f = el("iframe", "", `flex:1;border:1px solid ${C.border};border-radius:4px;width:100%;background:#fff`);
    f.id = "sn-spm-ref-frame";
    f.src = `/${CFG.table}.do?sys_id=${encodeURIComponent(other.id)}`;
    panel.append(head, f);
    document.documentElement.appendChild(panel);
    const d = document.getElementById("sn-spm-dock");
    if (d) placeDock(d);
  };

  // ---- Notes on the copy ------------------------------------------------------
  // The copy's notes go in the form's own Work notes field, which ServiceNow saves with Update.
  // Only if the form view has no Work notes field does the label bar get a notes box, which is
  // then saved as a work note through the Table API just before the Update goes through.
  let noteBox = null;
  let bypassSave = false;
  const hasPending = () => !!(noteBox && noteBox.value.trim());

  const apiPatch = async (id, body) => {
    const r = await fetch(`/api/now/table/${CFG.table}/${id}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-UserToken": W.g_ck || "" },
      body: JSON.stringify(body)
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
  };
  const saveNote = async (num) => {
    if (!hasPending()) return true;
    const note = noteBox.value.trim();
    banner("saving your notes as a work note…");
    try { await apiPatch(recordId(), { [CFG.notesField]: note }); } catch (err) {
      banner(`your notes couldn't be saved (${err.message}), so nothing was saved. Try Update again.`);
      return false;
    }
    logEvent(`${num} work note added: "${note.length > 90 ? note.slice(0, 90) + "…" : note}"`);
    noteBox.value = "";
    return true;
  };
  const interceptUpdate = (num) => {
    const upd = updateButton();
    if (!upd || upd.dataset.snSpmIntercept) return;
    upd.dataset.snSpmIntercept = "1";
    upd.addEventListener("click", (e) => {
      if (bypassSave || !isOn() || !hasPending()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      saveNote(num).then((ok) => { if (!ok) return; bypassSave = true; upd.click(); bypassSave = false; });
    }, { capture: true });
  };
  const NOTES_LABEL = "Notes on progress or actions taken";
  const notesControl = () => { try { return gf().getControl(CFG.notesField); } catch { return null; } };

  // Label bar for this form; role = what THIS form is; other = the reference panel's story
  const showStory = (role, num, sd, other) => {
    ensureStyles();
    document.getElementById("sn-spm-card")?.remove();
    const card = el("div", "", "margin:8px");
    card.id = "sn-spm-card";
    card.className = "spm-ui spm-card";
    card.style.setProperty("--spm-c", ROLE[role].color);

    let toggleBtn = null;
    if (other && other.id) {
      const name = ROLE[other.role].tag.toLowerCase();
      const label = () => (splitWanted() ? `Hide ${name}` : `Show ${name} side-by-side`);
      toggleBtn = smallButton(label(), () => {
        sessionStorage.setItem(KEY_SPLIT, splitWanted() ? "0" : "1");
        splitWanted() ? addSplit(role, other) : removeSplit();
        toggleBtn.textContent = label();
      });
    }
    card.appendChild(cardHead(role, num, sd, toggleBtn));

    if (role === "COPY") {
      const wn = notesControl();
      if (wn) {
        // Use the form's own Work notes field
        wn.placeholder = `${NOTES_LABEL} (Work notes, internal only)`;
        highlight(wn, "yellow");
      } else {
        // No Work notes on this form view: offer a box that is saved as a work note on Update
        const body = el("div"); body.className = "spm-body";
        const lab = el("label"); lab.className = "spm-label"; lab.htmlFor = "sn-spm-notes";
        lab.append(el("div", "Notes on progress"), el("div", "or actions taken"));
        const col = el("div");
        noteBox = el("textarea"); noteBox.className = "spm-input"; noteBox.id = "sn-spm-notes";
        noteBox.placeholder = "What was done this sprint, what's left, blockers…";
        const hint = el("div", "Saved as a Work note (internal only) when you click Update.", "margin-top:3px");
        hint.className = "spm-hint";
        col.append(noteBox, hint);
        body.append(lab, col);
        card.appendChild(body);
        interceptUpdate(num);
      }
    }
    document.body.prepend(card);

    if (other && other.id && splitWanted()) addSplit(role, other);
    else removeSplit();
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
      showStory("ORIGINAL", num, gf().getValue("short_description") || "", null);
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
          setWf({ step: "COPY_OPEN", orig: num, origId: recordId(), origSd: sd });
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
      showStory("COPY", num, gf().getValue("short_description") || "",
        { role: "ORIGINAL", num: wf.orig, sd: wf.origSd, id: wf.origId });
      const pts = gf().getControl(CFG.pointsField);
      if (pts) { highlight(pts, "yellow"); pts.focus(); pts.select?.(); }
      const upd = updateButton();
      if (upd) {
        highlight(upd, "yellow");
        upd.addEventListener("click", () => {
          if (!isOn() || hasPending()) return;   // card still saving: the Update is re-sent after
          const points = gf().getValue(CFG.pointsField);
          const note = (notesControl() && gf().getValue(CFG.notesField) || "").trim();
          if (note) logEvent(`${num} work note added: "${note.length > 90 ? note.slice(0, 90) + "…" : note}"`);
          setWf({ step: "ROLLOVER", orig: wf.orig, origId: wf.origId, origSd: wf.origSd,
            copy: num, copyId: recordId(), copySd: gf().getValue("short_description") || "", points });
          logEvent(`${num} saved and closed with ${points || "no"} points (Update pressed)`, `saved:${num}`);
        }, { capture: true, once: true });
      }
      banner((st ? "" : "set State to Closed/Complete yourself (no such option was found). Then ") +
        `set Points (yellow) to the actual points, add ${NOTES_LABEL.toLowerCase()} ` +
        `${notesControl() ? "in Work notes (yellow)" : "in the notes box at the top"}, ` +
        `then click Update (yellow) to save and close the copy. ${wf.orig} will reopen for the sprint change.`);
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
      showStory("ORIGINAL", num, gf().getValue("short_description") || "",
        { role: "COPY", num: wf.copy, sd: wf.copySd, id: wf.copyId });
      const upd = updateButton();
      if (upd) {
        highlight(upd, "yellow");
        upd.addEventListener("click", () => {
          if (!isOn() || hasPending()) return;   // card still saving: the Update is re-sent after
          const sprintName = gf().getDisplayBox(CFG.sprintField)?.value || "";
          logEvent(`${num} saved with sprint ${sprintName} (Update pressed). Rollover done.`, `done:${num}`);
          resetWf();
        }, { capture: true, once: true });
      }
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
