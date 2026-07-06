/**
 * utils/calculateDistance.js
 * ------------------------------------------------------------
 * Pure geometry helpers used when the Google Maps API is not
 * needed (or as a fast local fallback). The Haversine formula
 * gives the great-circle distance between two lat/lng points.
 * ------------------------------------------------------------
 */

/** Convert degrees to radians. */
const toRad = (deg) => (deg * Math.PI) / 180;

/**
 * Great-circle distance between two points in kilometres.
 * @param {number} lat1
 * @param {number} lng1
 * @param {number} lat2
 * @param {number} lng2
 * @returns {number} distance in km (rounded to 2 dp)
 */
const calculateDistance = (lat1, lng1, lat2, lng2) => {
  const R = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
};

/**
 * Rough ETA estimate given a distance and an average speed.
 * Used as a fallback when the Maps API is unavailable.
 * @param {number} distanceKm
 * @param {number} avgSpeedKmh - default 40 km/h (urban emergency)
 * @returns {number} minutes (rounded up)
 */
const estimateEta = (distanceKm, avgSpeedKmh = 40) => {
  if (!distanceKm || distanceKm <= 0) return 0;
  return Math.ceil((distanceKm / avgSpeedKmh) * 60);
};

module.exports = { calculateDistance, estimateEta };
