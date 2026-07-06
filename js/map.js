/* ============================================================
   RapidResQ — Mock Map Engine (SVG)
   Renders a Google-Maps-style light map with roads, park, water,
   labels, user pin, responder marker and an animated route.

   PRODUCTION SWAP: replace MockMap with the Google Maps JS API —
     new google.maps.Map(el, { styles: LIGHT_STYLE, ... })
   The public API (render / setRouteProgress) stays identical.
   ============================================================ */

const MockMap = (() => {

  // The city grid is drawn in a 390x844 viewBox and scales to fit.
  const ROUTE_PATH = "M 96 208 C 150 208 168 240 168 300 L 168 396 C 168 430 200 452 246 452 L 288 452 C 316 452 330 486 330 522";

  function baseMap(opts = {}) {
    const vb = opts.viewBox || "0 0 390 844";
    return `
    <svg class="mockmap" viewBox="${vb}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <!-- land -->
      <rect width="390" height="844" fill="#F1F3F4"/>
      <!-- water -->
      <path d="M-20 700 C 80 660 150 740 260 720 C 340 706 400 740 420 760 L 420 870 L -20 870 Z" fill="#AECBFA" opacity=".85"/>
      <path d="M-20 726 C 80 686 160 762 268 742 C 344 730 398 762 420 780" fill="none" stroke="#8AB4F8" stroke-width="2" opacity=".5"/>
      <!-- parks -->
      <rect x="228" y="96" width="130" height="118" rx="16" fill="#CEEAD6"/>
      <rect x="20" y="470" width="104" height="96" rx="14" fill="#CEEAD6"/>
      <circle cx="293" cy="155" r="26" fill="#A8DAB5"/>
      <circle cx="60" cy="512" r="18" fill="#A8DAB5"/>
      <!-- city blocks -->
      <g fill="#E8EAED">
        <rect x="24" y="60" width="70" height="54" rx="8"/><rect x="118" y="60" width="86" height="54" rx="8"/>
        <rect x="24" y="140" width="70" height="44" rx="8"/><rect x="118" y="140" width="86" height="44" rx="8"/>
        <rect x="24" y="250" width="118" height="60" rx="8"/><rect x="200" y="250" width="60" height="60" rx="8"/>
        <rect x="284" y="250" width="86" height="60" rx="8"/>
        <rect x="24" y="340" width="118" height="64" rx="8"/><rect x="200" y="340" width="74" height="64" rx="8"/>
        <rect x="298" y="340" width="72" height="64" rx="8"/>
        <rect x="200" y="492" width="80" height="56" rx="8"/><rect x="304" y="560" width="70" height="52" rx="8"/>
        <rect x="150" y="492" width="30" height="56" rx="8"/>
        <rect x="24" y="600" width="120" height="56" rx="8"/><rect x="170" y="600" width="100" height="56" rx="8"/>
      </g>
      <!-- buildings detail -->
      <g fill="#DADCE0">
        <rect x="34" y="70" width="22" height="16" rx="3"/><rect x="64" y="78" width="20" height="22" rx="3"/>
        <rect x="128" y="70" width="26" height="18" rx="3"/><rect x="164" y="72" width="24" height="26" rx="3"/>
        <rect x="34" y="262" width="30" height="20" rx="3"/><rect x="80" y="268" width="34" height="26" rx="3"/>
        <rect x="212" y="352" width="26" height="24" rx="3"/><rect x="310" y="352" width="30" height="20" rx="3"/>
        <rect x="214" y="504" width="28" height="20" rx="3"/><rect x="36" y="612" width="30" height="22" rx="3"/>
      </g>
      <!-- roads: casing then fill -->
      <g stroke="#D6D9DE" fill="none" stroke-linecap="round">
        <path d="M0 228 H390" stroke-width="22"/>
        <path d="M0 326 H390" stroke-width="16"/>
        <path d="M0 424 H180 C 220 424 240 440 240 470 L240 844" stroke-width="22"/>
        <path d="M108 0 V844" stroke-width="18"/>
        <path d="M280 0 V424" stroke-width="14"/>
        <path d="M108 580 H390" stroke-width="14"/>
      </g>
      <g stroke="#FFFFFF" fill="none" stroke-linecap="round">
        <path d="M0 228 H390" stroke-width="16"/>
        <path d="M0 326 H390" stroke-width="11"/>
        <path d="M0 424 H180 C 220 424 240 440 240 470 L240 844" stroke-width="16"/>
        <path d="M108 0 V844" stroke-width="13"/>
        <path d="M280 0 V424" stroke-width="10"/>
        <path d="M108 580 H390" stroke-width="10"/>
      </g>
      <!-- main avenue accent -->
      <path d="M0 228 H390" stroke="#FDE293" stroke-width="6" fill="none" opacity=".9"/>
      <!-- street labels -->
      <g font-family="-apple-system,Segoe UI,Roboto,sans-serif" font-size="10.5" fill="#80868B" font-weight="600">
        <text x="150" y="222">Marina Blvd</text>
        <text x="30" y="320">Harbor Ave</text>
        <text x="252" y="640">Pier St</text>
        <text x="118" y="52" transform="rotate(90 118 52)" opacity="0"> </text>
        <text x="240" y="130" font-size="11" fill="#188038" font-weight="700">Bayview Park</text>
        <text x="60" y="770" font-size="12" fill="#5B8DEF" font-weight="700" font-style="italic">San Pedro Bay</text>
      </g>
      ${opts.inner || ""}
    </svg>`;
  }

  const pinUser = (x, y) => `
    <g transform="translate(${x} ${y})">
      <circle class="mm-user-halo" r="26" fill="#2563EB" opacity=".18"/>
      <circle r="11" fill="#2563EB" stroke="#fff" stroke-width="3.5"/>
    </g>`;

  const pinDest = (x, y) => `
    <g transform="translate(${x} ${y})" filter="drop-shadow(0 5px 8px rgba(225,29,46,.35))">
      <path d="M0 6 C -13 -8 -13 -30 0 -30 C 13 -30 13 -8 0 6 Z" transform="translate(0 -4) scale(1.15)" fill="#E11D2E"/>
      <circle cy="-24" r="6.5" fill="#fff"/>
    </g>`;

  const station = (x, y, label) => `
    <g transform="translate(${x} ${y})">
      <rect x="-13" y="-13" width="26" height="26" rx="8" fill="#fff" stroke="#E9EDF3"/>
      <path d="M-5 0 h10 M0 -5 v10" stroke="#2563EB" stroke-width="3" stroke-linecap="round"/>
      ${label ? `<text y="26" text-anchor="middle" font-size="9" fill="#80868B" font-weight="700" font-family="-apple-system,sans-serif">${label}</text>` : ""}
    </g>`;

  // Responder vehicle marker (rounded square + cross)
  const responderMarker = `
    <g id="mmResp" class="mm-resp">
      <rect x="-17" y="-17" width="34" height="34" rx="11" fill="#E11D2E" stroke="#fff" stroke-width="3"/>
      <path d="M-6 0 h12 M0 -6 v12" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    </g>`;

  /* ---------- public renderers ---------- */

  // Request screen: user pin centered, nearby unit stations
  function renderRequest(el) {
    el.innerHTML = baseMap({ inner: `
      ${station(96, 208, "Unit 042")}
      ${station(318, 300, "Unit 017")}
      ${station(70, 470, "Unit 108")}
      ${pinUser(196, 380)}
      ${pinDest(196, 362)}
    `});
  }

  // Tracking screen: route + moving responder. Returns a controller.
  function renderTracking(el) {
    el.innerHTML = baseMap({ inner: `
      <path d="${ROUTE_PATH}" fill="none" stroke="#2563EB" stroke-width="6.5" stroke-linecap="round" opacity=".22"/>
      <path class="mm-route" d="${ROUTE_PATH}" fill="none" stroke="#2563EB" stroke-width="5" stroke-linecap="round"/>
      ${station(96, 208, "City Medical")}
      ${pinUser(330, 540)}
      ${pinDest(330, 522)}
      ${responderMarker}
    `});
    const path = el.querySelector(".mm-route");
    const resp = el.querySelector("#mmResp");
    const len = path.getTotalLength();
    return {
      setProgress(t) { // t: 0 → 1 along the route
        const p = path.getPointAtLength(Math.min(Math.max(t, 0), 1) * len);
        resp.setAttribute("transform", `translate(${p.x} ${p.y})`);
      }
    };
  }

  // Provider dashboard mini map: own unit + live incident dots
  function renderMini(el) {
    el.innerHTML = baseMap({ viewBox: "0 120 390 380", inner: `
      ${station(96, 208, "You · AMB-042")}
      <g transform="translate(310 300)"><circle class="mm-user-halo" r="17" fill="#E11D2E" opacity=".2"/><circle r="7" fill="#E11D2E" stroke="#fff" stroke-width="2.5"/></g>
      <g transform="translate(180 420)"><circle class="mm-user-halo" r="14" fill="#F59E0B" opacity=".25"/><circle r="6" fill="#F59E0B" stroke="#fff" stroke-width="2.5"/></g>
    `});
  }

  // Provider job map: reversed perspective (responder → citizen)
  function renderJob(el) {
    const ctl = renderTracking(el);
    ctl.setProgress(0.05);
    return ctl;
  }

  return { renderRequest, renderTracking, renderMini, renderJob };
})();
