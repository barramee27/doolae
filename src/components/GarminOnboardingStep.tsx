import { useEffect, useState } from "react";
import { useAction } from "convex/react";
import {
  Activity,
  CheckCircle2,
  Flame,
  Link2,
  RefreshCw,
  ShieldCheck,
  Unplug,
  Watch,
} from "lucide-react";
import { api } from "../../convex/_generated/api";

interface IntegrationConfig {
  mode: "live" | "demo";
  oauthConfigured: boolean;
  webhookTokenRequired: boolean;
  oauthStartUrl: string;
  oauthCallbackUrl: string;
  unifiedWebhookUrl: string;
}

interface GarminConnection {
  userId: string;
  garminUserId: string;
  status: "connected" | "disconnected" | "deregistered" | "needs_reauth";
  mode: "live" | "demo";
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
  const connectDemoAndSeed = useAction(api.garmin.connectDemoAndSeed);
  const simulateDemoWebhookSync = useAction(api.garmin.simulateDemoWebhookSync);
  const disconnectGarmin = useAction(api.garmin.disconnectGarmin);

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
        text: "Garmin Connect linked via OAuth 2.0 PKCE. Waiting for Garmin Health API push/ping webhooks.",
      });
    } else if (status === "denied") {
      setFeedback({
        tone: "warn",
        text: `Garmin authorization was cancelled (${message ?? "user denied"}).`,
      });
    } else if (status === "demo_required") {
      setFeedback({
        tone: "info",
        text:
          message ??
          "Garmin OAuth env vars are unset; use automatic Demo Mode below.",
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
  const isLive = config?.mode === "live";

  const handleLiveConnect = () => {
    if (!config) return;
    const startUrl = new URL(config.oauthStartUrl);
    startUrl.searchParams.set("userId", userId);
    startUrl.searchParams.set("returnTo", window.location.origin + window.location.pathname);
    window.location.href = startUrl.toString();
  };

  const handleDemoConnect = async () => {
    setBusyAction("demo_connect");
    setFeedback(null);
    try {
      const res = await connectDemoAndSeed({ userId });
      setFeedback({
        tone: "good",
        text: `Connected Demo Garmin (${res.garminUserId}) and delivered ${res.webhooksSent} Garmin push webhooks through /api/garmin/webhooks.`,
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        text: err instanceof Error ? err.message : "Failed to connect demo Garmin.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSimulateSync = async (scenario: "normal_sync" | "smoke_strain") => {
    setBusyAction(scenario);
    setFeedback(null);
    try {
      await simulateDemoWebhookSync({ userId, scenario });
      setFeedback({
        tone: scenario === "smoke_strain" ? "warn" : "good",
        text:
          scenario === "smoke_strain"
            ? "Ingested smoky-day physiological strain webhook (lower HRV, 93-95% SpO2, elevated RHR & respiration)."
            : "Ingested fresh recovery watch sync webhook through /api/garmin/webhooks.",
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        text: err instanceof Error ? err.message : "Webhook simulation failed.",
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
          res.mode === "live"
            ? "Garmin registration revoked and server-side OAuth tokens deleted."
            : "Sent Garmin deregistrations webhook to /api/garmin/webhooks and disconnected demo watch.",
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        text: err instanceof Error ? err.message : "Disconnect failed.",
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
          Connected ({connection.mode === "live" ? "Live OAuth 2.0" : "Demo"})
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
          <p className="section-kicker">Onboarding · Wearable Context</p>
          <h2 className="section-title">Connect your Garmin</h2>
          <p className="section-desc">
            Share daily summaries, resting heart rate, overnight HRV, SpO2,
            respiration, stress, and sleep so doolae can tighten air-quality
            warnings when your body shows cardiopulmonary strain.
          </p>
        </div>
        <div className="btn-row">{statusBadge()}</div>
      </div>

      {!isLive && config && (
        <div className="banner banner-info" style={{ marginBottom: 14 }}>
          <div>
            <strong>Automatic Demo Mode active:</strong>{" "}
            <code>GARMIN_CLIENT_ID</code> / <code>GARMIN_CLIENT_SECRET</code>{" "}
            are not set in Convex env vars. Demo readings still flow through the
            real <code>POST /api/garmin/webhooks</code> ingestion pipeline so
            you can test the full reactive stack before Garmin approves API
            access.
          </div>
        </div>
      )}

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

      <div className="btn-row" style={{ marginBottom: connection ? 16 : 0 }}>
        {!isConnected ? (
          isLive ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleLiveConnect}
              disabled={!config || busyAction !== null}
            >
              <Link2 size={16} />
              Connect with Garmin (OAuth 2.0 PKCE)
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleDemoConnect}
              disabled={!config || busyAction !== null}
            >
              <Watch size={16} />
              {busyAction === "demo_connect"
                ? "Seeding via Garmin webhook..."
                : "Connect your Garmin (Demo Mode)"}
            </button>
          )
        ) : (
          <>
            {!isLive && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleSimulateSync("normal_sync")}
                  disabled={busyAction !== null}
                >
                  <RefreshCw size={15} />
                  {busyAction === "normal_sync"
                    ? "Pushing webhook..."
                    : "Simulate Recovered Sync"}
                </button>
                <button
                  type="button"
                  className="btn btn-warn"
                  onClick={() => handleSimulateSync("smoke_strain")}
                  disabled={busyAction !== null}
                >
                  <Flame size={15} />
                  {busyAction === "smoke_strain"
                    ? "Pushing strain webhook..."
                    : "Simulate Haze Strain Sync"}
                </button>
              </>
            )}
            {isLive && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleLiveConnect}
                disabled={busyAction !== null}
              >
                <Activity size={15} />
                Reconnect / Update Permissions
              </button>
            )}
            <button
              type="button"
              className="btn btn-danger-ghost"
              onClick={handleDisconnect}
              disabled={busyAction !== null}
            >
              <Unplug size={15} />
              {busyAction === "disconnect" ? "Disconnecting..." : "Disconnect Garmin"}
            </button>
          </>
        )}
      </div>

      {connection && (
        <div className="connection-meta">
          <div>
            <div className="meta-label">Garmin API User ID</div>
            <div className="meta-value mono">{connection.garminUserId}</div>
          </div>
          <div>
            <div className="meta-label">Device / Mode</div>
            <div className="meta-value">
              {connection.deviceName ??
                (connection.mode === "live"
                  ? "Garmin Connect (Live)"
                  : "Demo Wearable")}
            </div>
          </div>
          <div>
            <div className="meta-label">Last Webhook Sync</div>
            <div className="meta-value">{formatTime(connection.lastSyncAt)}</div>
          </div>
          <div>
            <div className="meta-label">Token Security</div>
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
