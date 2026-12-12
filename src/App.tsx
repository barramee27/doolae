import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Activity,
  Bot,
  Check,
  Glasses,
  Home,
  Map as MapIcon,
  MapPin,
  PhoneCall,
  RotateCcw,
  Sparkles,
  Type,
  User,
  UserCheck,
  UserPlus,
  Watch,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import {
  getOrCreateUserId,
  resetAnonymousUserId,
  setStoredUserId,
} from "./lib/userId";
import { translateConditionId, useI18n } from "./lib/i18n";
import { DoolaeLogoMark } from "./components/HugCoeurArtwork";
import { HeroStatusBanner } from "./components/HeroStatusBanner";
import { AiBriefingCard } from "./components/AiBriefingCard";
import { AiCoachPanel } from "./components/AiCoachPanel";
import { HealthProfileAndExposurePanel } from "./components/HealthProfileAndExposurePanel";
import { GarminOnboardingStep } from "./components/GarminOnboardingStep";
import { GarminMetricsPanel } from "./components/GarminMetricsPanel";
import { UserContextAndAqiPanel } from "./components/UserContextAndAqiPanel";
import { WebhookLogPanel } from "./components/WebhookLogPanel";
import { AccountSetupModal } from "./components/AccountSetupModal";
import {
  ChiangMai3DMapPage,
  type MapSubMode,
} from "./components/ChiangMai3DMapPage";
import { VrWalkPage } from "./components/VrWalkPage";

type AppTab = "home" | "map" | "vr" | "coach" | "health" | "garmin";

const BASE_PATH = import.meta.env.BASE_URL.endsWith("/")
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

function isVrWalkPathname(): boolean {
  const pathname = window.location.pathname.replace(/\/+$/, "");
  const vrPath = `${BASE_PATH}vr-walk`.replace(/\/+$/, "");
  return pathname === vrPath;
}

const QUICK_CONDITIONS = [
  "asthma",
  "allergic_rhinitis",
  "copd",
  "cardiovascular",
  "pregnancy",
  "sensitive_lungs",
] as const;

const QUICK_ACTIVITIES = [
  { id: "runner", labelEn: "Running", labelTh: "วิ่ง" },
  { id: "commuter", labelEn: "Commute", labelTh: "เดินทาง" },
  { id: "cyclist", labelEn: "Cycling", labelTh: "ปั่นจักรยาน" },
] as const;

