# Doolae ดูแล · HUGCOEUR ทีมฮักเกอร์

**Same Air. Different People. Different Needs.** Team 8, Grok Bot Hackathon Chiang Mai 2026.

A family AI assistant for days when the air turns unhealthy. A grandchild can watch a station near Grandma's home on their own phone, ask an adult to check on her and plan a suitable activity together. Grandma does not need an account or a phone.

## Start the demo

Use Node 24 and npm. The default app runs without credentials.

```sh
npm ci
npm run check
npm run dev
```

Open the [team introduction](http://localhost:5173/#team) and choose **Open demo**. English, Thai and 119% text are available without signing in.

1. Select **Simulated high pollution**. The scenario uses **Thai AQI 134** and **PM2.5 50.0 µg/m³**. The default running advice for a healthy adult is to shorten the outdoor run.
2. Choose **Elderly (60+)** and **Asthma**. Nothing sensitive activates until the consent checkbox is selected. The plan changes to an indoor run and a reminder to follow the person's existing care plan. Open the explanation, citations and read-aloud controls.
3. Open **Alerts** for a family example. The simulation sends no notification. In Live mode a caregiver can opt in, pin a station and receive a device or in-app alert when a fresh reading crosses from below 101 to at least 101. Keep the caregiver tab online. If the browser continues running a hidden tab, opted-in device notifications can still appear. Installed browsers with permission for Periodic Background Sync can also check at a browser-chosen interval. This does not guarantee immediate delivery. The demo sends no remote push, emergency dispatch or automatic family contact.
4. Explore **Care shop** for a sample mask and filter basket. No payments, addresses or orders are collected. **AR walk** offers three illustrated Ang Kaew stops. Finish the preview for a virtual star. A separate 60 m activity is available with a current live Thai AQI of 100 or below. Optional camera and GPS stay on this device. This is a phone prototype, not a verified campus route or headset release. Stars are local to the session. A guardian confirms child routines.
5. Open **Map (3D)** at `#map`. Select Doi Suthep, CMU or Ang Kaew, then drag to orbit or pinch to zoom. Choose **Air quality · 6 stations** at `#air-map` to tap a monitoring pin, explore the basin or view the historical 31 March 2024 hotspot context. **Learn** provides two adaptive questions. **Settings** shows progress, sources, reset and the link to the existing dashboard.

## Walking tour

Open `#vr-th` for Thai or select **VR walk** on the 3D map. The three self-contained, metre-scale scenes have 16 viewpoints. Choose Ang Kaew, CMU or Wat Phra That Doi Suthep to change areas. They use compressed, illustrative layouts with a DEM-derived skyline. The walk neither tracks a real route nor submits exercise data, and it never awards physical activity points.

- On-screen controls include a joystick, drag to look, tap a walkable surface, WASD, left and right arrows to turn, and R to return to the area's start. The guided walk stops at the last viewpoint.
- For a headset, open the HTTPS page in a browser supporting immersive WebXR, select **Enter VR** and use the headset controls. Move with the left stick and turn in 30-degree increments with the right stick. The trigger advances viewpoints and the grip changes scenes. The immersive session requires a supported headset and browser. Controller tests use a simulated session.
- Run `node scripts/build-vr.mjs` after installing dependencies to write a separate offline screen version in `dist/Doolae-VR-Walk.html`. It bundles local geometry, elevation, fonts and code. WebGL 2 is required. No voice recordings are included.

## Sponsor integrations

| Integration | How to use it | Without configuration |
| --- | --- | --- |
| Grok | The server uses `XAI_API_KEY` and optional `XAI_MODEL` at `POST /api/explain`. Grok selects approved preventive explanations and adjustments. The server chooses the profile branch locally. | The UI labels built-in explanations. |
| Exa | Set server-only `EXA_API_KEY`. The endpoint ranks results matching reviewed public health URLs. The basin uses the supplied Exa research. | Curated citations remain clickable. |
| Convex | Use the local steps below for development. Configure `VITE_CONVEX_URL` only after deploying compatible functions to an authorized backend. Guest preferences and progress are synchronized as AES-GCM ciphertext in a separate component. | Display settings, activity and quiz progress stay in the browser. Sensitive selections disappear on reload. |
| MEXTY.ai | Set `VITE_MEXTY_COURSE_URL` to the team's published HTTPS lesson on mexty.ai and rebuild. | The built-in bilingual quiz still works, including offline after the public app shell has been cached. |
| ElevenLabs | Configure server-only `ELEVENLABS_API_KEY` and optional `ELEVENLABS_VOICE_ID`. `POST /api/voice` reads only the approved recommendation. | The browser tries its own speech engine and reports unavailable voices. |
| Vercel | Deploy this directory with the Vite preset, Node 24, `npm run build`, output `dist`, and the Node functions in `api/`. | Vite development and preview also serve the same four handlers locally. |

Never place provider secrets in VITE variables or the repository. Use Vercel's protected environment settings or an ignored .env.local for development. Set per-provider budgets and deployment-level rate limits before large events. The built-in endpoint limits are per warm function instance. Generated Convex bindings are included for clean CI builds.

## Measurement and safety boundaries

- `GET /api/air` reads [Air4Thai](https://air4thai.pcd.go.th/) using verified TLS and five-minute coalescing. Missing intermediate certificates are supplied from the [public Let's Encrypt chain](https://letsencrypt.org/certificates/). The index is the station's overall **Thai AQI**. PM2.5 is a separate mass concentration. Weather is current [Open-Meteo](https://open-meteo.com/) temperature and relative humidity at the public station, including when air is simulated.
- Missing, future or older-than-two-hour live observations suppress guidance. Failed feeds show the **Archived snapshot**, 12 December 2026 at 11:00 ICT, with guidance paused. Other districts stay grey. The archived and scenario data never enter the Garmin or AQICN tables.
- The landmark view uses Three.js and a local elevation grid. It loads only on demand. A prepainted surface, batched buildings and instanced trees keep the view responsive. The vertical relief is exaggerated 1.4×. Landmark placements, models, surrounding vegetation and building heights are illustrative. See [map sources and data credits](public/doi/CREDITS.md). Use the air map for station data.
- The air map uses [MapLibre](https://maplibre.org/), [OpenFreeMap](https://openfreemap.org/), [OpenStreetMap](https://www.openstreetmap.org/copyright) and [Terrarium elevation tiles](https://registry.opendata.aws/terrain-tiles/). Terrain is loaded on demand. A 2D district view is available where WebGL or base tiles are unavailable.
- The supplied station catalog assigns 35t to 5001. Its coordinates fall in 5007 in the supplied simplified polygons. Both source files are unchanged. The city average follows the catalog using 35t and 36t, excluding hill station o24. No readings are inferred for unmonitored districts.
- Follow [Thai Department of Health guidance](https://www.anamai.moph.go.th/th/news-anamai/44896), [WHO risk communication](https://www.who.int/news-room/questions-and-answers/item/air-pollution-personal-interventions-and-risk-communication) and [asthma care plans](https://www.nhs.uk/conditions/asthma/). Preventive education only. Call 1669 for an emergency in Thailand.
- The original Garmin and AQICN dashboard lives at `?view=garmin` with a configured Convex backend. The OAuth return still opens it. Apple Health, WHOOP and Health Connect are roadmap items. No identifiable profile fields or raw chat text enter external AI requests. Coach chat uses an allowlist of Thai and English topics, so unusual requests may require clarification. Use Health to approve new conditions. The original account flow is separate from anonymous guest storage. Use synthetic accounts during judging.

## Team dashboard setup

### Stack

- **Backend**: [Convex](https://docs.convex.dev/) (indexed schema, reactive queries, mutations, actions, HTTP actions, cron jobs, typed `env`)
- **Frontend**: Vite 6 + React 19 + TypeScript
- **Hosting**: `@convex-dev/static-hosting` mounted at `/`, with app HTTP actions under `/api` (`defineApp({ httpPrefix: "/api" })`)
- **AI Agent**: Google Gemini API (`generativelanguage.googleapis.com/v1beta`, default model `gemini-3.5-flash-lite`)
- **Air Quality API**: [AQICN / World Air Quality Index JSON API](https://aqicn.org/api/) (`https://api.waqi.info/feed/...` and `/search/`)
- **Wearable APIs**: Garmin Connect Personal API + Garmin Connect Developer Program OAuth 2.0 PKCE & Webhooks

---

## Local Setup (Step by Step)

### 1. Install dependencies

```bash
npm install
```

### 2. Start the local Convex backend

In Terminal 1:

```bash
CONVEX_AGENT_MODE=anonymous npx convex dev
```

This runs the local Convex backend at `http://127.0.0.1:3210` and HTTP actions at `http://127.0.0.1:3211`.

### 3. Configure Live AQICN & Gemini API Keys

```bash
CONVEX_AGENT_MODE=anonymous npx convex env set AQICN_TOKEN 'your-aqicn-token'
CONVEX_AGENT_MODE=anonymous npx convex env set GEMINI_API_KEY 'your-gemini-api-key'
# Optional model override (defaults to gemini-3.5-flash-lite):
# CONVEX_AGENT_MODE=anonymous npx convex env set GEMINI_MODEL 'gemini-3.5-flash-lite'
```

### 4. Connect your real Garmin Personal API Key

1. Sign in to [Garmin Connect Web → Account Settings](https://connect.garmin.com/modern/settings).
2. Open **Personal API Key** and select **Create Key**.
3. Copy the key immediately (Garmin only displays it once).

You can either:
- **Paste it directly** into the **"Connect your Garmin"** card in the **Garmin & Dev** tab (stored server-side only in `garminPersonalKeys`, never returned by any query), **OR**
- **Set it as a Convex environment variable**:
  ```bash
  npx convex env set GARMIN_PERSONAL_API_KEY 'your-personal-api-key'
  ```

### 5. Start the Vite frontend

In Terminal 2:

```bash
npm run dev
```

Open `http://localhost:5173/?view=garmin`. Complete the 3-step **Create Account** wizard to save your name, age, medical record, medications, and AI precision context, then explore your personalized live Chiang Mai AQI, Gemini AI Coach, WHO PM2.5 Exposure Calculator, and real Garmin metrics.

### 6. Typecheck & Production Build

```bash
npm run typecheck
npm run build
```

---

## Optional legacy Convex static hosting

This command targets the existing Convex app. The Vercel handlers in `api/` need Vercel or the local Vite server.

From a machine logged into Convex:

```bash
npx convex login
npm run deploy
```

`npm run deploy` runs `npx @convex-dev/static-hosting deploy`, building `dist/`, deploying `convex/`, and uploading static frontend assets to Convex storage at `https://<deployment>.convex.site/` alongside HTTP actions at `https://<deployment>.convex.site/api/...`.

---

## Convex Environment Variables

Set per deployment via the Convex Dashboard or CLI (`npx convex env set NAME 'value'`):

| Variable | When Needed | Purpose |
| --- | --- | --- |
| `AQICN_TOKEN` | Required for live AQI | Free API token from [aqicn.org/data-platform/token](https://aqicn.org/data-platform/token/). Enables live station feeds, forecasts, and local station search (no demo fallback). |
| `GEMINI_API_KEY` | Required for AI Coach | Google AI Studio / Gemini API key powering the tool-calling AI Coach and EN/TH Daily Briefings. |
| `GEMINI_MODEL` | Optional | Gemini model override (defaults to `gemini-3.5-flash-lite`). |
| `GARMIN_PERSONAL_API_KEY` | Optional (Personal API) | Server-side Garmin Connect Personal API key for one-click Personal API connection. Alternatively, users can submit their own key via the UI (stored server-side only). |
| `GARMIN_PERSONAL_API_BASE_URL` | Optional | Override base URL for Garmin Personal API (defaults to `https://personal.connectapi.garmin.com`). |
| `GARMIN_CLIENT_ID` | Production multi-user OAuth | Garmin OAuth 2.0 Client ID (legacy `GARMIN_CONSUMER_KEY` alias also supported). |
| `GARMIN_CLIENT_SECRET` | Production multi-user OAuth | Garmin OAuth 2.0 Client Secret (legacy `GARMIN_CONSUMER_SECRET` alias also supported). Stored server-side only. |
| `GARMIN_WEBHOOK_TOKEN` | Recommended in prod | Shared secret verified on incoming Garmin webhook calls via `?token=<value>` query parameter or `X-Garmin-Webhook-Token` header. |
| `APP_URL` | Optional | Fallback frontend URL to redirect to after OAuth callback. |

---

## Garmin Personal API Endpoints Used

All requests run strictly server-side from Convex actions (`convex/garmin.ts`):

- **Token exchange (API Key → 24h JWT Bearer token)**: `POST /personalapitoken-service/personal-api/personal-api-key/token` (`Authorization: ApiKey <key>`, returns plain-text JWT; auto-refreshed when `< 1 hour` remains or on HTTP `401`)
- **Account verification**: `GET /userprofile-service/userprofile/settings`
- **Daily summaries V2** (steps, calories, resting/min/max HR, stress, Body Battery, respiration, SpO2): `GET /usersummary-service/v2/dailysummaries?startDate={YYYY-MM-DD}&endDate={YYYY-MM-DD}`
- **HRV daily summaries**: `GET /hrv-service/hrv/daily/{startDate}/{endDate}`
- **Sleep summaries**: `GET /sleep-service/sleep/dailySleepSummariesByDate?startDate={startDate}&endDate={endDate}` + `GET /sleep-service/sleep/dailySleep?date={today}`
- **SpO2 acclimation fallback**: `GET /wellness-service/wellness/daily/spo2acclimation/{YYYY-MM-DD}`

---

## Garmin Developer Portal Configuration (Multi-User OAuth 2.0 + Webhooks)

Replace `<deployment>` with your Convex deployment slug using the `.convex.site` host (not `.convex.cloud`).

### OAuth 2.0 PKCE App Settings

- **Authorization URL**: `https://connect.garmin.com/oauth2Confirm` (`code_challenge_method=S256`)
- **Token / Refresh URL**: `https://diauth.garmin.com/di-oauth2-service/oauth/token`
- **OAuth Redirect URI**: `https://<deployment>.convex.site/api/garmin/oauth/callback`
- **OAuth Start URL**: `https://<deployment>.convex.site/api/garmin/oauth/start?userId=<userId>&returnTo=<frontendUrl>`

### Health API Webhook Endpoints (`https://apis.garmin.com/tools/endpoints`)

Append `?token=<GARMIN_WEBHOOK_TOKEN>` when `GARMIN_WEBHOOK_TOKEN` is set:

- **Unified Webhook URL**: `https://<deployment>.convex.site/api/garmin/webhooks`
- **Explicit Aliases**: `/api/garmin/webhooks/push`, `/api/garmin/webhooks/ping`, `/api/garmin/webhooks/deregistration`, and per-summary prefix routes (`/dailies`, `/hrv`, `/stressDetails`, `/pulseOx`, `/respiration`, `/sleeps`)
- **Health check (`GET`)**: `https://<deployment>.convex.site/api/garmin/webhooks/health`
