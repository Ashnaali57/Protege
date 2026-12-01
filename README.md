# PROTÉGÉ — Know the Safety Before You Rent

**Student Housing Safety, Transparency, and Protection Platform (Satya Niketan & Delhi Pilot)**

Built directly from the project presentation **PROTÉGÉ – The Answer to Satya Niketan** (`PROTÉGÉ_BluebellsSchoolInternational_Kailash.pptx`), implementing the 5 human-first protection layers:

1. **SAFETY – Verification Layer**: Landlords upload Fire NOC (DFS), Structural Stability Certificate, Sanctioned Building Plan, Electricity Proof, and Water Supply Documentation. An automated Computer Vision / Document Format Pre-Check flags suspicious files, while **human verifiers** make every final verification decision. Unverified PGs are never shown as officially safe.
2. **FAIRNESS – Deposit Protection Layer**: Tracks rental agreements and security deposits with a transparent **3-party release approval workflow** (`1. Student`, `2. Landlord`, `3. Student Union / Legal Cell Representative`) and timestamped transaction history. *(Transparent tracking & approval prototype — does not hold live bank funds in escrow.)*
3. **VOICE – Transparent Review Layer**: Only students verified via institutional email (`.edu` / `.ac.in` / `.edu.in`) or past/current lease proof can publish reviews. Prevents duplicate reviews, supports reporting, and provides admin moderation.
4. **CARE – Crisis Alert Layer**: Offline-cached Delhi emergency lines (`112`, `102`, `101`, `1091`), device-persisted trusted contacts for dead-zone basements, GPS-enabled SOS alert dispatch with confirmed server delivery status, and offline SOS queuing/retry.
5. **SUSTAINABILITY & HYGIENE – Eco-Health Layer**: Monthly DJB water bills, BSES/TPDDL electricity bills, Eco-compliance walkthrough videos, weekly student hygiene polls, automated Eco-Health scoring, and sustainability audit logs.

---

## Project Structure

- `backend/` — Node.js, Express, Prisma ORM, SQLite (`prisma/dev.db`), JWT auth, RBAC middleware, Multer fiale uploads, Sharp CV document pre-check, automated test suite (`tests/api.test.js`).
- `mobile/` — React Native (Expo + TypeScript) mobile & web application with role-based dashboards (`STUDENT`, `LANDLORD`, `ADMIN`).

---

## Setup & Installation

### 1. Backend Setup

```bash
cd backend
cp .env.example .env   # Edit JWT_SECRET for production
npm install
npx prisma generate
npx prisma db push
node prisma/seed.js    # Seeds Satya Niketan pilot PGs, docs, deposit, reviews & demo users
npm run dev            # Starts API on http://localhost:4000
```

### 2. Mobile / Web Frontend Setup

```bash
cd mobile
npm install
npx expo start         # Press 'w' for Web, 'a' for Android Emulator, or scan QR in Expo Go
```

> **Note for physical phones on Wi-Fi**: On the Login screen (or Profile Settings), expand **Configure Backend Server URL** and set it to `http://<YOUR-PC-LAN-IP>:4000`. Android Emulator defaults to `http://10.0.2.2:4000`, and Web/iOS Simulator default to `http://localhost:4000`.

---

## Permanent Cloud Hosting (Zero-Setup Demo / Scan QR & Run)

To avoid starting the backend or typing a Backend URL before every demo:

1. **Host the Backend + Web App (1-Click Render Blueprint)**:
   - Push this folder to a GitHub repository (`render.yaml` is already included at the root).
   - On [Render.com](https://render.com), click **New + → Blueprint**, connect the repo, and deploy.
   - Render builds both `backend/` and `mobile/dist/`, runs `npm run start:prod` (auto-syncing and seeding the database), and gives you a permanent HTTPS URL such as `https://protege-app.onrender.com`.
   - *(Note: Free-tier Render containers spin down after 15 min idle and auto-reseed on wake; attach a Render Disk or PostgreSQL `DATABASE_URL` to keep newly created demo records across restarts.)*
2. **Lock the Mobile App to Your Hosted URL**:
   - Create `mobile/.env` from `mobile/.env.example`:
     ```env
     EXPO_PUBLIC_API_URL=https://protege-app.onrender.com
     ```
3. **Demo Options**:
   - **Browser**: Open `https://protege-app.onrender.com` directly — both Web UI and API are served from the same URL.
   - **QR Code (Expo Go)**: Run `npx expo start` (or publish an `eas update` channel with `mobile/eas.json`) — any phone scanning the QR automatically connects to `EXPO_PUBLIC_API_URL` without entering any URL.
   - **Standalone Android APK**: Run `npx eas build -p android --profile preview` to install PROTÉGÉ directly on Android phones.

---

## Seeded Demo Accounts (Password: `Protege@2026`)

| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **Student** | `student@du.ac.in` | Discover & compare PGs, inspect safety papers, track 3-party deposits, submit verified reviews, vote in hygiene polls, report issues, trigger SOS |
| **PG Landlord** | `landlord@protege.in` | Create PG listings & rooms, upload Fire/Structural/Utility documents, submit eco bills & walkthrough videos, respond to complaints, approve deposit releases |
| **Verifier / Legal Cell (Admin)** | `verifier@protege.in` | Review AI-flagged documents, approve/reject clearances, sign off 3rd-party deposit releases, escalate/resolve complaints & SOS alerts, moderate reviews, inspect audit logs |

---

## Safety Compliance Score Formula (0–100)

- **Delhi Fire Services (DFS) NOC**: `30` pts (unexpired, human-verified)
- **Structural Stability Certificate**: `25` pts (unexpired, human-verified)
- **MCD/DDA Sanctioned Building Plan**: `15` pts (unexpired, human-verified)
- **Electricity Safety Proof (BSES/TPDDL)**: `15` pts (unexpired, human-verified)
- **Water Supply Documentation (DJB)**: `15` pts (unexpired, human-verified)

**Officially Safe Rule**: A PG is marked `VERIFIED` (`isOfficiallySafe = true`) **only** when `FIRE_NOC`, `STRUCTURAL_STABILITY`, and at least one utility (`ELECTRICITY_CONNECTION` or `WATER_SUPPLY_DOC`) are human-verified and unexpired, and `totalScore >= 70`.

---

## Features Requiring External Services or Hardware Support

1. **Live Payment / Escrow Banking**: Current deposit protection is a transparent 3-party tracking and sign-off prototype. Real money escrow requires an RBI-licensed escrow/nodal payment gateway partner.
2. **BLE Multi-Hop Mesh Networking (Care Layer)**: True zero-signal phone-to-phone Bluetooth Low Energy mesh relaying requires native iOS/Android BLE peripheral/central builds (`expo-dev-client` + native BLE mesh library) and physical devices with Bluetooth enabled. Web and Expo Go run the offline contact cache and queued-SOS retry prototype.
3. **SMS / WhatsApp Carrier Dispatch**: SOS alerts are confirmed on the PROTÉGÉ server and trigger in-app admin/landlord notifications; automated SMS dispatch to parents requires Twilio / MSG91 / AWS SNS API keys.
4. **Cloud OCR / Government Registry APIs**: Local CV pre-checks inspect PDF headers, image resolution, contrast, EXIF/editor signatures, and Delhi authority reference formats. Direct real-time verification against DFS/MCD/DJB portals requires official government API access.
5. **MCD Property Tax Rebates**: PROTÉGÉ computes Eco-Health scores and Green Badge eligibility, while actual tax rebates require official Municipal Corporation of Delhi approval.
