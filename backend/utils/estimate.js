/**
 * utils/estimate.js
 * ------------------------------------------------------------
 * SERVER-SIDE authoritative pricing. This mirrors the line items the
 * client shows in js/pricing.js, but the numbers here are the ONLY
 * ones the payment layer trusts. The client may send a serviceId,
 * responder category, severity and live distance — never an amount.
 *
 * Output shape matches the UI estimate so the same breakdown can be
 * stored on the Payment and re-rendered on invoices:
 *   { currency, serviceLabel, lines: [{label,hint,amount}], subtotal,
 *     tax, total }
 *
 * Taxes are applied on top of the service lines using TAX_PERCENT
 * (env, default 18%). Keep the rates here in sync with the front-end
 * config if you change one — they intentionally use the same numbers.
 * ------------------------------------------------------------ */

const CURRENCY = () => process.env.PAYMENT_CURRENCY || 'INR';
const TAX_PERCENT = () => Number(process.env.TAX_PERCENT ?? 18);

// Severity multiplier applied to any "severity charge".
const SEVERITY = { critical: 1, urgent: 0.6, minor: 0.3, high: 1, medium: 0.6, low: 0.3 };

/* -------- Per-service pricing models (mirror of js/pricing.js) -------- */
const SERVICES = {
  medical: {
    label: 'Medical Emergency',
    baseCharge: 500,
    perKm: 25,
    estimatedDistanceKm: 6,
    waitingPerMin: 10,
    categories: [
      { id: 'bls', name: 'Basic Life Support (BLS)', equipment: 300 },
      { id: 'als', name: 'Advanced Life Support (ALS)', equipment: 800 },
      { id: 'icu', name: 'ICU Ambulance', equipment: 1500 },
      { id: 'cardiac', name: 'Cardiac Ambulance', equipment: 1200 },
      { id: 'neonatal', name: 'Neonatal Ambulance', equipment: 1400 },
      { id: 'oxygen', name: 'Oxygen Ambulance', equipment: 600 },
      { id: 'transport', name: 'Patient Transport Ambulance', equipment: 200 },
      { id: 'mortuary', name: 'Mortuary Vehicle', equipment: 400 },
    ],
  },
  fire: {
    label: 'Fire Emergency',
    baseCharge: 800,
    perKm: 30,
    estimatedDistanceKm: 7,
    severityCharge: 1200,
    categories: [
      { id: 'watertender', name: 'Water Tender', equipment: 1000 },
      { id: 'foamtender', name: 'Foam Tender', equipment: 1500 },
      { id: 'rescuetender', name: 'Rescue Tender', equipment: 1400 },
      { id: 'ladder', name: 'Hydraulic Ladder Truck', equipment: 2000 },
      { id: 'hazmat', name: 'Hazmat Vehicle', equipment: 2500 },
    ],
  },
  water: {
    label: 'Water Rescue',
    baseCharge: 1000,
    perKm: 30,
    estimatedDistanceKm: 8,
    categories: [
      { id: 'boat', name: 'Rescue Boat', equipment: 1200, team: 800 },
      { id: 'dive', name: 'Diving Team', equipment: 2000, team: 1800 },
      { id: 'flood', name: 'Flood Rescue Unit', equipment: 1500, team: 1000 },
      { id: 'sdrfndrf', name: 'SDRF / NDRF Team', equipment: 2500, team: 2200 },
    ],
  },
  health: {
    label: 'Epidemic / Public Health Emergency',
    baseCharge: 700,
    categories: [
      { id: 'mrt', name: 'Medical Response Team', team: 1000, equipment: 500 },
      { id: 'phd', name: 'Public Health Department', team: 1500, equipment: 900 },
      { id: 'iso', name: 'Isolation Support Team', team: 1300, equipment: 1100 },
    ],
  },
  disaster: {
    label: 'Disaster Emergency',
    baseCharge: 1500,
    perKm: 40,
    estimatedDistanceKm: 10,
    categories: [
      { id: 'drt', name: 'Disaster Response Team', team: 1200, equipment: 800 },
      { id: 'ndrf', name: 'NDRF', team: 3000, equipment: 2000 },
      { id: 'sdrf', name: 'SDRF', team: 2500, equipment: 1600 },
      { id: 'rescueteam', name: 'Rescue Team', team: 1400, equipment: 900 },
      { id: 'medteam', name: 'Medical Team', team: 1300, equipment: 700 },
      { id: 'firebrigade', name: 'Fire Brigade', team: 1600, equipment: 1100 },
    ],
  },
  police: {
    label: 'Police Assistance',
    baseCharge: 300,
    perKm: 15,
    estimatedDistanceKm: 5,
    categories: [],
  },
  _default: {
    label: 'Emergency Response',
    baseCharge: 500,
    perKm: 25,
    estimatedDistanceKm: 6,
    categories: [],
  },
};

