import { defineApp } from "convex/server";
import guestPrefs from "./components/guestPrefs/convex.config.js";
import staticHosting from "@convex-dev/static-hosting/convex.config";
import { v } from "convex/values";

// App HTTP routes (convex/http.ts) live under /api so static hosting owns /.
const app = defineApp({
  httpPrefix: "/api",
  env: {
    GARMIN_CLIENT_ID: v.optional(v.string()),
    GARMIN_CLIENT_SECRET: v.optional(v.string()),
    // Legacy Garmin portal names accepted as fallback aliases for Client ID / Secret.
    GARMIN_CONSUMER_KEY: v.optional(v.string()),
    GARMIN_CONSUMER_SECRET: v.optional(v.string()),
    GARMIN_WEBHOOK_TOKEN: v.optional(v.string()),
    GARMIN_PERSONAL_API_KEY: v.optional(v.string()),
    GARMIN_PERSONAL_API_BASE_URL: v.optional(v.string()),
    APP_URL: v.optional(v.string()),
    AQICN_TOKEN: v.optional(v.string()),
    GEMINI_API_KEY: v.optional(v.string()),
    GEMINI_MODEL: v.optional(v.string()),
  },
});

app.use(guestPrefs);
app.use(staticHosting, { httpPrefix: "/" });

export default app;