function parseLocationRoute(): { tab: AppTab; mapSub: MapSubMode } {
  const clean = window.location.hash.replace(/^#/, "").toLowerCase();
  if (isVrWalkPathname() || clean === "vr-walk" || clean === "vr")
    return { tab: "vr", mapSub: "dust" };
  if (clean === "map") return { tab: "map", mapSub: "landmarks" };
  if (clean === "air-map") return { tab: "map", mapSub: "dust" };
  if (clean === "coach") return { tab: "coach", mapSub: "dust" };
  if (clean === "health") return { tab: "health", mapSub: "dust" };
  if (clean === "garmin" || clean === "developer")
    return { tab: "garmin", mapSub: "dust" };
  return { tab: "home", mapSub: "dust" };
}

export default function App() {
  const {
    lang,
    isThai,
    setLang,
    largeText,
    toggleLargeText,
    t,
    formatDateTime,
  } = useI18n();

  const [userId, setUserId] = useState<string>(() => getOrCreateUserId());
  const initialRoute = parseLocationRoute();
  const [activeTab, setActiveTab] = useState<AppTab>(initialRoute.tab);
  const [mapSubMode, setMapSubMode] = useState<MapSubMode>(initialRoute.mapSub);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());

  const config = useQuery(api.garminData.getIntegrationConfig);
  const dashboard = useQuery(api.garminData.getGarminDashboard, { userId });
  const aqiData = useQuery(api.airQuality.getPersonalizedAdvisory, { userId });
  const agentState = useQuery(api.aiAgent.getAgentState, { userId });
  const profileData = useQuery(api.profile.getProfileAndSymptoms, { userId });
  const upsertProfile = useMutation(api.profile.upsertProfile);

  // Live clock tick every 30s for the Chiang Mai header strip
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Sync URL hash & /vr-walk history changes
  useEffect(() => {
    const onRouteChange = () => {
      const next = parseLocationRoute();
      setActiveTab(next.tab);
      if (next.tab === "map") setMapSubMode(next.mapSub);
    };
    window.addEventListener("hashchange", onRouteChange);
    window.addEventListener("popstate", onRouteChange);
    return () => {
      window.removeEventListener("hashchange", onRouteChange);
      window.removeEventListener("popstate", onRouteChange);
    };
  }, []);

  const navigate = useCallback((tab: AppTab, subMode?: MapSubMode) => {
    setActiveTab(tab);
    if (subMode) setMapSubMode(subMode);
    try {
      const search = window.location.search;
      if (tab === "vr") {
        if (!isVrWalkPathname()) {
          window.history.pushState({}, "", `${BASE_PATH}vr-walk${search}`);
        }
      } else {
        const targetHash =
          tab === "map"
            ? subMode === "landmarks"
              ? "#map"
              : "#air-map"
            : `#${tab}`;
        if (isVrWalkPathname()) {
          window.history.pushState({}, "", `${BASE_PATH}${search}${targetHash}`);
        } else if (window.location.hash !== targetHash) {
          window.history.replaceState(null, "", targetHash);
        }
      }
    } catch {
      // ignore history errors in restricted contexts
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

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
      ? t("Garmin OAuth Live", "เชื่อมต่อ Garmin OAuth")
      : t("Garmin Personal Live", "เชื่อมต่อ Garmin สด")
    : t("Garmin Ready", "พร้อมเชื่อม Garmin");

  const profile = profileData?.profile;
  const hasAccount = Boolean(
    profileData?.onboardingCompleted || profile?.displayName,
  );

  const toggleQuickCondition = async (condId: string) => {
    if (!profile) return;
    const exists = profile.conditions.includes(condId);
    const next = exists
      ? profile.conditions.filter((c) => c !== condId)
      : [...profile.conditions, condId];
    await upsertProfile({ userId, conditions: next });
  };

  const dockItems: Array<{
    id: AppTab;
    href: string;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: "home", href: "#home", label: t("Home", "หน้าหลัก"), icon: Home },
    {
      id: "map",
      href: "#air-map",
      label: t("Map (3D)", "แผนที่ 3D"),
      icon: MapIcon,
    },
    {
      id: "vr",
      href: "#vr-walk",
      label: t("VR Walk", "เดิน VR"),
      icon: Glasses,
    },
    {
      id: "coach",
      href: "#coach",
      label: t("AI Coach", "โค้ช AI"),
      icon: Bot,
      badge: agentState?.messages.length || undefined,
    },
    {
      id: "health",
      href: "#health",
      label: t("Health", "สุขภาพ"),
      icon: Activity,
    },
    {
      id: "garmin",
      href: "#garmin",
      label: t("Garmin", "Garmin"),
      icon: Watch,
    },
  ];

  return (
    <div className="da-root" data-large={largeText ? "true" : "false"}>
      <div className="da-page">
        {/* Signature HugCoeur Top Header */}
        <header className="da-heading">
          <div className="da-identity">
            <a
              className="da-logo"
              href="#home"
              onClick={(e) => {
                e.preventDefault();
                navigate("home");
              }}
            >
              <DoolaeLogoMark size={36} />
              Doolae
              <span>ดูแล</span>
            </a>
            <span>
              {t(
                "An AI air-quality assistant for your health",
                "ผู้ช่วย AI ดูแลสุขภาพและคุณภาพอากาศ",
              )}
            </span>
          </div>

          <div className="da-display">
            <button
              type="button"
              className={`da-account-pill ${hasAccount ? "is-active" : ""}`}
              onClick={() => setAccountModalOpen(true)}
              aria-label={
                hasAccount
                  ? (profile?.displayName ?? t("My Account", "บัญชีของฉัน"))
                  : t("Account", "สร้างบัญชี")
              }
              title={t(
                "Create or edit your personal health account & medical record",
                "สร้างหรือแก้ไขบัญชีสุขภาพและประวัติการแพทย์",
              )}
            >
              {hasAccount ? (
                <>
                  <UserCheck size={15} />
                  <span>
                    {profile?.displayName ?? t("My Account", "บัญชีของฉัน")}
                  </span>
                </>
              ) : (
                <>
                  <UserPlus size={15} />
                  <span>{t("Account", "สร้างบัญชี")}</span>
                </>
              )}
            </button>

            <button
              type="button"
              className="da-text-toggle"
              aria-label={t("Large text 119%", "ขยายตัวอักษร 119%")}
              aria-pressed={largeText}
              onClick={toggleLargeText}
              title={t("Toggle large text (119%)", "สลับขนาดตัวอักษรใหญ่ (119%)")}
            >
              <Type size={19} aria-hidden="true" />
              <b>+</b>
            </button>

            <fieldset aria-label={t("Language", "ภาษา")}>
              <button
                type="button"
                aria-pressed={lang === "en"}
                onClick={() => setLang("en")}
              >
                EN
              </button>
              <button
                type="button"
                aria-pressed={lang === "th"}
                onClick={() => setLang("th")}
              >
                TH
              </button>
            </fieldset>
          </div>
        </header>

        {/* Location & Live Status Strip */}
        <div className="da-strip">
          <div className="da-location">
            <h1>
              <MapPin size={19} aria-hidden="true" />
              Chiang Mai <span>· เชียงใหม่</span>
            </h1>
            <time dateTime={now.toISOString()}>{formatDateTime(now)}</time>
          </div>

          <div className="da-tools">
            <span
              className={`pill ${config?.aqicnConfigured ? "pill-good" : "pill-warn"}`}
            >
              {config?.aqicnConfigured
                ? t("AQICN Live", "AQICN สด")
                : t("AQICN Unset", "ยังไม่ตั้งค่า AQICN")}
            </span>
            <span
              className={`pill ${config?.geminiConfigured ? "pill-good" : "pill-warn"}`}
            >
              <Sparkles size={12} />
              {config?.geminiConfigured
                ? t("Gemini Ready", "Gemini พร้อม")
                : t("Gemini Unset", "ยังไม่ตั้งค่า Gemini")}
            </span>
            <span className={`pill ${isConnected ? "pill-good" : "pill-info"}`}>
              <Watch size={12} />
              {connectionModeLabel}
            </span>
            <button
              type="button"
              className="da-icon-circle"
              onClick={handleNewBrowserIdentity}
              title={`${t("Reset browser ID:", "รีเซ็ตไอดีเบราว์เซอร์:")} ${userId}`}
              aria-label={t("New browser ID", "สร้างไอดีใหม่")}
            >
              <RotateCcw size={16} />
            </button>
          </div>
        </div>

        {/* Account Onboarding Callout (when skipped) */}
        {profileData && !hasAccount && (
          <div className="account-callout">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <UserPlus size={17} color="#0f766e" style={{ flexShrink: 0 }} />
              <span>
                <strong>
                  {t("Personalize Gemini AI:", "ปรับแต่ง Gemini AI เฉพาะคุณ:")}
                </strong>{" "}
                {t(
                  "Add your name, age, medical record & daily routine for hyper-precise air-quality advice.",
                  "เพิ่มชื่อ อายุ โรคประจำตัว และกิจวัตรประจำวัน เพื่อรับคำแนะนำเรื่องฝุ่นที่แม่นยำยิ่งขึ้น",
                )}
              </span>
            </div>
            <button
              type="button"
              className="da-primary"
              onClick={() => setAccountModalOpen(true)}
            >
              {t("Set Up Health Profile", "ตั้งค่าโปรไฟล์สุขภาพ")}
            </button>
          </div>
        )}

        {/* Active View */}
        <main className="stack">
          {activeTab === "home" && (
            <>
              {/* Signature HugCoeur 2-Column Dashboard */}
              <div className="da-dashboard">
                <div className="da-column">
                  <HeroStatusBanner
                    aqiData={aqiData}
                    aqicnConfigured={Boolean(config?.aqicnConfigured)}
                    onOpenMap={() => navigate("map", "dust")}
                    onOpenCoach={() => navigate("coach")}
                    onOpenGarmin={() => navigate("garmin")}
                    onOpenVrWalk={() => navigate("vr")}
                  />
                </div>

                <div className="da-column">
                  {/* Quick Health Profile Card matching HugCoeur right column */}
                  <section className="da-card da-profile">
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <h2>
                        <User size={20} aria-hidden="true" />
                        {t("Health profile", "โปรไฟล์สุขภาพ")}
                      </h2>
                      <button
                        type="button"
                        className="da-link-btn"
                        onClick={() => navigate("health")}
                      >
                        {t("Full calculator →", "คำนวณ WHO →")}
                      </button>
                    </div>

                    <fieldset
                      className="da-options"
                      aria-label={t("Choose health profile", "เลือกโปรไฟล์สุขภาพ")}
                    >
                      <button
                        type="button"
                        aria-pressed={!profile || profile.conditions.length === 0}
                        onClick={() => {
                          if (profile) {
                            void upsertProfile({ userId, conditions: [] });
                          }
                        }}
                      >
                        {(!profile || profile.conditions.length === 0) && (
                          <Check size={15} />
                        )}
                        {t("Healthy adult", "ผู้ใหญ่สุขภาพดี")}
                      </button>

                      {QUICK_CONDITIONS.map((cid) => {
                        const active = Boolean(profile?.conditions.includes(cid));
                        return (
                          <button
                            key={cid}
                            type="button"
                            aria-pressed={active}
                            onClick={() => void toggleQuickCondition(cid)}
                          >
                            {active && <Check size={15} />}
                            {translateConditionId(cid, isThai)}
                          </button>
                        );
                      })}
                    </fieldset>

                    <h3>{t("Today's activity", "กิจกรรมวันนี้")}</h3>
                    <div className="da-options da-actions">
                      {QUICK_ACTIVITIES.map((act) => {
                        const active = profile?.activityProfile === act.id;
                        return (
                          <button
                            key={act.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              void upsertProfile({
                                userId,
                                activityProfile: act.id,
                              })
                            }
                          >
                            {isThai ? act.labelTh : act.labelEn}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Gemini AI Daily Briefing styled as HugCoeur "For you today" card */}
                  <AiBriefingCard
                    userId={userId}
                    geminiConfigured={Boolean(agentState?.geminiConfigured)}
                    briefing={agentState?.latestBriefing}
                  />
                </div>
              </div>

              {/* Full Live AQICN Monitor + Adaptive Garmin Context */}
              <UserContextAndAqiPanel userId={userId} />
            </>
          )}

          {activeTab === "map" && (
            <ChiangMai3DMapPage
              userId={userId}
              aqicnConfigured={Boolean(config?.aqicnConfigured)}
              activeReading={aqiData?.reading ?? null}
              initialSubMode={mapSubMode}
            />
          )}

          {activeTab === "vr" && <VrWalkPage aqiData={aqiData} />}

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

          {activeTab === "garmin" && (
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

        {/* HugCoeur Footer */}
        <footer className="da-footer">
          <b>Doolae · ดูแล</b>
          <span>
            {t(
              "Same Air. Different People. Different Needs.",
              "อากาศเดียวกัน แต่ร่างกายแต่ละคนต้องการการดูแลต่างกัน",
            )}
          </span>
          <p>
            {t(
              "Preventive education only. For severe breathing difficulty, call 1669.",
              "เพื่อการดูแลป้องกันเบื้องต้นเท่านั้น หากหายใจลำบากมาก โทร 1669",
            )}
          </p>
        </footer>
      </div>

      {/* Floating Bottom Pill Dock + 1669 Emergency Pill */}
      <div className="da-dock">
        <nav aria-label={t("Main navigation", "เมนูหลัก")}>
          {dockItems.map((item) => {
            const Icon = item.icon;
            const current = activeTab === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                aria-current={current ? "page" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(
                    item.id,
                    item.id === "map" ? "dust" : undefined,
                  );
                }}
              >
                <Icon size={20} aria-hidden="true" />
                <span>{item.label}</span>
                {item.badge ? (
                  <em className="da-dock-badge">{item.badge}</em>
                ) : null}
              </a>
            );
          })}
        </nav>

        <a
          className="da-emergency"
          href="tel:1669"
          aria-label={t("Call 1669 Emergency", "โทร 1669 ฉุกเฉิน")}
        >
          <PhoneCall size={16} aria-hidden="true" />
          <strong>1669</strong>
          <span>{t("Emergency", "ฉุกเฉิน")}</span>
        </a>
      </div>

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