/**
 * The EmergencyRequest.type enum is coarse (ambulance/fire/disaster);
 * map it to the richer pricing service id when no explicit serviceId
 * is supplied.
 */
const TYPE_TO_SERVICE = {
  ambulance: 'medical',
  fire: 'fire',
  disaster: 'disaster',
};

const getModel = (serviceId) => SERVICES[serviceId] || SERVICES._default;

const getCategory = (model, categoryId) => {
  const cats = Array.isArray(model.categories) ? model.categories : [];
  return cats.find((c) => c.id === categoryId) || cats[0] || null;
};

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Compute an authoritative estimate.
 *
 * @param {Object} opts
 * @param {string} [opts.serviceId]   pricing service id (medical, fire, …)
 * @param {string} [opts.type]        EmergencyRequest.type (fallback map)
 * @param {string} [opts.categoryId]  responder category id
 * @param {string} [opts.severity]    critical | urgent | minor (or high/medium/low)
 * @param {number} [opts.distanceKm]  live distance; falls back to the demo estimate
 * @param {number} [opts.waitMin]     waiting minutes (medical only)
 * @returns {{currency,serviceLabel,lines,subtotal,tax,taxPercent,total}}
 */
function calculateEstimate(opts = {}) {
  const serviceId = opts.serviceId || TYPE_TO_SERVICE[opts.type] || '_default';
  const m = getModel(serviceId);
  const cat = getCategory(m, opts.categoryId);

  const distanceKm = opts.distanceKm != null ? Number(opts.distanceKm) : m.estimatedDistanceKm || 0;
  const waitMin = opts.waitMin != null ? Number(opts.waitMin) : 0;
  const sevFrac = SEVERITY[opts.severity] ?? 1;

  const lines = [];
  const distanceLine = () => {
    if (!m.perKm) return;
    lines.push({
      label: 'Distance Charge',
      hint: `${distanceKm} km × ${m.perKm}/km`,
      amount: round2(m.perKm * distanceKm),
    });
  };

  switch (serviceId) {
    case 'medical':
      lines.push({ label: 'Base Service Charge', amount: m.baseCharge });
      distanceLine();
      if (cat && cat.equipment > 0)
        lines.push({ label: 'Equipment Charge', hint: cat.name, amount: cat.equipment });
      if (waitMin > 0)
        lines.push({
          label: 'Waiting Charge',
          hint: `${waitMin} min × ${m.waitingPerMin}/min`,
          amount: round2(m.waitingPerMin * waitMin),
        });
      break;

    case 'fire':
      lines.push({ label: 'Base Service Charge', amount: m.baseCharge });
      distanceLine();
      if (cat && cat.equipment > 0)
        lines.push({ label: 'Equipment Charge', hint: cat.name, amount: cat.equipment });
      if (m.severityCharge > 0)
        lines.push({
          label: 'Emergency Handling Charge',
          hint: `${opts.severity || 'critical'} priority`,
          amount: round2(m.severityCharge * sevFrac),
        });
      break;

    case 'water':
      lines.push({ label: 'Base Service Charge', amount: m.baseCharge });
      distanceLine();
      if (cat && cat.equipment > 0)
        lines.push({ label: 'Equipment Charge', hint: cat.name, amount: cat.equipment });
      if (cat && cat.team > 0)
        lines.push({ label: 'Emergency Handling Charge', hint: cat.name, amount: cat.team });
      break;

    case 'health':
      lines.push({ label: 'Base Service Charge', amount: m.baseCharge });
      if (cat && cat.team > 0)
        lines.push({ label: 'Emergency Handling Charge', hint: cat.name, amount: cat.team });
      if (cat && cat.equipment > 0)
        lines.push({ label: 'Equipment Charge', hint: cat.name, amount: cat.equipment });
      break;

    case 'disaster':
      lines.push({ label: 'Base Service Charge', amount: m.baseCharge });
      distanceLine();
      if (cat && cat.team > 0)
        lines.push({ label: 'Emergency Handling Charge', hint: cat.name, amount: cat.team });
      if (cat && cat.equipment > 0)
        lines.push({ label: 'Equipment Charge', hint: cat.name, amount: cat.equipment });
      break;

    default:
      lines.push({ label: 'Base Service Charge', amount: m.baseCharge });
      distanceLine();
      break;
  }

  const subtotal = round2(lines.reduce((s, l) => s + l.amount, 0));
  const taxPercent = TAX_PERCENT();
  const tax = round2((subtotal * taxPercent) / 100);
  const total = round2(subtotal + tax);

  return {
    currency: CURRENCY(),
    serviceId,
    serviceLabel: m.label,
    lines,
    subtotal,
    taxPercent,
    tax,
    total,
  };
}

module.exports = { calculateEstimate, SERVICES, TYPE_TO_SERVICE };
