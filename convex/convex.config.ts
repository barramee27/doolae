import { defineApp } from "convex/server";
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
    // Air-Quality Shopping & Auto-Purchase Agent providers
    SERPAPI_API_KEY: v.optional(v.string()),
    SERPER_API_KEY: v.optional(v.string()),
    RAINFOREST_API_KEY: v.optional(v.string()),
    SHOPPING_CUSTOM_CATALOG_URL: v.optional(v.string()),
    SHOPPING_CUSTOM_CATALOG_TOKEN: v.optional(v.string()),
    PURCHASE_EXECUTOR_WEBHOOK_URL: v.optional(v.string()),
    PURCHASE_EXECUTOR_API_KEY: v.optional(v.string()),
    PURCHASE_WEBHOOK_SECRET: v.optional(v.string()),
    ZINC_API_KEY: v.optional(v.string()),
    ZINC_RETAILER_CREDENTIALS_JSON: v.optional(v.string()),
  },
});

app.use(staticHosting, { httpPrefix: "/" });

export default app;
