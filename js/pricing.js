/* ============================================================
   RapidResQ — Pricing Configuration & Estimator
   ------------------------------------------------------------
   SINGLE SOURCE OF TRUTH FOR ALL EMERGENCY PRICING.

   Administrators can update every rate below WITHOUT touching any
   application logic. Nothing is hard-coded in the UI — app.js only
   reads the numbers defined here through calculateEstimate().

   Each emergency type has its own pricing model. Charges are in
   Indian Rupees (₹) by default — change `currency` to localise.

   HOW TO EDIT (for admins):
     • baseCharge / perKm / *Charge      → flat/rate amounts
     • estimatedDistanceKm               → demo distance used until
                                           a live GPS distance is known
     • categories[].<charge>             → per-responder-category add-ons
     • severity{}                        → multiplier for severity charges
   ============================================================ */

const PRICING_CONFIG = {
  currency: "₹",

  // Disclaimer shown under every estimate (kept here so admins own the copy).
  note:
    "Estimated charges are calculated based on emergency type, responder " +
    "category, travel distance, and required equipment. Final charges may " +
    "vary. Please refer to the Pricing & Instructions page for complete details.",

  // Multiplier applied to any "severity charge". Keyed by the request
  // screen's severity buttons (critical / urgent / minor).
  severity: { critical: 1, urgent: 0.6, minor: 0.3 },

  /* -------- Per-service pricing models -------- */
  services: {
    /* 🚑 Medical Emergency
       Base + Distance + Medical Equipment (by category) + Waiting */
    medical: {
      label: "Medical Emergency",
      baseCharge: 500,
      perKm: 25,
      estimatedDistanceKm: 6,
      waitingPerMin: 10,
      estimatedWaitMin: 0, // >0 makes the Waiting Charge line appear
      categories: [
        { id: "bls",       name: "Basic Life Support (BLS)",      equipment: 300 },
        { id: "als",       name: "Advanced Life Support (ALS)",   equipment: 800 },
        { id: "icu",       name: "ICU Ambulance",                 equipment: 1500 },
        { id: "cardiac",   name: "Cardiac Ambulance",             equipment: 1200 },
        { id: "neonatal",  name: "Neonatal Ambulance",            equipment: 1400 },
        { id: "oxygen",    name: "Oxygen Ambulance",              equipment: 600 },
        { id: "transport", name: "Patient Transport Ambulance",   equipment: 200 },
        { id: "mortuary",  name: "Mortuary Vehicle",              equipment: 400 },
      ],
    },

    /* 🔥 Fire Emergency
       Base Response + Distance + Fire Equipment + Emergency Severity */
    fire: {
      label: "Fire Emergency",
      baseCharge: 800,
      perKm: 30,
      estimatedDistanceKm: 7,
      severityCharge: 1200, // scaled by the severity{} multiplier
      categories: [
        { id: "watertender",  name: "Water Tender",           equipment: 1000 },
        { id: "foamtender",   name: "Foam Tender",            equipment: 1500 },
        { id: "rescuetender", name: "Rescue Tender",          equipment: 1400 },
        { id: "ladder",       name: "Hydraulic Ladder Truck", equipment: 2000 },
        { id: "hazmat",       name: "Hazmat Vehicle",         equipment: 2500 },
      ],
    },

    /* 🌊 Water Rescue
       Base Rescue + Distance + Rescue Equipment + Boat/Diving Team */
    water: {
      label: "Water Rescue",
      baseCharge: 1000,
      perKm: 30,
      estimatedDistanceKm: 8,
      categories: [
        { id: "boat",     name: "Rescue Boat",        equipment: 1200, team: 800 },
        { id: "dive",     name: "Diving Team",        equipment: 2000, team: 1800 },
        { id: "flood",    name: "Flood Rescue Unit",  equipment: 1500, team: 1000 },
        { id: "sdrfndrf", name: "SDRF / NDRF Team",   equipment: 2500, team: 2200 },
      ],
    },

    /* ☣️ Epidemic / Public Health Emergency
       Base Response + Medical Team + Equipment (no distance line) */
    health: {
      label: "Epidemic / Public Health Emergency",
      baseCharge: 700,
      categories: [
        { id: "mrt", name: "Medical Response Team",     team: 1000, equipment: 500 },
        { id: "phd", name: "Public Health Department",  team: 1500, equipment: 900 },
        { id: "iso", name: "Isolation Support Team",    team: 1300, equipment: 1100 },
      ],
    },

    /* 🌪 Disaster Emergency
       Base Response + Distance + Rescue Team + Equipment */
    disaster: {
      label: "Disaster Emergency",
      baseCharge: 1500,
      perKm: 40,
      estimatedDistanceKm: 10,
      categories: [
        { id: "drt",         name: "Disaster Response Team", team: 1200, equipment: 800 },
        { id: "ndrf",        name: "NDRF",                   team: 3000, equipment: 2000 },
        { id: "sdrf",        name: "SDRF",                   team: 2500, equipment: 1600 },
        { id: "rescueteam",  name: "Rescue Team",            team: 1400, equipment: 900 },
        { id: "medteam",     name: "Medical Team",           team: 1300, equipment: 700 },
        { id: "firebrigade", name: "Fire Brigade",           team: 1600, equipment: 1100 },
      ],
    },

    /* 🚓 Police Assistance (simple base + distance model) */
    police: {
      label: "Police Assistance",
      baseCharge: 300,
      perKm: 15,
      estimatedDistanceKm: 5,
      categories: [],
    },

    /* Fallback for any unknown / combined (e.g. SOS) service id */
    _default: {
      label: "Emergency Response",
      baseCharge: 500,
      perKm: 25,
      estimatedDistanceKm: 6,
      categories: [],
    },
  },
};

