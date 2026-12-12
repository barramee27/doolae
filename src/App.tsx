import { useState } from "react";
import { useAction, useQuery } from "convex/react";
import {
  Activity,
  Bot,
  Flame,
  LayoutDashboard,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Watch,
  Wrench,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import { getOrCreateUserId, resetAnonymousUserId } from "./lib/userId";
import { HeroStatusBanner } from "./components/HeroStatusBanner";
import { AiBriefingCard } from "./components/AiBriefingCard";
import { AiCoachPanel } from "./components/AiCoachPanel";
import { HealthProfileAndExposurePanel } from "./components/HealthProfileAndExposurePanel";
import { GarminOnboardingStep } from "./components/GarminOnboardingStep";
import { GarminMetricsPanel } from "./components/GarminMetricsPanel";
import { UserContextAndAqiPanel } from "./components/UserContextAndAqiPanel";
import { WebhookLogPanel } from "./components/WebhookLogPanel";

type AppTab = "overview" | "coach" | "health" | "developer";

export default function App() {
  const [userId, setUserId] = useState<string>(() => getOrCreateUserId());
  const [activeTab, setActiveTab] = useState<AppTab>("overview");
  const [demoBusy, setDemoBusy] = useState<string | null>(null);

  const config = useQuery(api.garminData.getIntegrationConfig);
  const dashboard = useQuery(api.garminData.getGarminDashboard, { userId });
  const aqiData = useQuery(api.airQuality.getPersonalizedAdvisory, { userId });
  const agentState = useQuery(api.aiAgent.getAgentState, { userId });

  const connectDemoAndSeed = useAction(api.garmin.connectDemoAndSeed);
  const simulateDemoWebhookSync = useAction(api.garmin.simulateDemoWebhookSync);

  const handleNewBrowserIdentity = () => {
    setUserId(resetAnonymousUserId());
  };

  const handleQuickDemoAction = async (
    actionType: "connect" | "normal_sync" | "smoke_strain",
  ) => {
    setDemoBusy(actionType);
    try {
      if (actionType === "connect") {
        await connectDemoAndSeed({ userId });
      } else {
        await simulateDemoWebhookSync({ userId, scenario: actionType });
      }
    } finally {
      setDemoBusy(null);
    }
  };

  const isConnected = dashboard?.connection?.status === "connected";
  const isDemoMode = config?.mode === "demo";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">d</div>
          <div>
            <h1 className="brand-title">doolae</h1>
            <p className="brand-sub">
              Personal Air-Quality AI Assistant · Garmin + AQICN + Gemini
            </p>
          </div>
        </div>

        <div className="topbar-meta">
          <span
            className={`pill ${config?.aqicnConfigured ? "pill-good" : "pill-info"}`}
          >
            {config?.aqicnConfigured ? "AQICN Live" : "AQICN Demo"}
          </span>
          <span
            className={`pill ${config?.geminiConfigured ? "pill-good" : "pill-warn"}`}
          >
            <Sparkles size={12} />
            {config?.geminiConfigured ? "Gemini AI Ready" : "Gemini Unset"}
          </span>
          <span
            className={`pill ${isConnected ? "pill-good" : "pill-info"}`}
          >
            <Watch size={12} />
            {isConnected
              ? `Garmin ${dashboard?.connection?.mode === "live" ? "Live" : "Demo"}`
              : "Garmin Offline"}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleNewBrowserIdentity}
            title={`Current ID: ${userId} — click to reset`}
          >
            <RotateCcw size={13} />
            New ID
          </button>
        </div>
      </header>

      {/* Primary Navigation Tabs */}
      <nav className="tab-bar" aria-label="Main navigation">
        <button
          type="button"
          className={`tab-btn ${activeTab === "overview" ? "tab-btn-active" : ""}`}
          onClick={() => setActiveTab("overview")}
        >
          <LayoutDashboard size={15} />
          Overview
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "coach" ? "tab-btn-active" : ""}`}
          onClick={() => setActiveTab("coach")}
        >
          <Bot size={15} />
          AI Coach
          {agentState && agentState.messages.length > 0 && (
            <span className="tab-count">{agentState.messages.length}</span>
          )}
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "health" ? "tab-btn-active" : ""}`}
          onClick={() => setActiveTab("health")}
        >
          <Activity size={15} />
          Health &amp; Exposure
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "developer" ? "tab-btn-active" : ""}`}
          onClick={() => setActiveTab("developer")}
        >
          <Wrench size={15} />
          Garmin &amp; Dev
        </button>
      </nav>

      {/* Compact Demo Scenario Switcher (available across all tabs in Demo Mode) */}
      {isDemoMode && (
        <div className="demo-strip">
          <div className="demo-strip-label">
            <Watch size={14} color="#0f766e" />
            <span>
              <strong>Garmin Demo Simulator:</strong>{" "}
              {isConnected
                ? "Switch wearable physiology via real webhook pushes:"
                : "Seed 5 days of realistic Chiang Mai Garmin biometrics:"}
            </span>
          </div>
          <div className="btn-row">
            {!isConnected ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={demoBusy !== null}
                onClick={() => void handleQuickDemoAction("connect")}
              >
                <Watch size={14} />
                {demoBusy === "connect"
                  ? "Connecting..."
                  : "Connect Demo Garmin"}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={demoBusy !== null}
                  onClick={() => void handleQuickDemoAction("normal_sync")}
                >
                  <RefreshCw size={13} />
                  {demoBusy === "normal_sync" ? "Syncing..." : "Recovered Day"}
                </button>
                <button
                  type="button"
                  className="btn btn-warn btn-sm"
                  disabled={demoBusy !== null}
                  onClick={() => void handleQuickDemoAction("smoke_strain")}
                >
                  <Flame size={13} />
                  {demoBusy === "smoke_strain"
                    ? "Pushing..."
                    : "Chiang Mai Haze Strain"}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <main className="stack">
        {activeTab === "overview" && (
          <>
            <HeroStatusBanner
              aqiData={aqiData}
              onOpenCoach={() => setActiveTab("coach")}
              onOpenGarmin={() => setActiveTab("developer")}
            />

            <AiBriefingCard
              userId={userId}
              geminiConfigured={Boolean(agentState?.geminiConfigured)}
              briefing={agentState?.latestBriefing}
            />

            <UserContextAndAqiPanel userId={userId} />
          </>
        )}

        {activeTab === "coach" && <AiCoachPanel userId={userId} />}

        {activeTab === "health" && (
          <>
            {dashboard && (
              <GarminMetricsPanel
                connectionStatus={dashboard.connection?.status}
                latest={dashboard.latest}
                history={dashboard.history}
                userContext={dashboard.userContext}
              />
            )}
            <HealthProfileAndExposurePanel userId={userId} />
          </>
        )}

        {activeTab === "developer" && (
          <>
            <GarminOnboardingStep
              userId={userId}
              config={config}
              connection={dashboard?.connection}
            />

            <UserContextAndAqiPanel userId={userId} showRawContext />

            <WebhookLogPanel
              events={dashboard?.webhookEvents ?? []}
              config={config}
            />
          </>
        )}
      </main>
    </div>
  );
}
