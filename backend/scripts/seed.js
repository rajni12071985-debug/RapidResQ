/**
 * scripts/seed.js
 * ------------------------------------------------------------
 * DEV convenience: seed a ready-to-use demo dataset so the front-end
 * prototype can obtain a REAL JWT and drive the real payment APIs
 * without going through the OTP/registration friction.
 *
 * Creates (idempotently):
 *   - a verified demo citizen        (demo@rapidresq.test / Passw0rd!)
 *   - a verified demo provider       (medic@rapidresq.test / Passw0rd!)
 *   - a verified admin               (admin@rapidresq.test / Passw0rd!)
 *   - a Provider profile for the medic (verified + online)
 *   - one pending ambulance EmergencyRequest owned by the citizen
 *
 * Run:  npm run seed
 *
 * SAFETY: this only writes fixed demo accounts; it never touches real
 * data and is intended for local development only.
 * ------------------------------------------------------------
 */
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Provider = require('../models/Provider');
const EmergencyRequest = require('../models/EmergencyRequest');

const PASSWORD = 'Passw0rd!';
const CITIZEN = { name: 'Demo Citizen', email: 'demo@rapidresq.test', phone: '+919820000001' };
const MEDIC = { name: 'Demo Medic', email: 'medic@rapidresq.test', phone: '+919820000002' };
const ADMIN = { name: 'Demo Admin', email: 'admin@rapidresq.test', phone: '+919820000003' };

// Bayview-ish demo coordinates [lng, lat].
const INCIDENT = [72.8777, 19.076];

/** Create or fetch a verified user with a known password. */
async function upsertUser({ name, email, phone }, role) {
  let user = await User.findOne({ email });
  if (user) {
    user.isVerified = true;
    user.role = role;
    await user.save();
    return user;
  }
  // Let the pre-save hook hash the password.
  user = new User({ name, email, phone, password: PASSWORD, role, isVerified: true });
  await user.save();
  return user;
}

async function run() {
  await connectDB();

  const citizen = await upsertUser(CITIZEN, 'user');
  const medicUser = await upsertUser(MEDIC, 'provider');
  await upsertUser(ADMIN, 'admin');

  // Provider profile for the medic.
  let provider = await Provider.findOne({ user: medicUser._id });
  if (!provider) {
    provider = await Provider.create({
      user: medicUser._id,
      serviceType: 'ambulance',
      organizationName: 'City Medical Response',
      licenseNumber: 'CMR-DEMO-01',
      verificationStatus: 'verified',
      isOnline: true,
      currentLocation: { type: 'Point', coordinates: INCIDENT, updatedAt: new Date() },
    });
  } else {
    provider.verificationStatus = 'verified';
    provider.isOnline = true;
    await provider.save();
  }

  // A fresh pending emergency owned by the citizen (reuse if present).
  let emergency = await EmergencyRequest.findOne({ user: citizen._id, status: 'pending' });
  if (!emergency) {
    emergency = await EmergencyRequest.create({
      user: citizen._id,
      type: 'ambulance',
      description: 'Chest pain, patient conscious',
      severity: 'critical',
      location: { type: 'Point', coordinates: INCIDENT, address: '221 Harbor Ave, Bayview' },
      distanceKm: 6,
      status: 'pending',
    });
  }

  /* eslint-disable no-console */
  console.log('\n✅ Seed complete. Demo credentials (password for all: ' + PASSWORD + ')');
  console.log('   Citizen : ' + CITIZEN.email);
  console.log('   Provider: ' + MEDIC.email);
  console.log('   Admin   : ' + ADMIN.email);
  console.log('   Emergency id: ' + emergency._id + ' (type ambulance, pending)');
  console.log('   Provider id : ' + provider._id + '\n');
  /* eslint-enable no-console */

  await mongoose.connection.close();
  process.exit(0);
}

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
