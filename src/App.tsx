import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import {
  Activity,
  Bot,
  Glasses,
  LayoutDashboard,
  RotateCcw,
  Sparkles,
  UserCheck,
  UserPlus,
  Watch,
  Wrench,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import {
  getOrCreateUserId,
  resetAnonymousUserId,
  setStoredUserId,
} from "./lib/userId";
import { HeroStatusBanner } from "./components/HeroStatusBanner";
import { AiBriefingCard } from "./components/AiBriefingCard";
import { AiCoachPanel } from "./components/AiCoachPanel";
import { HealthProfileAndExposurePanel } from "./components/HealthProfileAndExposurePanel";
import { GarminOnboardingStep } from "./components/GarminOnboardingStep";
import { GarminMetricsPanel } from "./components/GarminMetricsPanel";
import { UserContextAndAqiPanel } from "./components/UserContextAndAqiPanel";
import { WebhookLogPanel } from "./components/WebhookLogPanel";
import { AccountSetupModal } from "./components/AccountSetupModal";
import { VrWalkPage } from "./components/VrWalkPage";

type AppTab = "overview" | "coach" | "health" | "vr" | "developer";

const BASE_PATH = import.meta.env.BASE_URL.endsWith("/")
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

function isVrWalkLocation(): boolean {
  const pathname = window.location.pathname.replace(/\/+$/, "");
  const vrPath = `${BASE_PATH}vr-walk`.replace(/\/+$/, "");
  return pathname === vrPath || window.location.hash === "#vr-walk";
}

export default function App() {
  const [userId, setUserId] = useState<string>(() => getOrCreateUserId());
  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    isVrWalkLocation() ? "vr" : "overview",
  );
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const handleSelectTab = (nextTab: AppTab) => {
    setActiveTab(nextTab);
    try {
      const search = window.location.search;
      if (nextTab === "vr") {
        if (!isVrWalkLocation()) {
          window.history.pushState({}, "", `${BASE_PATH}vr-walk${search}`);
        }
      } else if (isVrWalkLocation()) {
        window.history.pushState({}, "", `${BASE_PATH}${search}`);
      }
    } catch {
      // ignore history errors in restricted contexts
    }
  };

  useEffect(() => {
    const onPopState = () => {
      setActiveTab((current) => {
        if (isVrWalkLocation()) return "vr";
        return current === "vr" ? "overview" : current;
      });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const config = useQuery(api.garminData.getIntegrationConfig);
  const dashboard = useQuery(api.garminData.getGarminDashboard, { userId });
  const aqiData = useQuery(api.airQuality.getPersonalizedAdvisory, { userId });
  const agentState = useQuery(api.aiAgent.getAgentState, { userId });
  const profileData = useQuery(api.profile.getProfileAndSymptoms, { userId });

  // Prompt first-time visitors to create their personal health account (dismissible per session)
  useEffect(() => {
    if (!profileData) return;
    if (profileData.onboardingCompleted) return;
    try {
      const dismissedKey = `doolae_onboarding_dismissed_${userId}`;
      if (!window.sessionStorage.getItem(dismissedKey)) {
        setAccountModalOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [profileData, userId]);

  const handleCloseAccountModal = () => {
    setAccountModalOpen(false);
    try {
      window.sessionStorage.setItem(
        `doolae_onboarding_dismissed_${userId}`,
        "1",
      );
    } catch {
      // ignore
    }
  };

  const handleSwitchAccount = (nextUserId: string) => {
    const saved = setStoredUserId(nextUserId);
    setUserId(saved);
  };

  const handleNewBrowserIdentity = () => {
    const freshId = resetAnonymousUserId();
    setUserId(freshId);
  };

  const isConnected = dashboard?.connection?.status === "connected";
  const connectionModeLabel = isConnected
    ? dashboard?.connection?.mode === "oauth"
      ? "Garmin OAuth 2.0 Live"
      : "Garmin Personal API Live"
    : config?.oauthConfigured
      ? "Garmin OAuth + Personal API"
      : "Garmin Personal API Ready";

  const profile = profileData?.profile;
  const hasAccount = Boolean(
    profileData?.onboardingCompleted || profile?.displayName,
  );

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
            className={`pill ${config?.aqicnConfigured ? "pill-good" : "pill-warn"}`}
          >
            {config?.aqicnConfigured ? "AQICN Live" : "AQICN Unset"}
          </span>
          <span
            className={`pill ${config?.geminiConfigured ? "pill-good" : "pill-warn"}`}
          >
            <Sparkles size={12} />
            {config?.geminiConfigured ? "Gemini AI Ready" : "Gemini Unset"}
          </span>
          <span className={`pill ${isConnected ? "pill-good" : "pill-info"}`}>
            <Watch size={12} />
            {connectionModeLabel}
          </span>

          <button
            type="button"
            className={`btn btn-sm ${hasAccount ? "btn-account-active" : "btn-primary"}`}
            onClick={() => setAccountModalOpen(true)}
            title="Create or edit your personal health account, medical record & AI context"
          >
            {hasAccount ? (
              <>
                <UserCheck size={13} />
                {profile?.displayName ?? "My Account"}
                {profile?.age ? ` · ${profile.age}y` : ""}
              </>
            ) : (
              <>
                <UserPlus size={13} />
                Create Account
              </>
            )}
          </button>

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
          onClick={() => handleSelectTab("overview")}
        >
          <LayoutDashboard size={15} />
          Overview
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "coach" ? "tab-btn-active" : ""}`}
          onClick={() => handleSelectTab("coach")}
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
          onClick={() => handleSelectTab("health")}
        >
          <Activity size={15} />
          Health &amp; Exposure
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "vr" ? "tab-btn-active" : ""}`}
          onClick={() => handleSelectTab("vr")}
        >
          <Glasses size={15} />
          VR Walk
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "developer" ? "tab-btn-active" : ""}`}
          onClick={() => handleSelectTab("developer")}
        >
          <Wrench size={15} />
          Garmin &amp; Dev
        </button>
      </nav>

      {/* Account Onboarding Callout (shown when user skipped account setup) */}
      {profileData && !hasAccount && (
        <div className="account-callout">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <UserPlus size={16} color="#0f766e" />
            <span>
              <strong>Personalize Gemini AI:</strong> Add your name, age,
              medical record, medications &amp; daily routine for hyper-precise
              air-quality advice.
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setAccountModalOpen(true)}
          >
            Set Up Account &amp; Medical Profile
          </button>
        </div>
      )}

      <main className="stack">
        {activeTab === "overview" && (
          <>
            <HeroStatusBanner
              aqiData={aqiData}
              onOpenCoach={() => handleSelectTab("coach")}
              onOpenGarmin={() => handleSelectTab("developer")}
              onOpenVrWalk={() => handleSelectTab("vr")}
            />

            <AiBriefingCard
              userId={userId}
              geminiConfigured={Boolean(agentState?.geminiConfigured)}
              briefing={agentState?.latestBriefing}
            />

            <UserContextAndAqiPanel userId={userId} />
          </>
        )}

        {activeTab === "coach" && (
          <AiCoachPanel
            userId={userId}
            onOpenAccountSetup={() => setAccountModalOpen(true)}
          />
        )}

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
            <HealthProfileAndExposurePanel
              userId={userId}
              onOpenAccountSetup={() => setAccountModalOpen(true)}
            />
          </>
        )}

        {activeTab === "vr" && <VrWalkPage aqiData={aqiData} />}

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

      <AccountSetupModal
        open={accountModalOpen}
        userId={userId}
        profile={profile}
        hasEmailPassword={Boolean(profileData?.hasEmailPassword)}
        isEditing={hasAccount}
        onClose={handleCloseAccountModal}
        onSwitchAccount={handleSwitchAccount}
      />
    </div>
  );
}
