/* ============================================================
   RapidResQ — App Logic
   Screen router · request lifecycle · SOS hold · provider flow
   ============================================================ */
(() => {
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ================= STATE ================= */
  const state = {
    screen: "splash",
    stack: [],
    role: "citizen",
    service: SERVICES[0],
    pregStep: 1,
    timers: [],
  };
  const later = (fn, ms) => state.timers.push(setTimeout(fn, ms));
  const every = (fn, ms) => state.timers.push(setInterval(fn, ms));
  const clearTimers = () => { state.timers.forEach(t => { clearTimeout(t); clearInterval(t); }); state.timers = []; };

  /* ================= ROUTER ================= */
  const NAV_SCREENS = { home: "citizen", activity: "any", profile: "any", pdash: "provider" };

  function go(name, { back = false, push = true } = {}) {
    if (name === state.screen) return;
    clearTimers();
    const prev = $(".screen.active");
    if (prev) prev.classList.remove("active", "from-back");
    const next = $("#scr-" + name);
    if (!next) return;
    next.classList.add("active");
    if (back) next.classList.add("from-back");
    if (push && !back) state.stack.push(state.screen);
    state.screen = name;
    updateNav(name);
    onEnter(name);
  }
  const goBack = () => { const p = state.stack.pop() || "home"; go(p, { back: true, push: false }); };

  function updateNav(name) {
    const inNav = name in NAV_SCREENS;
    const citizenNav = state.role === "citizen";
    $("#navCitizen").classList.toggle("show", inNav && citizenNav);
    $("#navProvider").classList.toggle("show", inNav && !citizenNav);
    $$(".bottomnav .nav-it").forEach(b => b.classList.toggle("on", b.dataset.nav === name));
  }

  function toast(msg, ms = 2200) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), ms);
  }

  /* ================= SCREEN ENTER HOOKS ================= */
  function onEnter(name) {
    if (name === "splash")   later(() => go("onboard"), 2400);
    if (name === "request")  { MockMap.renderRequest($("#reqMap")); paintRequest(); }
    if (name === "dispatch") runDispatch();
    if (name === "track")    runTracking();
    if (name === "pdash")    { MockMap.renderMini($("#pdashMap")); }
    if (name === "pjob")     { state.jobCtl = MockMap.renderJob($("#pjobMap")); resetJob(); }
    if (name === "onboard")  { obIndex = 0; obPaint(); }
    if (name === "pregister"){ setPregStep(1); }
  }

  /* ================= ONBOARDING ================= */
  let obIndex = 0;
  const obPaint = () => {
    $("#obTrack").style.transform = `translateX(-${obIndex * 100}%)`;
    $$("#obDots span").forEach((d, i) => d.classList.toggle("on", i === obIndex));
    $("#obNext").innerHTML = obIndex === 2 ? `Get started <svg><use href="#i-next"/></svg>` : `Next <svg><use href="#i-next"/></svg>`;
  };
  $("#obNext").addEventListener("click", () => {
    if (obIndex < 2) { obIndex++; obPaint(); } else go("role");
  });

  /* ================= ROLE & AUTH ================= */
  $$(".role-card").forEach(c => c.addEventListener("click", () => {
    state.role = c.dataset.role;
    go("auth");
  }));
  $("#authGo").addEventListener("click", () => {
    if (state.role === "provider") { go("pregister"); toast("Welcome! Let's verify your organisation"); }
    else { state.stack = []; go("home"); toast("Signed in · location services active"); }
  });

  /* ================= CITIZEN HOME ================= */
  // service grid
  $("#svcGrid").innerHTML = SERVICES.map(s => `
    <button class="svc-card" data-svc="${s.id}">
      <i class="svc-ic" style="background:${s.bg};color:${s.fg}"><svg><use href="#${s.icon}"/></svg></i>
      <b>${s.name}</b><span>${s.tag}</span>
    </button>`).join("");
  $$("#svcGrid .svc-card").forEach(c => c.addEventListener("click", () => {
    state.service = SERVICES.find(s => s.id === c.dataset.svc);
    go("request");
  }));

  // SOS press & hold (1.5 s)
  const sosBtn = $("#sosBtn");
  const sosCircle = $(".sos-progress circle");
  let sosTimer = null;
  const sosStart = (e) => {
    e.preventDefault();
    sosBtn.classList.add("holding");
    requestAnimationFrame(() => sosCircle.style.strokeDashoffset = "0");
    sosTimer = setTimeout(() => {
      sosReset();
      state.service = { ...SERVICES[0], name: "SOS · All services", desc: "police & medical", icon: "i-siren", units: 6, eta: "~4 min" };
      go("dispatch");
    }, 1500);
  };
  const sosReset = () => {
    clearTimeout(sosTimer);
    sosBtn.classList.remove("holding");
    sosCircle.style.strokeDashoffset = "590";
  };
  sosBtn.addEventListener("pointerdown", sosStart);
  ["pointerup", "pointerleave", "pointercancel"].forEach(ev => sosBtn.addEventListener(ev, sosReset));

  /* ================= REQUEST ================= */
  const money = n => n.toLocaleString("en-IN");

  function paintRequest() {
    const s = state.service;
    $("#reqPill").innerHTML = `<svg style="color:${s.fg}"><use href="#${s.icon}"/></svg><span>${s.name}</span>`;
    // "Free" removed — the third stat now previews the estimated total.
    $("#reqMeta").innerHTML = `
      <div><b>${s.units}</b><span>units nearby</span></div><i></i>
      <div><b>${s.eta}</b><span>avg. arrival</span></div><i></i>
      <div><b id="reqEstTop">—</b><span>est. total</span></div>`;
    populateCategories();
    renderEstimate();
  }

  // Fill the responder-category dropdown from the pricing config.
  function populateCategories() {
    const sel = $("#reqCategory");
    const field = $("#reqCategoryField");
    const cats = (window.getServiceCategories ? getServiceCategories(state.service.id) : []);
    if (!cats.length) { field.classList.add("hide"); sel.innerHTML = ""; return; }
    field.classList.remove("hide");
    sel.innerHTML = cats.map(c => `<option value="${c.id}">${c.name}</option>`).join("");
  }

  // Recalculate + render the Estimated Charges breakdown for the
  // current service, selected responder category and severity.
  function renderEstimate() {
    if (!window.calculateEstimate) return;
    const sev = ($("#sevRow .sev.on")?.dataset.sev) || "critical";
    const categoryId = $("#reqCategory")?.value || null;
    const est = calculateEstimate(state.service.id, { severity: sev, categoryId });
    const c = est.currency;

    $("#estLines").innerHTML = est.lines.map(l => `
      <div class="est-line">
        <span class="el-label">${l.label}${l.hint ? `<em>${l.hint}</em>` : ""}</span>
        <span class="el-amt">${c}${money(l.amount)}</span>
      </div>`).join("");
    $("#estTotal").textContent = `${c}${money(est.total)}`;
    $("#estNote").textContent = est.note;
    const top = $("#reqEstTop");
    if (top) top.textContent = `${c}${money(est.total)}`;
  }

  $("#sevRow").addEventListener("click", e => {
    const b = e.target.closest(".sev"); if (!b) return;
    $$("#sevRow .sev").forEach(x => x.classList.remove("on"));
    b.classList.add("on");
    renderEstimate(); // severity can change the estimate (e.g. Fire)
  });
  $("#reqCategory").addEventListener("change", renderEstimate);
  $("#reqSend").addEventListener("click", () => go("dispatch"));

  /* ================= DISPATCH ================= */
  function runDispatch() {
    const s = state.service;
    $("#dispatchIcon").innerHTML = `<svg><use href="#${s.icon}"/></svg>`;
    $("#dispatchIcon").classList.remove("found");
    $("#dispatchTitle").textContent = "Contacting nearest units…";
    $("#dispatchSub").textContent = `Broadcasting your live location to ${s.units} verified ${s.desc} units in Bayview.`;
    $("#ds2").className = "dstep active";
    $("#ds2").innerHTML = `<span class="mini-spin"></span> Notifying responders`;
    $("#ds3").className = "dstep";

    later(() => {
      $("#ds2").className = "dstep done";
      $("#ds2").innerHTML = `<svg><use href="#i-check"/></svg> Responders notified`;
      $("#dispatchTitle").textContent = "Responder found!";
      const r = RESPONDERS[s.id] || RESPONDERS.medical;
      $("#dispatchSub").textContent = `${r.name} (${r.unit}) accepted and is heading your way.`;
      $("#ds3").className = "dstep active";
      $("#ds3").innerHTML = `<span class="mini-spin"></span> Responder confirmed — connecting…`;
      $("#dispatchIcon").classList.add("found");
      $("#dispatchIcon").innerHTML = `<svg><use href="#i-check"/></svg>`;
    }, 2600);
    later(() => go("track"), 4100);
  }
  $("#dispatchCancel").addEventListener("click", () => { go("home"); toast("Request cancelled"); });

  /* ================= TRACKING ================= */
  const TRIP_MS = 42000; // demo trip duration
  function runTracking() {
    const s = state.service;
    const r = RESPONDERS[s.id] || RESPONDERS.medical;
    $("#respAva").textContent = r.initials.slice(0, 2);
    $("#respName").textContent = r.name;
    $("#respUnit").textContent = r.unit;
    $("#chatName").textContent = r.name;

    const ctl = MockMap.renderTracking($("#trackMap"));
    const t0 = performance.now();
    const etaEl = $("#etaBig"), distEl = $("#trackDist");
    const steps = $$("#trackStatus .tstep"), bars = $$("#trackStatus .tbar");

    every(() => {
      const t = Math.min((performance.now() - t0) / TRIP_MS, 1);
      ctl.setProgress(t);
      // ETA countdown from 5:42
      const rem = Math.max(0, Math.round((1 - t) * 342));
      etaEl.textContent = t >= 1 ? "0:00" : `${Math.floor(rem / 60)}:${String(rem % 60).padStart(2, "0")}`;
      distEl.textContent = t >= 1 ? "Responder at your location" : `${(1.8 * (1 - t)).toFixed(1)} km away · via Marina Blvd`;
      if (t >= 1) {
        steps[2].classList.add("done");
        bars[1].classList.add("done");
        clearTimers();
        later(() => go("rate"), 1400);
      }
    }, 120);
  }
  $("#trackCancel").addEventListener("click", () => { go("home"); toast("Request cancelled — stay safe"); });

  /* ================= CHAT ================= */
  const sendChat = () => {
    const f = $("#chatField");
    const txt = f.value.trim(); if (!txt) return;
    f.value = "";
    const b = document.createElement("div");
    b.className = "bubble me"; b.textContent = txt;
    $("#chatBody").appendChild(b);
    $("#chatBody").scrollTop = 9e5;
    setTimeout(() => {
      const r = document.createElement("div");
      r.className = "bubble them"; r.textContent = "Got it — almost there. Keep the entrance clear for the stretcher please. 🙏";
      $("#chatBody").appendChild(r);
      $("#chatBody").scrollTop = 9e5;
    }, 1600);
  };
  $("#chatSend").addEventListener("click", sendChat);
  $("#chatField").addEventListener("keydown", e => e.key === "Enter" && sendChat());

  /* ================= LISTS (activity / alerts / recent) ================= */
  $("#activityList").innerHTML = ACTIVITY.map(a => `
    <div class="act-card">
      <i class="act-ic" style="background:${a.bg};color:${a.fg}"><svg><use href="#${a.icon}"/></svg></i>
      <div class="act-tx"><b>${a.title}</b><span>${a.sub}</span></div>
      <div class="act-side"><time>${a.time}</time><em class="status-tag ${a.tag}">${a.tagText}</em></div>
    </div>`).join("");

  $("#alertsList").innerHTML = ALERTS.map(a => `
    <div class="alert-row ${a.unread ? "unread" : ""}">
      <i class="alert-ic" style="background:${a.bg};color:${a.fg}"><svg><use href="#${a.icon}"/></svg></i>
      <div class="alert-tx"><b>${a.title}</b><span>${a.sub}</span><time>${a.time}</time></div>
    </div>`).join("");

  $("#pdashRecent").innerHTML = PDASH_RECENT.map(a => `
    <div class="act-card">
      <i class="act-ic" style="background:${a.bg};color:${a.fg}"><svg><use href="#${a.icon}"/></svg></i>
      <div class="act-tx"><b>${a.title}</b><span>${a.sub}</span></div>
      <div class="act-side"><time>${a.time}</time><em class="status-tag ${a.tag}">${a.tagText}</em></div>
    </div>`).join("");

  /* ================= PROVIDER REGISTRATION (12 steps) ================= */
  const PREG_TOTAL = 12;
  const PREG_STAGES = [
    "Choose your role", "Personal information", "Identity verification",
    "Professional information", "Service category", "Vehicle details",
    "Equipment details", "Upload photos", "Location & permissions",
    "Availability", "Payment details", "Terms & verification",
  ];
  const preg = { role: null, services: new Set(), equipment: new Set(),
                 photos: new Set(), perms: new Set(), days: new Set(["Mon","Tue","Wed","Thu","Fri"]),
                 terms: new Set(), otpVerified: false, vehicleSkipped: false };

  const docTile = (d) => `
    <div class="doc-drop" data-doc="${d.id}">
      <i><svg><use href="#${d.icon}"/></svg></i>
      <div class="dd-tx">
        <b>${d.name}${d.optional ? '<em class="opt">Optional</em>' : ''}</b>
        <span>${d.hint}</span>
      </div>
      <svg class="dd-arrow"><use href="#i-upload"/></svg>
    </div>`;

  function initPregOnce() {
    if (initPregOnce.done) return; initPregOnce.done = true;

    // step rail
    $("#pregRail").innerHTML = Array.from({ length: PREG_TOTAL }, () => "<i></i>").join("");

    // step 1 · roles
    $("#roleGrid").innerHTML = PROVIDER_ROLES.map(r => `
      <button class="role-tile" data-role="${r.id}">
        <span class="rt-ic" style="background:${r.bg};color:${r.fg}"><svg><use href="#${r.icon}"/></svg></span>
        <b>${r.name}</b><span>${r.tag}</span>
      </button>`).join("");
    $$("#roleGrid .role-tile").forEach(t => t.addEventListener("click", () => {
      $$("#roleGrid .role-tile").forEach(x => x.classList.remove("on"));
      t.classList.add("on");
      preg.role = PROVIDER_ROLES.find(r => r.id === t.dataset.role);
    }));

    // step 2 · gender select
    $("#genderSel").innerHTML = GENDER_OPTIONS.map(g => `<option>${g}</option>`).join("");

    // step 3 · identity docs
    $("#identityDocs").innerHTML = IDENTITY_DOCS.map(docTile).join("");
    // step 4 · professional docs
    $("#proDocs").innerHTML = PRO_DOCS.map(docTile).join("");
    // step 6 · vehicle
    $("#vehTypeSel").innerHTML = VEHICLE_TYPES.map(v => `<option>${v}</option>`).join("");
    $("#vehicleDocs").innerHTML = VEHICLE_DOCS.map(docTile).join("");

    // wire every doc tile (delegated)
    $("#pregScroll").addEventListener("click", e => {
      const d = e.target.closest(".doc-drop");
      if (!d || d.classList.contains("done")) return;
      d.classList.add("done");
      d.querySelector("i svg use").setAttribute("href", "#i-check");
      d.querySelector(".dd-arrow use").setAttribute("href", "#i-check");
      d.querySelector(".dd-tx span").textContent = "Uploaded · encrypted";
      toast("Document uploaded securely");
    });

    // step 5 · service categories
    $("#serviceCats").innerHTML = SERVICE_CATEGORIES.map(c => `
      <div class="cat-group">
        <div class="cat-group-head"><i><svg><use href="#${c.icon}"/></svg></i><b>${c.group}</b></div>
        <div class="chip-wrap">
          ${c.items.map(it => `<button class="sel-chip" data-set="services" data-val="${it}">${it}</button>`).join("")}
        </div>
      </div>`).join("");

    // step 7 · equipment
    $("#equipGroups").innerHTML = EQUIPMENT_GROUPS.map(c => `
      <div class="cat-group">
        <div class="cat-group-head"><i><svg><use href="#${c.icon}"/></svg></i><b>${c.group}</b></div>
        <div class="chip-wrap">
          ${c.items.map(it => `<button class="sel-chip" data-set="equipment" data-val="${c.group}: ${it}">${it}</button>`).join("")}
        </div>
      </div>`).join("");

    // multi-select chips (services + equipment)
    $("#pregScroll").addEventListener("click", e => {
      const chip = e.target.closest(".sel-chip"); if (!chip) return;
      const bag = preg[chip.dataset.set];
      chip.classList.toggle("on");
      chip.classList.contains("on") ? bag.add(chip.dataset.val) : bag.delete(chip.dataset.val);
    });

    // step 8 · photos
    $("#photoGrid").innerHTML = PHOTO_SLOTS.map(p => `
      <button class="photo-tile" data-photo="${p.id}">
        <svg><use href="#i-camera"/></svg>
        <span>${p.name}</span>
        ${p.optional ? '<span class="pt-opt">Optional</span>' : ''}
      </button>`).join("");
    $$("#photoGrid .photo-tile").forEach(t => t.addEventListener("click", () => {
      t.classList.add("done");
      t.querySelector("svg use").setAttribute("href", "#i-check");
      preg.photos.add(t.dataset.photo);
    }));

    // step 9 · permissions
    $("#permsList").innerHTML = PERMISSIONS.map(p => `
      <div class="perm-row" data-perm="${p.id}">
        <span class="perm-ic"><svg><use href="#${p.icon}"/></svg></span>
        <div class="perm-tx"><b>${p.name}</b><span>${p.sub}</span></div>
        <button class="perm-allow">Allow</button>
      </div>`).join("");
    $$("#permsList .perm-row").forEach(row => row.querySelector(".perm-allow").addEventListener("click", () => {
      row.classList.add("granted");
      row.querySelector(".perm-allow").textContent = "Granted";
      preg.perms.add(row.dataset.perm);
    }));

    // step 10 · days
    $("#dayRow").innerHTML = WEEK_DAYS.map(d =>
      `<button class="day-chip ${preg.days.has(d) ? "on" : ""}" data-day="${d}">${d}</button>`).join("");
    $$("#dayRow .day-chip").forEach(c => c.addEventListener("click", () => {
      c.classList.toggle("on");
      c.classList.contains("on") ? preg.days.add(c.dataset.day) : preg.days.delete(c.dataset.day);
    }));

    // step 12 · terms
    $("#termsList").innerHTML = TERMS.map((t, i) => `
      <button class="term-check" data-term="${i}">
        <span class="tc-box"><svg><use href="#i-check"/></svg></span>
        <span>${t}</span>
      </button>`).join("");
    $$("#termsList .term-check").forEach(t => t.addEventListener("click", () => {
      t.classList.toggle("on");
      t.classList.contains("on") ? preg.terms.add(t.dataset.term) : preg.terms.delete(t.dataset.term);
    }));

    // avatar upload
    $("#avatarUpload").addEventListener("click", function () {
      this.classList.add("done");
      this.querySelector("b").textContent = "Profile photo added";
      this.querySelector("span").textContent = "Looks great — tap to change";
    });

    // OTP
    $("#otpBtn").addEventListener("click", () => {
      $("#otpPanel").classList.remove("hide");
      $$("#otpInputs input")[0].focus();
      toast("OTP sent to your mobile");
    });
    const otpEls = $$("#otpInputs input");
    otpEls.forEach((inp, i) => {
      inp.addEventListener("input", () => {
        inp.classList.toggle("filled", !!inp.value);
        if (inp.value && i < otpEls.length - 1) otpEls[i + 1].focus();
        if (otpEls.every(x => x.value)) {
          preg.otpVerified = true;
          const b = $("#otpBtn"); b.textContent = "Verified"; b.classList.add("verified");
          toast("Mobile number verified ✓");
        }
      });
      inp.addEventListener("keydown", e => {
        if (e.key === "Backspace" && !inp.value && i > 0) otpEls[i - 1].focus();
      });
    });

    // vehicle skip toggle
    $("#vehSkipBtn").addEventListener("click", () => {
      preg.vehicleSkipped = !preg.vehicleSkipped;
      $("#vehSkipBtn").classList.toggle("on", preg.vehicleSkipped);
      $("#vehSkipBtn").textContent = preg.vehicleSkipped ? "Skipped ✓" : "Not applicable";
      $('.preg-step[data-step="6"]').classList.toggle("skipped", preg.vehicleSkipped);
    });
    // GPS segmented toggle
    $("#gpsToggle").addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      $$("#gpsToggle button").forEach(x => x.classList.remove("on"));
      b.classList.add("on");
    });

    // availability toggles
    ["availToggle", "nightToggle", "allDayToggle"].forEach(id =>
      $("#" + id).addEventListener("click", () => $("#" + id).classList.toggle("on")));
    $("#availToggle").addEventListener("click", () => {
      const on = $("#availToggle").classList.contains("on");
      $("#availStatusT").textContent = on ? "Online status" : "Offline status";
    });

    // radius slider
    $("#radiusRange").addEventListener("input", e => {
      $("#radiusVal").textContent = e.target.value + " km";
    });

    // pending · capabilities grid
    $("#capsGrid").innerHTML = PROVIDER_CAPABILITIES.map(c => `
      <div class="cap-card"><i><svg><use href="#${c.icon}"/></svg></i><b>${c.title}</b><span>${c.sub}</span></div>`).join("");
  }

  function paintReview() {
    $("#reviewCard").innerHTML = `
      <div class="review-row"><svg><use href="#i-check"/></svg><span>Role</span><b>${preg.role ? preg.role.name : "—"}</b></div>
      <div class="review-row"><svg><use href="#i-check"/></svg><span>Services</span><b>${preg.services.size || 0} selected</b></div>
      <div class="review-row"><svg><use href="#i-check"/></svg><span>Equipment</span><b>${preg.equipment.size || 0} items</b></div>
      <div class="review-row"><svg><use href="#i-check"/></svg><span>Photos</span><b>${preg.photos.size || 0} uploaded</b></div>
      <div class="review-row"><svg><use href="#i-check"/></svg><span>Mobile</span><b>${preg.otpVerified ? "Verified" : "Pending"}</b></div>
      <div class="review-row"><svg><use href="#i-check"/></svg><span>Service radius</span><b>${$("#radiusRange").value} km</b></div>`;
  }

  function setPregStep(n) {
    initPregOnce();
    state.pregStep = n;
    $$(".preg-step").forEach(s => s.classList.toggle("hide", +s.dataset.step !== n));
    $$("#pregRail i").forEach((seg, i) => {
      seg.classList.toggle("done", i < n - 1);
      seg.classList.toggle("on", i === n - 1);
    });
    $("#pregCount").textContent = n + "/" + PREG_TOTAL;
    $("#pregStage").textContent = PREG_STAGES[n - 1];
    $("#pregPct").textContent = `Step ${n} of ${PREG_TOTAL}`;
    $("#pregNext").innerHTML = n === PREG_TOTAL
      ? `<svg><use href="#i-shieldcheck"/></svg> Submit for verification`
      : "Continue";
    if (n === PREG_TOTAL) paintReview();
    $("#pregScroll").scrollTop = 0;
  }

  $("#pregNext").addEventListener("click", () => {
    const n = state.pregStep;
    if (n === 1 && !preg.role) { toast("Please choose a role to continue"); return; }
    if (n === 2 && !preg.otpVerified) { toast("Please verify your mobile number"); return; }
    if (n === 12) {
      if (preg.terms.size < TERMS.length) { toast("Please accept all terms to submit"); return; }
      go("ppending");
      return;
    }
    setPregStep(n + 1);
  });
  $("#pregBack").addEventListener("click", () => {
    if (state.pregStep > 1) setPregStep(state.pregStep - 1); else goBack();
  });

  $("#pendingSkip").addEventListener("click", () => { state.stack = []; go("pdash"); });

  /* ================= PROVIDER DASHBOARD ================= */
  const onlineToggle = $("#onlineToggle");
  let online = false, incomingTimer = null, incCountdown = null;

  onlineToggle.addEventListener("click", () => {
    online = !online;
    onlineToggle.classList.toggle("on", online);
    $("#onlineCard").classList.toggle("on", online);
    $("#onlineTitle").textContent = online ? "You're online" : "You're offline";
    $("#onlineSub").textContent = online ? "Listening for dispatches in Bayview…" : "Go online to receive emergency dispatches";
    if (online) {
      toast("You're live — units visible to dispatch");
      incomingTimer = setTimeout(showIncoming, 2600);
    } else {
      clearTimeout(incomingTimer); hideIncoming();
    }
  });

  function showIncoming() {
    if (state.screen !== "pdash" || !online) return;
    $("#incoming").classList.remove("hide");
    let n = 15;
    $("#incTimer").textContent = n;
    incCountdown = setInterval(() => {
      $("#incTimer").textContent = --n;
      if (n <= 0) { hideIncoming(); toast("Dispatch reassigned to next unit"); }
    }, 1000);
  }
  function hideIncoming() {
    clearInterval(incCountdown);
    $("#incoming").classList.add("hide");
  }
  $("#incDecline").addEventListener("click", () => { hideIncoming(); toast("Dispatch declined"); });
  $("#incAccept").addEventListener("click", () => { hideIncoming(); go("pjob"); toast("Dispatch accepted — citizen notified"); });

  /* ================= PROVIDER ACTIVE JOB ================= */
  let jobPhase = 0; // 0 = navigate, 1 = en route, 2 = arrived
  function resetJob() {
    jobPhase = 0;
    $("#pjobAction").innerHTML = `<svg><use href="#i-nav"/></svg> Start navigation`;
    $("#pjobComplete").textContent = "Mark as arrived";
  }
  $("#pjobAction").addEventListener("click", () => {
    if (jobPhase === 0) {
      jobPhase = 1;
      $("#pjobAction").innerHTML = `<svg><use href="#i-siren"/></svg> En route · 1.8 km`;
      const t0 = performance.now();
      every(() => {
        const t = Math.min((performance.now() - t0) / 20000, 1);
        state.jobCtl && state.jobCtl.setProgress(0.05 + t * 0.95);
        if (t >= 1) { clearTimers(); $("#pjobAction").innerHTML = `<svg><use href="#i-pin"/></svg> You've arrived`; }
      }, 120);
      toast("Navigation started");
    }
  });
  $("#pjobComplete").addEventListener("click", () => {
    if (jobPhase < 2) {
      jobPhase = 2;
      $("#pjobComplete").textContent = "Complete & file report";
      $("#pjobAction").innerHTML = `<svg><use href="#i-check"/></svg> On scene · patient contact`;
      toast("Marked as arrived — citizen notified");
    } else {
      go("pdash");
      toast("Response completed · +1 today");
    }
  });

  /* ================= RATE ================= */
  $("#rateStars").addEventListener("click", e => {
    const s = e.target.closest("svg[data-v]"); if (!s) return;
    const v = +s.dataset.v;
    $$("#rateStars svg").forEach(x => x.classList.toggle("on", +x.dataset.v <= v));
  });

  /* ================= APP SETTINGS ================= */
  $$("#scr-settings [data-set-toggle]").forEach(t =>
    t.addEventListener("click", () => t.classList.toggle("on")));
  $("#setLang").addEventListener("click", () => toast("Language options coming soon"));
  $("#setPrivacy").addEventListener("click", () => toast("Opening privacy policy…"));
  $("#setHelp").addEventListener("click", () => toast("Connecting you to 24×7 support…"));

  /* ================= GLOBAL WIRING ================= */
  document.addEventListener("click", e => {
    const g = e.target.closest("[data-go]");
    if (g) { go(g.dataset.go); return; }
    const b = e.target.closest("[data-back]");
    if (b) { goBack(); return; }
    const n = e.target.closest("[data-nav]");
    if (n) {
      const target = n.dataset.nav;
      if (n.id === "navSos") { go("home"); toast("Hold the SOS button to trigger an alert"); return; }
      state.stack = [];
      go(target, { push: false });
      return;
    }
    const j = e.target.closest("[data-jump]");
    if (j) {
      const t = j.dataset.jump;
      state.role = (t === "pdash" || t === "pregister") ? "provider" : "citizen";
      state.stack = [];
      go(t, { push: false });
    }
  });

  /* ================= BOOT ================= */
  $("#scr-splash").classList.add("active");
  onEnter("splash");
})();
