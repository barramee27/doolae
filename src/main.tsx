import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import ChiangMai from "./chiangmai/ChiangMai";

const url = new URL(window.location.href);
const callback = url.searchParams.has("garmin_status");
const garmin = callback || url.searchParams.get("view") === "garmin" || url.hash === "#garmin";
if (callback) {
  url.searchParams.set("view", "garmin");
  window.history.replaceState({}, "", url);
}

const Garmin = lazy(async () => {
  await import("./index.css");
  return import("./App");
});
const convexUrl = import.meta.env.VITE_CONVEX_URL;
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;
const root = document.getElementById("root");
if (!root) throw new Error("App container missing");

createRoot(root).render(
  <StrictMode>
    {garmin && convex ? (
      <ConvexProvider client={convex}>
        <Suspense fallback={<p>Loading Garmin Health…</p>}>
          <a href={url.pathname} style={{ display: "block", padding: "12px 20px", color: "#0f766e" }}>
            ← Doolae · Chiang Mai · Thai AQI
          </a>
          <Garmin />
        </Suspense>
      </ConvexProvider>
    ) : (
      <ChiangMai client={convex} garminRequested={garmin} />
    )}
  </StrictMode>,
);
