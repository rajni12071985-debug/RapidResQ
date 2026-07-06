/**
 * services/recommendationService.js
 * ------------------------------------------------------------
 * The matching engine. Given an incident location, it finds nearby
 * responders using MongoDB geospatial queries ($near on a 2dsphere
 * index) and ranks them with a weighted score that balances:
 *
 *   - proximity  (closer is better)      -> biggest weight
 *   - ETA        (faster is better)
 *   - rating     (higher is better)
 *   - capability (equipment match bonus for the emergency severity)
 *
 * Each "recommend*" function returns a ranked array plus the single
 * best candidate, which controllers can auto-assign or present to
 * the user for confirmation.
 * ------------------------------------------------------------
 */
const Ambulance = require('../models/Ambulance');
const FireUnit = require('../models/FireUnit');
const Provider = require('../models/Provider');
const { getDistanceAndEta } = require('./locationService');

// Default search radius (metres) for nearby responders.
const DEFAULT_RADIUS_M = 15000; // 15 km

/**
 * Build a MongoDB $near geo-filter for a [lng, lat] point.
 */
const geoNear = (coordinates, radius = DEFAULT_RADIUS_M) => ({
  currentLocation: {
    $near: {
      $geometry: { type: 'Point', coordinates },
      $maxDistance: radius,
    },
  },
});

/**
 * Compute a 0..100 score for a candidate. Lower distance/ETA and
 * higher rating/capability push the score up.
 */
const scoreCandidate = ({ distanceKm, etaMinutes, rating = 5, capabilityBonus = 0 }) => {
  // Normalise each factor into a 0..1 "goodness" value.
  const distScore = Math.max(0, 1 - distanceKm / 20); // 0 km => 1, 20 km => 0
  const etaScore = Math.max(0, 1 - etaMinutes / 40); // 0 min => 1, 40 min => 0
  const ratingScore = rating / 5;

  const weighted =
    distScore * 0.45 + etaScore * 0.3 + ratingScore * 0.15 + capabilityBonus * 0.1;

  return Math.round(weighted * 100);
};

/**
 * Enrich a list of vehicles with real distance/ETA (Maps or fallback)
 * and a score, then sort best-first.
 * @param {Array} vehicles - Ambulance/FireUnit docs (populated provider)
 * @param {{lat:number,lng:number}} incident
 * @param {(v:any)=>number} capabilityFn - returns 0..1 capability bonus
 */
const rankVehicles = async (vehicles, incident, capabilityFn = () => 0) => {
  const enriched = await Promise.all(
    vehicles.map(async (v) => {
      const [lng, lat] = v.currentLocation.coordinates;
      const { distanceKm, etaMinutes } = await getDistanceAndEta(
        { lat, lng },
        { lat: incident.lat, lng: incident.lng }
      );
      const rating = v.provider?.rating ?? 5;
      const capabilityBonus = capabilityFn(v);
      const score = scoreCandidate({ distanceKm, etaMinutes, rating, capabilityBonus });
      return { vehicle: v, distanceKm, etaMinutes, rating, score };
    })
  );

  return enriched.sort((a, b) => b.score - a.score);
};

/**
 * Generic "who is near me" lookup for any service type.
 * @param {string} type - 'ambulance' | 'fire' | 'disaster'
 * @param {{lat:number,lng:number}} incident
 * @param {number} radius - metres
 */
const getNearbyResponders = async (type, incident, radius = DEFAULT_RADIUS_M) => {
  const coordinates = [incident.lng, incident.lat];

  if (type === 'ambulance') {
    return Ambulance.find({
      ...geoNear(coordinates, radius),
      status: 'available',
      approvalStatus: 'approved',
    }).populate('provider');
  }

  if (type === 'fire') {
    return FireUnit.find({
      ...geoNear(coordinates, radius),
      status: 'available',
      approvalStatus: 'approved',
    }).populate('provider');
  }

  // disaster / generic providers (no dedicated vehicle collection)
  return Provider.find({
    currentLocation: {
      $near: { $geometry: { type: 'Point', coordinates }, $maxDistance: radius },
    },
    serviceType: 'disaster',
    isOnline: true,
    verificationStatus: 'verified',
  }).populate('user', 'name phone');
};

/**
 * Recommend the best ambulance. Adds a capability bonus when the
 * ambulance carries advanced gear for critical cases.
 */
const recommendBestAmbulance = async (incident, severity = 'high') => {
  const ambulances = await getNearbyResponders('ambulance', incident);
  const wantsAdvanced = severity === 'critical' || severity === 'high';

  const ranked = await rankVehicles(ambulances, incident, (a) => {
    if (!wantsAdvanced) return 0;
    // Reward ALS/ICU vans with ventilator/defibrillator for severe cases.
    let bonus = 0;
    if (a.type === 'ALS' || a.type === 'ICU') bonus += 0.5;
    if (a.equipment?.ventilator) bonus += 0.25;
    if (a.equipment?.defibrillator) bonus += 0.25;
    return Math.min(bonus, 1);
  });

  return { ranked, best: ranked[0] || null };
};

/**
 * Recommend the best fire unit. Bonus for units matching the hazard
 * (e.g. hazmat capability, ladder for high-rise).
 */
const recommendFireUnit = async (incident, hazard = 'general') => {
  const units = await getNearbyResponders('fire', incident);

  const ranked = await rankVehicles(units, incident, (u) => {
    let bonus = 0;
    if (hazard === 'chemical' && u.capabilities?.hazmat) bonus += 1;
    if (hazard === 'highrise' && u.capabilities?.ladder) bonus += 1;
    if (u.waterCapacityLitres > 5000) bonus += 0.3;
    return Math.min(bonus, 1);
  });

  return { ranked, best: ranked[0] || null };
};

/**
 * Recommend a disaster-response team (generic providers).
 */
const recommendDisasterTeam = async (incident) => {
  const teams = await getNearbyResponders('disaster', incident);

  const enriched = await Promise.all(
    teams.map(async (t) => {
      const [lng, lat] = t.currentLocation.coordinates;
      const { distanceKm, etaMinutes } = await getDistanceAndEta(
        { lat, lng },
        { lat: incident.lat, lng: incident.lng }
      );
      const score = scoreCandidate({ distanceKm, etaMinutes, rating: t.rating });
      return { team: t, distanceKm, etaMinutes, score };
    })
  );

  const ranked = enriched.sort((a, b) => b.score - a.score);
  return { ranked, best: ranked[0] || null };
};

module.exports = {
  getNearbyResponders,
  recommendBestAmbulance,
  recommendFireUnit,
  recommendDisasterTeam,
  scoreCandidate,
};
