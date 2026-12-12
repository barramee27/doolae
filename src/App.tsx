import { useState } from "react";
import { useQuery } from "convex/react";
import { RotateCcw } from "lucide-react";
import { api } from "../convex/_generated/api";
import { getOrCreateUserId, resetAnonymousUserId } from "./lib/userId";
import { GarminOnboardingStep } from "./components/GarminOnboardingStep";
import { GarminMetricsPanel } from "./components/GarminMetricsPanel";
import { UserContextAndAqiPanel } from "./components/UserContextAndAqiPanel";
import { WebhookLogPanel } from "./components/WebhookLogPanel";

export default function App() {
  const [userId, setUserId] = useState<string>(() => getOrCreateUserId());

  const config = useQuery(api.garminData.getIntegrationConfig);
  const dashboard = useQuery(api.garminData.getGarminDashboard, { userId });

  const handleNewBrowserIdentity = () => {
    setUserId(resetAnonymousUserId());
  };

  const connectionModeLabel =
    dashboard?.connection?.status === "connected"
      ? dashboard.connection.mode === "oauth"
        ? "Garmin OAuth 2.0 Live"
        : "Garmin Personal API Live"
      : config?.oauthConfigured
        ? "Garmin OAuth + Personal API"
        : "Garmin Personal API Ready";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">d</div>
          <div>
            <h1 className="brand-title">doolae</h1>
            <p className="brand-sub">
              Garmin Health Integration &amp; Personalized Air-Quality Context
            </p>
          </div>
        </div>

        <div className="topbar-meta">
          <span
            className={`pill ${
              dashboard?.connection?.status === "connected"
                ? "pill-good"
                : "pill-info"
            }`}
          >
            {connectionModeLabel}
          </span>
          <span className="pill mono" title="Per-browser anonymous user id">
            {userId}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleNewBrowserIdentity}
            title="Start fresh with a new anonymous user ID"
          >
            <RotateCcw size={13} />
            New ID
          </button>
        </div>
      </header>

      <main className="stack">
        <GarminOnboardingStep
          userId={userId}
          config={config}
          connection={dashboard?.connection}
        />

        {dashboard && (
          <GarminMetricsPanel
            connectionStatus={dashboard.connection?.status}
            latest={dashboard.latest}
            history={dashboard.history}
            userContext={dashboard.userContext}
          />
        )}

        <UserContextAndAqiPanel userId={userId} />

        <WebhookLogPanel
          events={dashboard?.webhookEvents ?? []}
          config={config}
        />
      </main>
    </div>
  );
}
