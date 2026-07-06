# RapidResQ — Backend

Production-ready REST + real-time backend for **RapidResQ**, an emergency response platform that connects citizens with the nearest ambulance, fire unit, or disaster team in real time.

## Tech Stack

| Concern | Technology |
|---|---|
| Runtime | Node.js (>=18) |
| Framework | Express.js |
| Database | MongoDB + Mongoose |
| Auth | JWT + bcrypt |
| Real-time | Socket.IO |
| Uploads | Multer + Cloudinary |
| Maps / ETA | Google Maps API (Distance Matrix + Geocoding) |
| Email / SMS | Nodemailer + pluggable SMS provider |
| Validation | express-validator |

> Note: `bcryptjs` (pure-JS drop-in for `bcrypt`) is used to avoid native build issues on Windows. The API is identical.

## Architecture (MVC)

```
config/       DB, Cloudinary, Socket.IO setup
models/       Mongoose schemas (data layer)
controllers/  request handlers (business logic)
services/     reusable domain logic (location, recommendation, notifications)
routes/       HTTP route definitions + validation
middleware/   auth, upload, validation, error handling
utils/        pure helpers (distance, OTP, image upload)
app.js        Express app assembly
server.js     boot: DB + HTTP + Socket.IO
```

## Getting Started

```bash
cd backend
cp .env.example .env      # fill in your secrets
npm install
npm run dev               # nodemon, or `npm start`
```

MongoDB must be running locally (or set `MONGO_URI` to Atlas). The server boots on `http://localhost:5000`.

Health check: `GET /api/health`

## API Reference

All protected routes require `Authorization: Bearer <token>`.

### Auth — `/api/auth`
| Method | Path | Description |
|---|---|---|
| POST | `/register` | Register (sends OTP) |
| POST | `/verify-otp` | Verify OTP, activate account |
| POST | `/resend-otp` | Resend verification OTP |
| POST | `/login` | Login, returns JWT |
| POST | `/forgot-password` | Email a reset code |
| POST | `/reset-password` | Reset password with code |
| PUT | `/change-password` | Change password (auth) |
| GET | `/me` | Current user profile |

### Emergency — `/api/emergency`
| Method | Path | Description |
|---|---|---|
| POST | `/` | Create request (multipart `images[]`) |
| GET | `/nearby` | Nearby responders |
| POST | `/recommend/ambulance` | Best ambulance (ranked) |
| POST | `/recommend/fire` | Best fire unit (ranked) |
| POST | `/recommend/disaster` | Best disaster team (ranked) |
| GET | `/history` | Caller's request history |
| PUT | `/:id/cancel` | Cancel a request |
| GET | `/:id` | Get one request |

### Provider — `/api/provider`
| Method | Path | Description |
|---|---|---|
| POST | `/register` | Become a Life Saver |
| POST | `/documents` | Upload KYC docs (multipart `documents[]`) |
| POST | `/vehicle` | Register ambulance/fire unit |
| PUT | `/equipment/:vehicleId` | Update equipment |
| GET | `/verification-status` | Check verification |
| PUT | `/availability` | Online/offline toggle |
| GET | `/requests` | Assigned requests |
| PUT | `/requests/:id/accept` | Accept |
| PUT | `/requests/:id/reject` | Reject |
| PUT | `/requests/:id/complete` | Complete |

### Ambulances — `/api/ambulances` · Fire units — `/api/fire-units`
| Method | Path | Description |
|---|---|---|
| GET | `/` | List |
| GET | `/:id` | Get one |
| PUT | `/:id/location` | Update GPS (provider) |
| PUT | `/:id/status` | Update status (provider) |

### Tracking — `/api/tracking`
| Method | Path | Description |
|---|---|---|
| POST | `/:emergencyId/location` | Push live GPS (provider) |
| GET | `/:emergencyId/current` | Latest responder location |
| GET | `/distance` | Distance between 2 points |
| GET | `/eta` | ETA between 2 points |
| GET | `/live-map` | Active-emergency snapshot (admin) |