/* ------------------------------------------------------------
   Helpers
   ------------------------------------------------------------ */

/** Format a number as a localised money string (no currency symbol). */
function formatAmount(n) {
  return Math.round(n).toLocaleString("en-IN");
}

/** Resolve the pricing model for a service id (with fallback). */
function getServiceModel(serviceId) {
  return PRICING_CONFIG.services[serviceId] || PRICING_CONFIG.services._default;
}

/** Responder categories available for a service (may be empty). */
function getServiceCategories(serviceId) {
  const model = getServiceModel(serviceId);
  return Array.isArray(model.categories) ? model.categories : [];
}

/** Find a specific category, defaulting to the first one. */
function getServiceCategory(serviceId, categoryId) {
  const cats = getServiceCategories(serviceId);
  return cats.find((c) => c.id === categoryId) || cats[0] || null;
}

/* ------------------------------------------------------------
   calculateEstimate()
   ------------------------------------------------------------
   The ONE function the UI calls. Returns an ordered list of line
   items + total for the given service, responder category and
   severity. Each emergency type builds only the line items defined
   in its pricing model — matching the spec exactly.

   @param {string} serviceId  - 'medical' | 'fire' | 'water' | 'health' | 'disaster' | 'police'
   @param {object} opts
   @param {string} opts.categoryId - selected responder category id
   @param {string} opts.severity   - 'critical' | 'urgent' | 'minor'
   @param {number} opts.distanceKm - live distance (falls back to demo)
   @param {number} opts.waitMin    - waiting minutes (medical only)
   @returns {{currency,string, serviceLabel:string, lines:Array, total:number, note:string}}
   ------------------------------------------------------------ */
function calculateEstimate(serviceId, opts = {}) {
  const m = getServiceModel(serviceId);
  const cur = PRICING_CONFIG.currency;
  const cat = getServiceCategory(serviceId, opts.categoryId);

  const distanceKm = opts.distanceKm != null ? opts.distanceKm : m.estimatedDistanceKm || 0;
  const waitMin = opts.waitMin != null ? opts.waitMin : m.estimatedWaitMin || 0;
  const sevFrac = PRICING_CONFIG.severity[opts.severity] ?? 1;

  const lines = [];
  const distanceLine = () =>
    lines.push({
      label: "Distance Charge",
      hint: `${distanceKm} km × ${cur}${m.perKm}/km`,
      amount: m.perKm * distanceKm,
    });

  switch (serviceId) {
    /* 🚑 Medical */
    case "medical":
      lines.push({ label: "Base Charge", amount: m.baseCharge });
      distanceLine();
      if (cat && cat.equipment > 0)
        lines.push({ label: "Medical Equipment Charge", hint: cat.name, amount: cat.equipment });
      if (waitMin > 0)
        lines.push({
          label: "Waiting Charge",
          hint: `${waitMin} min × ${cur}${m.waitingPerMin}/min`,
          amount: m.waitingPerMin * waitMin,
        });
      break;

    /* 🔥 Fire */
    case "fire":
      lines.push({ label: "Base Response Charge", amount: m.baseCharge });
      distanceLine();
      if (cat && cat.equipment > 0)
        lines.push({ label: "Fire Equipment Charge", hint: cat.name, amount: cat.equipment });
      if (m.severityCharge > 0)
        lines.push({
          label: "Emergency Severity Charge",
          hint: (opts.severity || "critical") + " priority",
          amount: m.severityCharge * sevFrac,
        });
      break;

    /* 🌊 Water Rescue */
    case "water":
      lines.push({ label: "Base Rescue Charge", amount: m.baseCharge });
      distanceLine();
      if (cat && cat.equipment > 0)
        lines.push({ label: "Rescue Equipment Charge", hint: cat.name, amount: cat.equipment });
      if (cat && cat.team > 0)
        lines.push({ label: "Boat / Diving Team Charge", hint: cat.name, amount: cat.team });
      break;

    /* ☣️ Epidemic / Public Health (no distance line) */
    case "health":
      lines.push({ label: "Base Response Charge", amount: m.baseCharge });
      if (cat && cat.team > 0)
        lines.push({ label: "Medical Team Charge", hint: cat.name, amount: cat.team });
      if (cat && cat.equipment > 0)
        lines.push({ label: "Equipment Charge", hint: cat.name, amount: cat.equipment });
      break;

    /* 🌪 Disaster */
    case "disaster":
      lines.push({ label: "Base Response Charge", amount: m.baseCharge });
      distanceLine();
      if (cat && cat.team > 0)
        lines.push({ label: "Rescue Team Charge", hint: cat.name, amount: cat.team });
      if (cat && cat.equipment > 0)
        lines.push({ label: "Equipment Charge", hint: cat.name, amount: cat.equipment });
      break;

    /* Generic (police / SOS / unknown) */
    default:
      lines.push({ label: "Base Response Charge", amount: m.baseCharge });
      if (m.perKm) distanceLine();
      break;
  }

  const total = lines.reduce((sum, l) => sum + l.amount, 0);

  return { currency: cur, serviceLabel: m.label, lines, total, note: PRICING_CONFIG.note };
}
