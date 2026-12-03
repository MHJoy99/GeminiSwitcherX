/* Antigravity Accounts — web UI matching the Claude Accounts tactile glass aesthetic. */
(() => {
  const TOKEN = (location.hash || "").replace(/^#/, "");
  const $ = (s, r = document) => r.querySelector(s);
  const main = $("#main");
  const sub = $("#sub");
  const btnRefresh = $("#btn-refresh");
  const btnTheme = $("#btn-theme");
  const btnSecondary = $("#btn-secondary");
  const toastsEl = $("#toasts");
  const layerEl = $("#layer");

  let state = null;
  let openMenu = null;
  let es = null;
  let busy = false;

  const ICONS = {
    sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l1.41-1.41M19.07 4.93l-1.41 1.41"/></svg>`,
    moon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
    dots: `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>`,
    check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    x: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    warn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
    save: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
    bolt: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    arrow: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`,
    user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  };

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = t === "dark" ? "#15110e" : "#f6f1ea";
    btnTheme.innerHTML = t === "dark" ? ICONS.sun : ICONS.moon;
    try { localStorage.setItem("agy-theme", t); } catch {}
  }
  applyTheme((() => {
    try { return localStorage.getItem("agy-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); }
    catch { return "light"; }
  })());

  async function api(path, body = null) {
    const opts = { headers: { "X-Token": TOKEN } };
    if (body !== null) {
      opts.method = "POST";
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const r = await fetch(path, opts);
    const data = await r.json().catch(() => ({}));
    if (!r.ok || data.error) throw new Error(data.error || `HTTP ${r.status}`);
    return data;
  }

  function toast(msg, kind = "ok", ttl = 4200) {
    const el = document.createElement("div");
    el.className = `toast ${kind}`;
    const icon = kind === "run" ? "" : (kind === "bad" ? ICONS.x : kind === "warn" ? ICONS.warn : ICONS.check);
    el.innerHTML = `<i>${icon}</i><span>${esc(msg)}</span><button aria-label="Close">${ICONS.x}</button>`;
    const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 300); };
    el.querySelector("button").onclick = close;
    toastsEl.appendChild(el);
    if (ttl > 0) setTimeout(close, ttl);
    return { el, close };
  }

  function planClass(plan) {
    const p = String(plan || "").toLowerCase();
    if (p.includes("ultra") || p.includes("max")) return "max";
    if (p.includes("pro")) return "pro";
    if (p.includes("team") || p.includes("enterprise") || p.includes("workspace")) return "team";
    return "free";
  }

  function ringSvg(pct, level, mini = false) {
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    const dashOffset = 100 - p;
    const angle = (p / 100) * 360;
    const zeroCls = p <= 0 ? " zero" : "";
    const tip = mini ? "" : `<g class="tip" style="transform:rotate(${angle}deg)"><circle cx="110" cy="60" r="3.4"/></g>`;
    return `
      <div class="ring lv-${esc(level || "good")}${zeroCls}">
        <svg viewBox="0 0 120 120">
          <circle class="trk" cx="60" cy="60" r="50" pathLength="100"/>
          <circle class="arc" cx="60" cy="60" r="50" pathLength="100" style="stroke-dashoffset:${dashOffset}"/>
          ${tip}
        </svg>
        <div class="num">
          <b>${p}${mini ? "" : "<small>%</small>"}</b>
          ${mini ? "" : "<em>USED</em>"}
        </div>
      </div>`;
  }

  function renderHero(active) {
    if (!active) {
      return `
        <section class="card hero-empty enter" style="--i:0">
          <div class="tile-i">${ICONS.user}</div>
          <b>No active Antigravity session</b>
          <p>Sign in to a Google account to start tracking 5-hour and weekly quotas and swap accounts in one click.</p>
          <button class="btn primary" data-act="add-account"><span class="i-plus"></span>Add account</button>
        </section>`;
    }
    const pc = planClass(active.plan);
    const letter = (active.name || active.email || "A").charAt(0).toUpperCase();
    const w5 = active.session || { pct: 0, level: "muted", caption: "No usage data" };
    const ww = active.week || { pct: 0, level: "muted", caption: "No usage data" };
    const poolsHtml = (active.pools && active.pools.length)
      ? `<div class="pool-chips z">
           <span class="lt">Pools</span>
           ${active.pools.map(p => `<span class="chip ${esc(p.level)}"><i></i>${esc(p.label)}: ${p.used_pct}%</span>`).join("")}
         </div>`
      : "";

    return `
      <section class="card hero enter" id="hero-card" style="--i:0">
        <div class="halo" aria-hidden="true"></div>
        <div class="glare" aria-hidden="true"></div>
        <div class="who z">
          <div class="av ${pc}">${esc(letter)}</div>
          <div class="who-t">
            <b><span>${esc(active.name)}</span></b>
            <small>${esc(active.email)}${active.plan ? " · " + esc(active.plan) : ""}${active.stored ? "" : " · Unsaved"}</small>
          </div>
          <span class="inuse"><i></i>IN USE</span>
          <button class="dots" data-act="menu-active" title="Account options" aria-label="Account options">${ICONS.dots}</button>
        </div>
        <div class="rings z2">
          <div class="rcol">
            <span class="rlabel">5-HOUR SESSION</span>
            ${ringSvg(w5.pct, w5.level)}
            <span class="cap ${esc(w5.capLevel || "")}">${esc(w5.caption || "")}</span>
          </div>
          <div class="rcol">
            <span class="rlabel">THIS WEEK</span>
            ${ringSvg(ww.pct, ww.level)}
            <span class="cap ${esc(ww.capLevel || "")}">${esc(ww.caption || "")}</span>
          </div>
        </div>
        ${poolsHtml}
      </section>`;
  }

  function renderUnsavedBanner(active) {
    if (!active || active.stored) return "";
    return `
      <div class="panel banner warn unsaved enter" style="--i:1">
        ${ICONS.save}
        <div>
          <b>Current account isn't saved yet</b>
          <small>Save ${esc(active.email)} so you can switch back to it in one click.</small>
        </div>
        <button class="pill-btn" data-act="save-current">Save now</button>
      </div>`;
  }

  function renderAutoSwitch(auto, active, savedCount) {
    const on = !!auto.enabled;
    const nextHtml = auto.next_name
      ? `<span class="next">${ICONS.arrow}<span>Next: ${esc(auto.next_name)}</span></span>`
      : "";
    const watchText = !on
      ? `<span class="watch no"><i></i>Off</span>`
      : (savedCount < 2
          ? `<span class="watch no"><i></i>Add 2+ accounts</span>`
          : `<span class="watch"><i></i>Watching</span>`);
    const lastLine = auto.last_switch
      ? `<div class="why">Last switch ${esc(auto.last_switch)}</div>`
      : `<div class="why">${on ? "The account in use still has room." : "Turn on to auto-rotate before a limit stops your CLI."}</div>`;
    const targetBadge = auto.target === "all" ? "CLI + Desktop" : "CLI only";

    return `
      <section class="panel auto ${on ? "" : "off"} enter" style="--i:1">
        <div class="auto-h">
          <div class="tile-i bolt">${ICONS.bolt}</div>
          <div class="auto-t">
            <b>Auto-switch</b>
            <small>Moves to the next account before a limit stops your chats.</small>
          </div>
          <button class="switch ${on ? "on" : ""}" data-act="toggle-auto" role="switch" aria-checked="${on}" aria-label="Toggle auto-switch"></button>
        </div>
        <div class="auto-b">
          <div class="arow">
            ${watchText}
            ${nextHtml}
            <span class="sp"></span>
            <span class="limit-t">${auto.session_pct}% · ${auto.week_pct}%</span>
            <button class="link" data-act="adjust-auto">Adjust</button>
          </div>
          <div class="arow">
            ${lastLine}
            <span class="sp"></span>
            <span class="why">${esc(targetBadge)}</span>
          </div>
        </div>
      </section>`;
  }

  function renderSaved(accounts) {
    const others = (accounts || []).filter(a => !a.active);
    const header = `<div class="sect">Saved accounts <em>${others.length}</em></div>`;
    if (!others.length) {
      return `${header}
        <div class="panel empty enter" style="--i:2">
          <div>${ICONS.user}</div>
          <div>Add a second Google account below to swap instantly without logging out.</div>
        </div>`;
    }
    const rows = others.map((a, idx) => {
      const pc = planClass(a.plan);
      const letter = (a.name || a.email || "A").charAt(0).toUpperCase();
      const s5 = a.session || { pct: 0, level: "muted" };
      const sw = a.week || { pct: 0, level: "muted" };
      return `
        <div class="panel row spot enter" style="--i:${idx + 2}" data-id="${esc(a.query)}">
          <div class="av sm ${pc}">${esc(letter)}</div>
          <div class="row-t">
            <b>
              <span>${esc(a.name)}</span>
              ${a.plan ? `<span class="chip plan">${esc(a.plan)}</span>` : ""}
            </b>
            <div class="status st-${esc(a.status_level || "muted")}">
              <i></i>
              <span>${esc(a.status_text || a.email)}</span>
            </div>
          </div>
          <div class="minis">
            <div class="mini">${ringSvg(s5.pct, s5.level, true)}<span>5H</span></div>
            <div class="mini">${ringSvg(sw.pct, sw.level, true)}<span>WK</span></div>
          </div>
          <div class="row-a">
            <button class="pill-btn" data-act="switch" data-query="${esc(a.query)}">Switch</button>
            <button class="dots" data-act="menu-row" data-query="${esc(a.query)}" data-name="${esc(a.name)}" data-email="${esc(a.email)}" aria-label="More">${ICONS.dots}</button>
          </div>
        </div>`;
    }).join("");
    return header + rows;
  }

  function render() {
    if (!state) return;
    const count = state.total_saved || 0;
    const autoTxt = state.autoswitch?.enabled ? "auto-switch on" : "auto-switch off";
    sub.textContent = `${count} saved account${count === 1 ? "" : "s"} · ${autoTxt}`;

    if (state.active && !state.active.stored) {
      btnSecondary.textContent = "Save current";
      btnSecondary.dataset.mode = "save";
    } else {
      btnSecondary.textContent = "Smart switch";
      btnSecondary.dataset.mode = "rotate";
    }

    main.innerHTML = [
      renderHero(state.active),
      renderUnsavedBanner(state.active),
      renderAutoSwitch(state.autoswitch || {}, state.active, count),
      renderSaved(state.accounts),
    ].join("");

    wireTilt();
  }

  function wireTilt() {
    const hero = $("#hero-card");
    if (hero) {
      hero.onpointermove = e => {
        const r = hero.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        hero.classList.add("tilting");
        hero.style.setProperty("--rx", `${(0.5 - y) * 5}deg`);
        hero.style.setProperty("--ry", `${(x - 0.5) * 6}deg`);
        hero.style.setProperty("--px", (x - 0.5).toFixed(3));
        hero.style.setProperty("--py", (y - 0.5).toFixed(3));
        hero.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
        hero.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
      };
      hero.onpointerleave = () => {
        hero.classList.remove("tilting");
        hero.style.setProperty("--rx", "0deg");
        hero.style.setProperty("--ry", "0deg");
        hero.style.setProperty("--px", "0");
        hero.style.setProperty("--py", "0");
      };
    }
    document.querySelectorAll(".spot").forEach(el => {
      el.onpointermove = e => {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
      };
    });
  }

  function closeMenu() {
    if (openMenu) { openMenu.remove(); openMenu = null; }
  }

  function showMenu(anchor, items) {
    closeMenu();
    const m = document.createElement("div");
    m.className = "menu";
    m.innerHTML = items.map(it => it === "-"
      ? "<hr>"
      : `<button class="${it.danger ? "danger" : ""}">${it.icon || ""}<span>${esc(it.label)}</span></button>`
    ).join("");
    let idx = 0;
    m.querySelectorAll("button").forEach(b => {
      while (items[idx] === "-") idx++;
      const item = items[idx++];
      b.onclick = () => { closeMenu(); item.onClick(); };
    });
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    const mw = m.offsetWidth || 180;
    const mh = m.offsetHeight || 120;
    const left = Math.min(window.innerWidth - mw - 10, Math.max(10, r.right - mw));
    const top = (r.bottom + mh + 10 > window.innerHeight) ? Math.max(10, r.top - mh - 6) : r.bottom + 6;
    m.style.left = `${left}px`;
    m.style.top = `${top}px`;
    openMenu = m;
  }

  function showModal(html, onBind) {
    layerEl.innerHTML = `<div class="scrim"><div class="sheet">${html}</div></div>`;
    const scrim = layerEl.firstElementChild;
    const close = () => {
      scrim.classList.add("out");
      setTimeout(() => { layerEl.innerHTML = ""; }, 220);
    };
    scrim.onclick = e => { if (e.target === scrim) close(); };
    onBind(scrim.querySelector(".sheet"), close);
  }

  function openAddModal() {
    let activeJobId = "";
    showModal(`
      <h2>Add Antigravity account</h2>
      <p class="lead">Opens Google sign-in in your browser, then paste the authorization code shown on the callback page.</p>
      <div id="step-1">
        <label class="field">
          <span>Alias <em>(optional, no spaces, e.g. Personal, Work)</em></span>
          <input id="f-alias" type="text" placeholder="e.g. Work" autocomplete="off">
        </label>
        <div class="ferr" id="f-err" hidden></div>
        <div class="acts">
          <button class="btn ghost sm" id="f-cancel">Cancel</button>
          <button class="btn primary sm" id="f-go">Open Google sign-in</button>
        </div>
      </div>
      <div id="step-2" hidden>
        <ol class="steps">
          <li>Approve access in the browser window that just opened.</li>
          <li>Copy the authorization code shown on <b>antigravity.google/oauth-callback</b> and paste it below.</li>
        </ol>
        <label class="field">
          <span>Authorization code</span>
          <input id="f-code" type="text" placeholder="Paste code here…" autocomplete="off">
        </label>
        <div class="ferr" id="f-err2" hidden></div>
        <div class="waiting" id="f-wait" hidden><span class="spinner"></span><span>Exchanging token &amp; saving account…</span></div>
        <div class="acts">
          <button class="btn ghost sm" id="f-cancel2">Cancel</button>
          <button class="btn primary sm" id="f-finish">Complete sign-in</button>
        </div>
      </div>
    `, (sheet, close) => {
      const s1 = sheet.querySelector("#step-1");
      const s2 = sheet.querySelector("#step-2");
      const inp = sheet.querySelector("#f-alias");
      const err = sheet.querySelector("#f-err");
      const go = sheet.querySelector("#f-go");
      const codeInp = sheet.querySelector("#f-code");
      const err2 = sheet.querySelector("#f-err2");
      const wait = sheet.querySelector("#f-wait");
      const fin = sheet.querySelector("#f-finish");

      const cancelAll = () => {
        if (activeJobId) {
          api("/api/login/cancel", { job_id: activeJobId }).catch(() => {});
          activeJobId = "";
        }
        close();
      };
      sheet.querySelector("#f-cancel").onclick = cancelAll;
      sheet.querySelector("#f-cancel2").onclick = cancelAll;
      inp.focus();

      go.onclick = async () => {
        err.hidden = true;
        go.disabled = true;
        try {
          const res = await api("/api/login/start", { alias: inp.value.trim() });
          activeJobId = res.job_id;
          s1.hidden = true;
          s2.hidden = false;
          codeInp.focus();
        } catch (e) {
          go.disabled = false;
          err.textContent = e.message;
          err.hidden = false;
        }
      };

      fin.onclick = async () => {
        const code = codeInp.value.trim();
        if (!code) { err2.textContent = "Please paste the authorization code."; err2.hidden = false; return; }
        err2.hidden = true;
        fin.disabled = true;
        wait.hidden = false;
        try {
          const res = await api("/api/login/finish", { job_id: activeJobId, code });
          activeJobId = "";
          toast(res.message || "Account added!", "ok");
          close();
          await loadState();
        } catch (e) {
          wait.hidden = true;
          fin.disabled = false;
          err2.textContent = e.message;
          err2.hidden = false;
        }
      };
    });
  }

  function openSaveCurrentModal() {
    const email = state?.active?.email || "";
    const suggested = email.split("@")[0] || "Personal";
    showModal(`
      <h2>Save current account</h2>
      <p class="lead">Saves <b>${esc(email)}</b> from your current Antigravity CLI login so you can swap back anytime.</p>
      <label class="field">
        <span>Alias</span>
        <input id="f-alias" type="text" value="${esc(suggested)}" autocomplete="off">
      </label>
      <div class="ferr" id="f-err" hidden></div>
      <div class="acts">
        <button class="btn ghost sm" id="f-cancel">Cancel</button>
        <button class="btn primary sm" id="f-go">Save account</button>
      </div>
    `, (sheet, close) => {
      const inp = sheet.querySelector("#f-alias");
      const err = sheet.querySelector("#f-err");
      const go = sheet.querySelector("#f-go");
      sheet.querySelector("#f-cancel").onclick = close;
      inp.focus();
      inp.select();
      go.onclick = async () => {
        err.hidden = true;
        go.disabled = true;
        try {
          await api("/api/save-current", { alias: inp.value.trim() });
          toast("Current account saved", "ok");
          close();
          await loadState();
        } catch (e) {
          go.disabled = false;
          err.textContent = e.message;
          err.hidden = false;
        }
      };
    });
  }

  function openRenameModal(query, currentName) {
    showModal(`
      <h2>Rename account</h2>
      <label class="field">
        <span>New alias</span>
        <input id="f-alias" type="text" value="${esc(currentName)}" autocomplete="off">
      </label>
      <div class="ferr" id="f-err" hidden></div>
      <div class="acts">
        <button class="btn ghost sm" id="f-cancel">Cancel</button>
        <button class="btn primary sm" id="f-go">Save</button>
      </div>
    `, (sheet, close) => {
      const inp = sheet.querySelector("#f-alias");
      const err = sheet.querySelector("#f-err");
      const go = sheet.querySelector("#f-go");
      sheet.querySelector("#f-cancel").onclick = close;
      inp.focus();
      inp.select();
      go.onclick = async () => {
        const val = inp.value.trim();
        if (!val) { err.textContent = "Alias cannot be empty."; err.hidden = false; return; }
        go.disabled = true;
        try {
          await api("/api/rename", { query, alias: val });
          toast(`Renamed to ${val}`, "ok");
          close();
          await loadState();
        } catch (e) {
          go.disabled = false;
          err.textContent = e.message;
          err.hidden = false;
        }
      };
    });
  }

  function openAutoModal() {
    const a = state?.autoswitch || { session_pct: 92, week_pct: 99, target: "cli" };
    let target = a.target || "cli";
    showModal(`
      <h2>Auto-switch thresholds</h2>
      <p class="lead">Automatically switch to the account with the most quota before you hit a hard limit.</p>
      <div class="slider">
        <label><span>5-hour session limit</span><output id="o-5h">${a.session_pct}%</output></label>
        <small>Switch when 5-hour usage reaches this level</small>
        <input id="s-5h" type="range" min="50" max="99" value="${a.session_pct}" style="--fill:${((a.session_pct - 50) / 49) * 100}%">
      </div>
      <div class="slider">
        <label><span>Weekly limit</span><output id="o-wk">${a.week_pct}%</output></label>
        <small>Switch when weekly usage reaches this level</small>
        <input id="s-wk" type="range" min="50" max="99" value="${a.week_pct}" style="--fill:${((a.week_pct - 50) / 49) * 100}%">
      </div>
      <div class="field">
        <span>Switch target</span>
        <div class="target-seg" id="t-seg">
          <button type="button" data-t="cli" class="${target === "cli" ? "on" : ""}">CLI only (agy)</button>
          <button type="button" data-t="all" class="${target === "all" ? "on" : ""}">CLI + Desktop</button>
        </div>
      </div>
      <div class="acts">
        <button class="btn ghost sm" id="f-cancel">Cancel</button>
        <button class="btn primary sm" id="f-save">Save</button>
      </div>
    `, (sheet, close) => {
      const s5 = sheet.querySelector("#s-5h");
      const sw = sheet.querySelector("#s-wk");
      const o5 = sheet.querySelector("#o-5h");
      const ow = sheet.querySelector("#o-wk");
      const syncSlider = (el, out) => {
        out.textContent = `${el.value}%`;
        el.style.setProperty("--fill", `${((el.value - 50) / 49) * 100}%`);
      };
      s5.oninput = () => syncSlider(s5, o5);
      sw.oninput = () => syncSlider(sw, ow);
      sheet.querySelectorAll("#t-seg button").forEach(b => {
        b.onclick = () => {
          target = b.dataset.t;
          sheet.querySelectorAll("#t-seg button").forEach(x => x.classList.toggle("on", x === b));
        };
      });
      sheet.querySelector("#f-cancel").onclick = close;
      sheet.querySelector("#f-save").onclick = async () => {
        try {
          await api("/api/autoswitch", {
            enabled: a.enabled,
            session_pct: Number(s5.value),
            week_pct: Number(sw.value),
            target,
          });
          toast("Auto-switch settings saved", "ok");
          close();
          await loadState();
        } catch (e) {
          toast(e.message, "bad");
        }
      };
    });
  }

  async function doSwitch(query) {
    if (busy) return;
    busy = true;
    const t = toast(`Switching to ${query}…`, "run", 0);
    try {
      const res = await api("/api/switch", { query });
      t.close();
      toast(res.message || `Switched to ${query}`, "ok");
      await loadState();
    } catch (e) {
      t.close();
      toast(e.message, "bad");
    } finally {
      busy = false;
    }
  }

  async function doRotate() {
    if (busy) return;
    busy = true;
    const t = toast("Finding best account…", "run", 0);
    try {
      const res = await api("/api/rotate", {});
      t.close();
      toast(res.message || "Switched to best account", "ok");
      await loadState();
    } catch (e) {
      t.close();
      toast(e.message, "bad");
    } finally {
      busy = false;
    }
  }

  async function doRefresh() {
    btnRefresh.classList.add("spin");
    try {
      const res = await api("/api/refresh", {});
      state = res;
      render();
      toast("Usage refreshed", "ok", 2200);
    } catch (e) {
      toast(e.message, "bad");
    } finally {
      btnRefresh.classList.remove("spin");
    }
  }

  async function loadState() {
    try {
      state = await api("/api/state");
      render();
    } catch (e) {
      main.innerHTML = `<div class="offline"><div><b>Unable to reach local server</b><span>${esc(e.message)}</span></div></div>`;
    }
  }

  function connectSSE() {
    if (es) es.close();
    es = new EventSource(`/api/events?t=${encodeURIComponent(TOKEN)}`);
    es.onmessage = ev => {
      try {
        state = JSON.parse(ev.data);
        render();
      } catch {}
    };
    es.onerror = () => {
      setTimeout(() => { if (es && es.readyState === EventSource.CLOSED) connectSSE(); }, 3000);
    };
  }

  document.addEventListener("click", async e => {
    if (openMenu && !openMenu.contains(e.target) && !e.target.closest(".dots")) closeMenu();
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === "refresh") return doRefresh();
    if (act === "theme") {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next);
      return;
    }
    if (act === "add-account") return openAddModal();
    if (act === "save-current") return openSaveCurrentModal();
    if (act === "secondary-action") {
      if (btnSecondary.dataset.mode === "save") return openSaveCurrentModal();
      return doRotate();
    }
    if (act === "switch") return doSwitch(btn.dataset.query);
    if (act === "adjust-auto") return openAutoModal();
    if (act === "toggle-auto") {
      const cur = state?.autoswitch || { enabled: false, session_pct: 92, week_pct: 99, target: "cli" };
      try {
        await api("/api/autoswitch", { ...cur, enabled: !cur.enabled });
        await loadState();
      } catch (err) {
        toast(err.message, "bad");
      }
      return;
    }
    if (act === "menu-active") {
      const a = state?.active;
      if (!a) return;
      const items = [];
      if (!a.stored) {
        items.push({ label: "Save current account", icon: ICONS.save, onClick: openSaveCurrentModal });
      } else {
        items.push({ label: "Rename alias", icon: ICONS.edit, onClick: () => openRenameModal(a.query, a.name) });
      }
      items.push({ label: "Refresh quota now", icon: ICONS.bolt, onClick: doRefresh });
      showMenu(btn, items);
      return;
    }
    if (act === "menu-row") {
      const { query, name, email } = btn.dataset;
      showMenu(btn, [
        { label: "Switch to this account", icon: ICONS.bolt, onClick: () => doSwitch(query) },
        { label: "Rename alias", icon: ICONS.edit, onClick: () => openRenameModal(query, name) },
        "-",
        {
          label: "Remove account",
          icon: ICONS.trash,
          danger: true,
          onClick: async () => {
            if (!confirm(`Remove saved account "${name}" (${email})?`)) return;
            try {
              await api("/api/remove", { query });
              toast(`Removed ${name}`, "ok");
              await loadState();
            } catch (err) {
              toast(err.message, "bad");
            }
          },
        },
      ]);
    }
  });

  loadState();
  connectSSE();
})();