### Notifications — `/api/notifications`
| Method | Path | Description |
|---|---|---|
| GET | `/` | List |
| GET | `/unread-count` | Unread badge |
| PUT | `/:id/read` | Mark read |
| PUT | `/read-all` | Mark all read |
| POST | `/send` | Dispatch (admin) |

### Admin — `/api/admin`
| Method | Path | Description |
|---|---|---|
| GET | `/providers` | List providers |
| PUT | `/providers/:id/verify` | Verify/reject provider |
| PUT | `/ambulances/:id/approve` | Approve ambulance |
| PUT | `/fire-units/:id/approve` | Approve fire unit |
| GET | `/users` | List/search users |
| PUT | `/users/:id` | Update user |
| DELETE | `/users/:id` | Delete user |
| GET | `/dashboard` | Analytics |
| GET | `/reports` | Reports (date range) |
| GET | `/payments/dashboard` | Revenue + status counts |
| GET | `/payments/report` | Transaction report (`?format=csv` to export) |

### Payments — `/api/payment`

Secure payment flow integrated with the emergency booking lifecycle.
Amounts are computed **server-side** (`utils/estimate.js`); the client
never sends a price. Gateway: **Razorpay** — runs in **mock mode** when
`RAZORPAY_KEY_ID` is blank (deterministic fake orders/signatures, no
network), so the whole flow works locally without credentials.

| Method | Path | Description |
|---|---|---|
| POST | `/create-order` | Create a gateway order (Pay Now) `{ emergencyId, categoryId?, severity?, distanceKm? }` |
| POST | `/verify` | Verify signature, invoice, auto-confirm emergency `{ paymentId, razorpayPaymentId, razorpaySignature, method }` |
| POST | `/pay-after-service` | Confirm emergency now, collect payment later `{ emergencyId }` |
| POST | `/mock-pay` | **Dev/mock only** — mint a signed test payment for an order `{ paymentId, method }` |
| POST | `/webhook` | Razorpay events (raw-body HMAC verified; registered in `app.js`) |
| GET | `/history` | Caller's payment history |
| GET | `/invoice/:id` | Invoice PDF URL for a paid payment |

Provider side (in `/api/provider`):

| Method | Path | Description |
|---|---|---|
| PUT | `/requests/:id/complete` | Complete service → raises final bill + UPI QR for pay-after |
| PUT | `/requests/:id/payment-received` | Mark a pay-after payment received → invoice |

**Payment status lifecycle:** `created → paid` (pay-now) · `pending → paid`
(pay-after) · `→ failed` · `paid → refunded`. See `models/Payment.js`.

### Demo seed data

```bash
npm run seed   # verified citizen/provider/admin + a pending emergency
```

Prints known credentials (all password `Passw0rd!`). The front-end
prototype logs in as the demo citizen to obtain a real JWT and exercise
the live payment endpoints.

## Real-Time (Socket.IO)

Connect with the JWT in the handshake:

```js
const socket = io('http://localhost:5000', { auth: { token: JWT } });

socket.emit('tracking:join', { emergencyId });     // start watching
socket.on('location:changed', (p) => { /* p.lat, p.lng, p.etaMinutes */ });
socket.on('emergency:accepted', (p) => {});
socket.on('emergency:completed', (p) => {});
socket.on('notification', (n) => {});               // personal push

// Responder streaming position:
socket.emit('location:update', { emergencyId, lat, lng });
```

Rooms: `emergency:<id>` (per request), `user:<id>` (personal), `admins` (live map).

## Notes for Production
- Set strong `JWT_SECRET`, real Cloudinary/Maps/SMTP credentials.
- Put the app behind HTTPS and a process manager (PM2 / container).
- Add rate limiting and helmet for hardening (left out to keep the stack to the requested list).
- Plug a real SMS provider into `services/notificationService.js` (`sendSMS`).
