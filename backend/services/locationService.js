/**
 * services/locationService.js
 * ------------------------------------------------------------
 * All distance / ETA / geocoding logic lives here. It prefers the
 * Google Maps Distance Matrix & Geocoding APIs (real road distances
 * and live traffic ETAs) but gracefully falls back to the local
 * Haversine calculation when no API key is configured or the call
 * fails — so the emergency flow never breaks on a maps outage.
 *
 * Node 18+ ships a global `fetch`, so no extra HTTP dependency.
 * ------------------------------------------------------------
 */
const { calculateDistance, estimateEta } = require('../utils/calculateDistance');

const MAPS_KEY = process.env.GOOGLE_MAPS_API_KEY;

/**
 * Distance + ETA between an origin and destination.
 * Coordinates are {lat, lng} objects.
 * @returns {Promise<{distanceKm: number, etaMinutes: number, source: string}>}
 */
const getDistanceAndEta = async (origin, destination) => {
  // Fallback path: no key configured.
  if (!MAPS_KEY) {
    const distanceKm = calculateDistance(origin.lat, origin.lng, destination.lat, destination.lng);
    return { distanceKm, etaMinutes: estimateEta(distanceKm), source: 'haversine' };
  }

  try {
    const url =
      'https://maps.googleapis.com/maps/api/distancematrix/json' +
      `?origins=${origin.lat},${origin.lng}` +
      `&destinations=${destination.lat},${destination.lng}` +
      '&mode=driving&departure_time=now' +
      `&key=${MAPS_KEY}`;

    const res = await fetch(url);
    const data = await res.json();
    const element = data?.rows?.[0]?.elements?.[0];

    if (element?.status === 'OK') {
      return {
        distanceKm: Math.round((element.distance.value / 1000) * 100) / 100,
        // duration_in_traffic when available, else plain duration.
        etaMinutes: Math.ceil(
          (element.duration_in_traffic?.value || element.duration.value) / 60
        ),
        source: 'google',
      };
    }
    throw new Error(`Distance Matrix status: ${element?.status || 'UNKNOWN'}`);
  } catch (err) {
    // Any failure → safe local estimate.
    const distanceKm = calculateDistance(origin.lat, origin.lng, destination.lat, destination.lng);
    return { distanceKm, etaMinutes: estimateEta(distanceKm), source: 'haversine-fallback' };
  }
};

/**
 * Turn a free-text address into coordinates (geocoding).
 * Returns null if no key or no result.
 * @param {string} address
 * @returns {Promise<{lat:number, lng:number, formatted:string}|null>}
 */
const geocodeAddress = async (address) => {
  if (!MAPS_KEY || !address) return null;
  try {
    const url =
      'https://maps.googleapis.com/maps/api/geocode/json' +
      `?address=${encodeURIComponent(address)}&key=${MAPS_KEY}`;
    const res = await fetch(url);
    const data = await res.json();
    const result = data?.results?.[0];
    if (!result) return null;
    const { lat, lng } = result.geometry.location;
    return { lat, lng, formatted: result.formatted_address };
  } catch {
    return null;
  }
};

/**
 * Reverse geocode coordinates into a human-readable address.
 * @returns {Promise<string|null>}
 */
const reverseGeocode = async (lat, lng) => {
  if (!MAPS_KEY) return null;
  try {
    const url =
      'https://maps.googleapis.com/maps/api/geocode/json' +
      `?latlng=${lat},${lng}&key=${MAPS_KEY}`;
    const res = await fetch(url);
    const data = await res.json();
    return data?.results?.[0]?.formatted_address || null;
  } catch {
    return null;
  }
};

module.exports = { getDistanceAndEta, geocodeAddress, reverseGeocode };
