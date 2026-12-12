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

function formatTime(ts?: number): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function GarminOnboardingStep({ userId, config, connection }: Props) {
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

  // Surface OAuth callback status query params returned by /api/garmin/oauth/callback
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("garmin_status");
    const message = params.get("garmin_message");
    if (!status) return;

    if (status === "connected") {
      setFeedback({
        tone: "good",
        text: "Garmin Connect linked via OAuth 2.0 PKCE. Live Push/Ping webhooks will stream in automatically as your watch syncs.",
      });
    } else if (status === "denied") {
      setFeedback({
        tone: "warn",
        text: `Garmin authorization was cancelled (${message ?? "user denied"}).`,
      });
    } else {
      setFeedback({
        tone: "danger",
        text: message ?? "Garmin OAuth callback returned an error.",
      });
    }

    params.delete("garmin_status");
    params.delete("garmin_message");
    const nextSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", cleanUrl);
  }, []);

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
        text: "Paste your Garmin Personal API Key from Garmin Connect Account Settings first.",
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
            ? `Connected to Garmin Personal API (${res.garminUserId}) and synced ${res.totalIngested} real summary records (${res.startDate} to ${res.endDate}).`
            : `Connected to Garmin Personal API (${res.garminUserId}). No wellness summaries found in ${res.startDate}–${res.endDate} yet; sync your watch with Garmin Connect and click Sync Now.`,
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        text: extractErrorMessage(err, "Failed to connect Garmin Personal API."),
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
        text: `Synced ${res.totalIngested} real Garmin summary record(s) for ${res.startDate} through ${res.endDate}.`,
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        text: extractErrorMessage(err, "Failed to sync Garmin data."),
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
            ? "Garmin registration revoked and server-side OAuth tokens deleted."
            : "Garmin Personal API key and cached JWT deleted from server.",
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        text: extractErrorMessage(err, "Disconnect failed."),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const statusBadge = () => {
    if (!connection || connection.status === "disconnected") {
      return <span className="pill">Not connected</span>;
    }
    if (connection.status === "connected") {
      return (
        <span className="pill pill-good">
          <CheckCircle2 size={14} />
          Connected (
          {connection.mode === "oauth" ? "OAuth 2.0" : "Personal API"})
        </span>
      );
    }
    if (connection.status === "deregistered") {
      return <span className="pill pill-warn">Deregistered</span>;
    }
    return <span className="pill pill-danger">Needs re-authorization</span>;
  };

  return (
    <section className="card">
      <div className="section-header">
        <div>
          <p className="section-kicker">Onboarding · Real Wearable Context</p>
          <h2 className="section-title">Connect your Garmin</h2>
          <p className="section-desc">
            Connect your real Garmin Connect account to stream resting heart
            rate, overnight HRV, SpO2, respiration, stress, Body Battery, and
            sleep into personalized air-quality thresholds.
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
            Dismiss
          </button>
        </div>
      )}

      {!isConnected ? (
        <div className="connect-grid">
          {/* Option 1: Garmin Connect Personal API (works locally & immediately) */}
          <div className="connect-option">
            <div className="connect-option-head">
              <div>
                <h3 className="connect-option-title">
                  Garmin Personal API Key
                </h3>
                <p className="connect-option-sub">
                  Direct connection to{" "}
                  <code>personal.connectapi.garmin.com</code>. Works locally
                  right now with your own watch — no partner review or public
                  webhook tunnel required.
                </p>
              </div>
              <span className="pill pill-good">Ready Locally</span>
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
                placeholder="Paste Garmin Personal API Key"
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
                  ? "Verifying & syncing..."
                  : "Connect & Sync"}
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
                    ? "Connecting via env key..."
                    : "Connect using server GARMIN_PERSONAL_API_KEY"}
                </button>
              </div>
            )}

            <ol className="step-list">
              <li>
                Sign in to{" "}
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
                Open <strong>Personal API Key</strong> and select{" "}
                <strong>Create Key</strong> (copy it once — Garmin does not show
                it again).
              </li>
              <li>
                Paste the key above, or set it server-side via{" "}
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
                  Garmin OAuth 2.0 PKCE + Webhooks
                </h3>
                <p className="connect-option-sub">
                  Multi-user Garmin Connect Developer Program flow with Push &amp;
                  Ping/Pull webhooks at <code>/api/garmin/webhooks</code>.
                </p>
              </div>
              <span
                className={`pill ${
                  config?.oauthConfigured ? "pill-good" : "pill-warn"
                }`}
              >
                {config?.oauthConfigured ? "Configured" : "Env Vars Needed"}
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
                Connect with Garmin (OAuth 2.0 PKCE)
              </button>
            </div>

            {!config?.oauthConfigured && (
              <div className="config-note">
                Set <code>GARMIN_CLIENT_ID</code> and{" "}
                <code>GARMIN_CLIENT_SECRET</code> in Convex environment
                variables and register{" "}
                <code>{config?.oauthCallbackUrl ?? "/api/garmin/oauth/callback"}</code>{" "}
                as your Garmin Developer Portal redirect URI.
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
              <RefreshCw size={15} />
              {busyAction === "personal_sync"
                ? "Syncing from Garmin..."
                : "Sync Garmin Now"}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleOAuthConnect}
              disabled={!config?.oauthConfigured || busyAction !== null}
            >
              <Activity size={15} />
              Reconnect / Update Permissions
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
              ? "Disconnecting..."
              : "Disconnect Garmin"}
          </button>
        </div>
      )}

      {connection && (
        <div className="connection-meta" style={{ marginTop: isConnected ? 0 : 16 }}>
          <div>
            <div className="meta-label">Garmin User ID</div>
            <div className="meta-value mono">{connection.garminUserId}</div>
          </div>
          <div>
            <div className="meta-label">Connection Method</div>
            <div className="meta-value">
              {connection.deviceName ??
                (connection.mode === "oauth"
                  ? "Garmin Connect (OAuth 2.0)"
                  : "Garmin Connect (Personal API)")}
            </div>
          </div>
          <div>
            <div className="meta-label">Last Data Sync</div>
            <div className="meta-value">{formatTime(connection.lastSyncAt)}</div>
          </div>
          <div>
            <div className="meta-label">Credential Storage</div>
            <div
              className="meta-value"
              style={{ display: "flex", alignItems: "center", gap: 5 }}
            >
              <ShieldCheck size={15} color="#0f766e" />
              Server-side only
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
