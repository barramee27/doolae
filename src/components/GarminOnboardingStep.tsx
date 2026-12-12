import { useEffect, useState } from "react";
import { useAction } from "convex/react";
import { ConvexError } from "convex/values";
import {
  Activity,
  CheckCircle2,
  KeyRound,
  Link2,
  RefreshCw,
  ShieldCheck,
  Unplug,
} from "lucide-react";
import { api } from "../../convex/_generated/api";
import { useI18n } from "../lib/i18n";

interface IntegrationConfig {
  oauthConfigured: boolean;
  personalEnvKeyConfigured: boolean;
  webhookTokenRequired: boolean;
  aqicnConfigured: boolean;
  oauthStartUrl: string;
  oauthCallbackUrl: string;
  unifiedWebhookUrl: string;
}

interface GarminConnection {
  userId: string;
  garminUserId: string;
  status: "connected" | "disconnected" | "deregistered" | "needs_reauth";
  mode: "personal" | "oauth";
  deviceName?: string;
  permissions: string[];
  connectedAt: number;
  lastSyncAt?: number;
  lastWebhookAt?: number;
}

interface Props {
  userId: string;
  config: IntegrationConfig | undefined;
  connection: GarminConnection | null | undefined;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ConvexError) {
    return typeof err.data === "string" ? err.data : JSON.stringify(err.data);
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

function getLocalCalendarDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function GarminOnboardingStep({ userId, config, connection }: Props) {
  const { isThai, t } = useI18n();
  const connectGarminPersonalApi = useAction(
    api.garmin.connectGarminPersonalApi,
  );
  const syncGarminPersonalNow = useAction(api.garmin.syncGarminPersonalNow);
  const disconnectGarmin = useAction(api.garmin.disconnectGarmin);

  const [apiKeyInput, setApiKeyInput] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "good" | "warn" | "danger" | "info";
    text: string;
  } | null>(null);

  const formatTime = (ts?: number): string => {
    if (!ts) return "—";
    return new Date(ts).toLocaleString(isThai ? "th-TH" : "en-GB", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("garmin_status");
    const message = params.get("garmin_message");
    if (!status) return;

    if (status === "connected") {
      setFeedback({
        tone: "good",
        text: t(
          "Garmin Connect linked via OAuth 2.0 PKCE. Live Push/Ping webhooks will stream in automatically as your watch syncs.",
          "เชื่อมต่อ Garmin Connect ผ่าน OAuth 2.0 PKCE สำเร็จแล้ว ระบบจะรับข้อมูลสุขภาพสดอัตโนมัติเมื่อซิงก์นาฬิกา",
        ),
      });
    } else if (status === "denied") {
      setFeedback({
        tone: "warn",
        text: t(
          `Garmin authorization was cancelled (${message ?? "user denied"}).`,
          `ยกเลิกการอนุญาตเชื่อมต่อ Garmin (${message ?? "ผู้ใช้ปฏิเสธ"})`,
        ),
      });
    } else {
      setFeedback({
        tone: "danger",
        text:
          message ??
          t(
            "Garmin OAuth callback returned an error.",
            "เกิดข้อผิดพลาดจากการเชื่อมต่อ Garmin OAuth",
          ),
      });
    }

    params.delete("garmin_status");
    params.delete("garmin_message");
    const nextSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", cleanUrl);
  }, [t]);

  const isConnected = connection?.status === "connected";

  const handleOAuthConnect = () => {
    if (!config) return;
    const startUrl = new URL(config.oauthStartUrl);
    startUrl.searchParams.set("userId", userId);
    startUrl.searchParams.set(
      "returnTo",
      window.location.origin + window.location.pathname,
    );
    window.location.href = startUrl.toString();
  };

  const handlePersonalConnect = async (useEnvKey = false) => {
    const trimmed = apiKeyInput.trim();
    if (!useEnvKey && !trimmed) {
      setFeedback({
        tone: "warn",
        text: t(
          "Paste your Garmin Personal API Key from Garmin Connect Account Settings first.",
          "กรุณาวาง Garmin Personal API Key จากหน้าตั้งค่าบัญชี Garmin Connect ก่อน",
        ),
      });
      return;
    }

    setBusyAction(useEnvKey ? "personal_env" : "personal_key");
    setFeedback(null);
    try {
      const res = await connectGarminPersonalApi({
        userId,
        apiKey: useEnvKey ? undefined : trimmed,
        todayDate: getLocalCalendarDate(),
      });
      setApiKeyInput("");
      setFeedback({
        tone: "good",
        text:
          res.totalIngested > 0
            ? t(
                `Connected to Garmin Personal API (${res.garminUserId}) and synced ${res.totalIngested} real summary records (${res.startDate} to ${res.endDate}).`,
                `เชื่อมต่อ Garmin Personal API (${res.garminUserId}) และซิงก์ข้อมูลจริง ${res.totalIngested} รายการแล้ว (${res.startDate} ถึง ${res.endDate})`,
              )
            : t(
                `Connected to Garmin Personal API (${res.garminUserId}). No wellness summaries found in ${res.startDate}–${res.endDate} yet; sync your watch with Garmin Connect and click Sync Now.`,
                `เชื่อมต่อ Garmin Personal API (${res.garminUserId}) สำเร็จ แต่ยังไม่พบข้อมูลช่วง ${res.startDate}–${res.endDate} กรุณาซิงก์นาฬิกาแล้วกดซิงก์อีกครั้ง`,
              ),
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        text: extractErrorMessage(
          err,
          t(
            "Failed to connect Garmin Personal API.",
            "เชื่อมต่อ Garmin Personal API ไม่สำเร็จ",
          ),
        ),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePersonalSync = async () => {
    setBusyAction("personal_sync");
    setFeedback(null);
    try {
      const res = await syncGarminPersonalNow({
        userId,
        todayDate: getLocalCalendarDate(),
      });
      setFeedback({
        tone: "good",
        text: t(
          `Synced ${res.totalIngested} real Garmin summary record(s) for ${res.startDate} through ${res.endDate}.`,
          `ซิงก์ข้อมูล Garmin จริง ${res.totalIngested} รายการแล้ว (${res.startDate} ถึง ${res.endDate})`,
        ),
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        text: extractErrorMessage(
          err,
          t("Failed to sync Garmin data.", "ซิงก์ข้อมูล Garmin ไม่สำเร็จ"),
        ),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDisconnect = async () => {
    setBusyAction("disconnect");
    setFeedback(null);
    try {
      const res = await disconnectGarmin({ userId });
      setFeedback({
        tone: "info",
        text:
          res.mode === "oauth"
            ? t(
                "Garmin registration revoked and server-side OAuth tokens deleted.",
                "ยกเลิกการเชื่อมต่อและลบ OAuth token บนเซิร์ฟเวอร์เรียบร้อยแล้ว",
              )
            : t(
                "Garmin Personal API key and cached JWT deleted from server.",
                "ลบ Garmin Personal API Key และเซสชันออกจากเซิร์ฟเวอร์แล้ว",
              ),
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        text: extractErrorMessage(
          err,
          t("Disconnect failed.", "ยกเลิกการเชื่อมต่อไม่สำเร็จ"),
        ),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const statusBadge = () => {
    if (!connection || connection.status === "disconnected") {
      return <span className="pill">{t("Not connected", "ยังไม่เชื่อมต่อ")}</span>;
    }
    if (connection.status === "connected") {
      return (
        <span className="pill pill-good">
          <CheckCircle2 size={14} />
          {t("Connected", "เชื่อมต่อแล้ว")} (
          {connection.mode === "oauth" ? "OAuth 2.0" : "Personal API"})
        </span>
      );
    }
    if (connection.status === "deregistered") {
      return (
        <span className="pill pill-warn">
          {t("Deregistered", "ยกเลิกการลงทะเบียน")}
        </span>
      );
    }
    return (
      <span className="pill pill-danger">
        {t("Needs re-authorization", "ต้องยืนยันสิทธิ์ใหม่")}
      </span>
    );
  };

  return (
    <section className="card">
      <div className="section-header">
        <div>
          <p className="section-kicker">
            {t("Onboarding · Real Wearable Context", "การเชื่อมต่อนาฬิกา · ข้อมูลสุขภาพจริง")}
          </p>
          <h2 className="section-title">
            {t("Connect your Garmin", "เชื่อมต่อนาฬิกา Garmin ของคุณ")}
          </h2>
          <p className="section-desc">
            {t(
              "Connect your real Garmin Connect account to stream resting heart rate, overnight HRV, SpO2, respiration, stress, Body Battery, and sleep into personalized air-quality thresholds.",
              "เชื่อมต่อบัญชี Garmin Connect จริง เพื่อดึงค่าชีพจรขณะพัก, HRV, SpO2, อัตราการหายใจ, ความเครียด, Body Battery และการนอนมาปรับเกณฑ์แจ้งเตือนฝุ่นเฉพาะบุคคล",
            )}
          </p>
        </div>
        <div className="btn-row">{statusBadge()}</div>
      </div>

      {feedback && (
        <div
          className={`banner banner-${feedback.tone}`}
          style={{ marginBottom: 14 }}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setFeedback(null)}
          >
            {t("Dismiss", "ปิด")}
          </button>
        </div>
      )}

      {!isConnected ? (
        <div className="connect-grid">
          {/* Option 1: Garmin Connect Personal API */}
          <div className="connect-option">
            <div className="connect-option-head">
              <div>
                <h3 className="connect-option-title">
                  {t("Garmin Personal API Key", "Garmin Personal API Key (ส่วนบุคคล)")}
                </h3>
                <p className="connect-option-sub">
                  {t(
                    "Direct connection to personal.connectapi.garmin.com. Works immediately with your own watch — no partner review required.",
                    "เชื่อมต่อตรงกับ personal.connectapi.garmin.com ใช้งานกับนาฬิกาของคุณได้ทันทีโดยไม่ต้องรอตรวจสิทธิ์พาร์ตเนอร์",
                  )}
                </p>
              </div>
              <span className="pill pill-good">
                {t("Ready Locally", "พร้อมใช้งาน")}
              </span>
            </div>

            <form
              className="input-group"
              style={{ marginTop: 12 }}
              onSubmit={(e) => {
                e.preventDefault();
                void handlePersonalConnect(false);
              }}
            >
              <input
                type="password"
                className="text-input mono"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={t(
                  "Paste Garmin Personal API Key",
                  "วาง Garmin Personal API Key ที่นี่",
                )}
                autoComplete="off"
                spellCheck={false}
                aria-label="Garmin Personal API Key"
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!config || busyAction !== null}
              >
                <KeyRound size={15} />
                {busyAction === "personal_key"
                  ? t("Verifying & syncing...", "กำลังตรวจสอบและซิงก์...")
                  : t("Connect & Sync", "เชื่อมต่อและซิงก์")}
              </button>
            </form>

            {config?.personalEnvKeyConfigured && (
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void handlePersonalConnect(true)}
                  disabled={busyAction !== null}
                >
                  <KeyRound size={14} />
                  {busyAction === "personal_env"
                    ? t("Connecting via env key...", "กำลังเชื่อมต่อผ่านเซิร์ฟเวอร์...")
                    : t(
                        "Connect using server GARMIN_PERSONAL_API_KEY",
                        "เชื่อมต่อด้วย GARMIN_PERSONAL_API_KEY บนเซิร์ฟเวอร์",
                      )}
                </button>
              </div>
            )}

            <ol className="step-list">
              <li>
                {t("Sign in to", "เข้าสู่ระบบที่")}{" "}
                <a
                  href="https://connect.garmin.com/modern/settings"
                  target="_blank"
                  rel="noreferrer"
                >
                  Garmin Connect Web → Account Settings
                </a>
                .
              </li>
              <li>
                {t(
                  "Open Personal API Key and select Create Key (copy it once — Garmin does not show it again).",
                  "เปิดเมนู Personal API Key แล้วเลือก Create Key (คัดลอกเก็บไว้ทันที)",
                )}
              </li>
              <li>
                {t("Paste the key above, or set it server-side via", "วางคีย์ด้านบน หรือตั้งค่าฝั่งเซิร์ฟเวอร์ด้วย")}{" "}
                <code>
                  npx convex env set GARMIN_PERSONAL_API_KEY &apos;...&apos;
                </code>
                .
              </li>
            </ol>
          </div>

          {/* Option 2: Garmin Connect Business OAuth 2.0 PKCE */}
          <div className="connect-option">
            <div className="connect-option-head">
              <div>
                <h3 className="connect-option-title">
                  {t("Garmin OAuth 2.0 PKCE + Webhooks", "Garmin OAuth 2.0 PKCE + Webhooks")}
                </h3>
                <p className="connect-option-sub">
                  {t(
                    "Multi-user Garmin Connect Developer Program flow with Push & Ping/Pull webhooks at /api/garmin/webhooks.",
                    "รองรับผู้ใช้หลายคนผ่าน Garmin Developer Program พร้อม Push/Ping Webhooks ที่ /api/garmin/webhooks",
                  )}
                </p>
              </div>
              <span
                className={`pill ${
                  config?.oauthConfigured ? "pill-good" : "pill-warn"
                }`}
              >
                {config?.oauthConfigured
                  ? t("Configured", "ตั้งค่าแล้ว")
                  : t("Env Vars Needed", "ต้องตั้งค่า Env")}
              </span>
            </div>

            <div style={{ marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleOAuthConnect}
                disabled={!config?.oauthConfigured || busyAction !== null}
              >
                <Link2 size={15} />
                {t(
                  "Connect with Garmin (OAuth 2.0 PKCE)",
                  "เชื่อมต่อ Garmin (OAuth 2.0 PKCE)",
                )}
              </button>
            </div>

            {!config?.oauthConfigured && (
              <div className="config-note">
                {t("Set", "ตั้งค่า")} <code>GARMIN_CLIENT_ID</code> {t("and", "และ")}{" "}
                <code>GARMIN_CLIENT_SECRET</code>{" "}
                {t("in Convex environment variables and register", "ใน Convex แล้วลงทะเบียน")}{" "}
                <code>
                  {config?.oauthCallbackUrl ?? "/api/garmin/oauth/callback"}
                </code>{" "}
                {t("as your redirect URI.", "เป็น Redirect URI ใน Garmin Developer Portal")}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="btn-row" style={{ marginBottom: 16 }}>
          {connection.mode === "personal" ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handlePersonalSync()}
              disabled={busyAction !== null}
            >
              <RefreshCw
                size={15}
                className={busyAction === "personal_sync" ? "spin" : ""}
              />
              {busyAction === "personal_sync"
                ? t("Syncing from Garmin...", "กำลังซิงก์จาก Garmin...")
                : t("Sync Garmin Now", "ซิงก์ข้อมูล Garmin ตอนนี้")}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleOAuthConnect}
              disabled={!config?.oauthConfigured || busyAction !== null}
            >
              <Activity size={15} />
              {t("Reconnect / Update Permissions", "เชื่อมต่อใหม่ / อัปเดตสิทธิ์")}
            </button>
          )}
          <button
            type="button"
            className="btn btn-danger-ghost"
            onClick={() => void handleDisconnect()}
            disabled={busyAction !== null}
          >
            <Unplug size={15} />
            {busyAction === "disconnect"
              ? t("Disconnecting...", "กำลังยกเลิกการเชื่อมต่อ...")
              : t("Disconnect Garmin", "ยกเลิกการเชื่อมต่อ Garmin")}
          </button>
        </div>
      )}

      {connection && (
        <div
          className="connection-meta"
          style={{ marginTop: isConnected ? 0 : 16 }}
        >
          <div>
            <div className="meta-label">Garmin User ID</div>
            <div className="meta-value mono">{connection.garminUserId}</div>
          </div>
          <div>
            <div className="meta-label">
              {t("Connection Method", "วิธีเชื่อมต่อ")}
            </div>
            <div className="meta-value">
              {connection.deviceName ??
                (connection.mode === "oauth"
                  ? "Garmin Connect (OAuth 2.0)"
                  : "Garmin Connect (Personal API)")}
            </div>
          </div>
          <div>
            <div className="meta-label">
              {t("Last Data Sync", "ซิงก์ล่าสุด")}
            </div>
            <div className="meta-value">{formatTime(connection.lastSyncAt)}</div>
          </div>
          <div>
            <div className="meta-label">
              {t("Credential Storage", "การจัดเก็บสิทธิ์")}
            </div>
            <div
              className="meta-value"
              style={{ display: "flex", alignItems: "center", gap: 5 }}
            >
              <ShieldCheck size={15} color="#0f766e" />
              {t("Server-side only", "เก็บเฉพาะฝั่งเซิร์ฟเวอร์")}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
