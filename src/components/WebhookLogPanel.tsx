import { Webhook } from "lucide-react";

interface WebhookEvent {
  _id: string;
  deliveryType:
    | "push"
    | "ping"
    | "personal_pull"
    | "deregistration"
    | "permissions";
  summaryType: string;
  itemCount: number;
  source: "garmin";
  status: "ingested" | "queued" | "ignored" | "error";
  detail?: string;
  receivedAt: number;
}

interface IntegrationConfig {
  oauthConfigured: boolean;
  personalEnvKeyConfigured: boolean;
  oauthStartUrl: string;
  oauthCallbackUrl: string;
  unifiedWebhookUrl: string;
  pushWebhookUrl: string;
  pingWebhookUrl: string;
  deregistrationWebhookUrl: string;
}

interface Props {
  events: WebhookEvent[];
  config: IntegrationConfig | undefined;
}

function fmtTimestamp(ts: number): string {
  return new Date(ts).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function WebhookLogPanel({ events, config }: Props) {
  return (
    <section className="card">
      <div className="section-header" style={{ marginBottom: 12 }}>
        <div>
          <p className="section-kicker">Garmin Ingestion Audit Log</p>
          <h2 className="section-title">Recent Garmin Sync &amp; Webhook Events</h2>
          <p className="section-desc">
            Logs every real Garmin Personal API sync and every Garmin Connect
            Push/Ping/Deregistration webhook received at{" "}
            <code>POST /api/garmin/webhooks</code>.
          </p>
        </div>
        <span className="pill">
          <Webhook size={14} />
          {events.length} recent event{events.length === 1 ? "" : "s"}
        </span>
      </div>

      {events.length === 0 ? (
        <div className="empty-state">
          No Garmin syncs or webhook deliveries recorded yet for this user.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="log-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Type</th>
                <th>Summary</th>
                <th>Items</th>
                <th>Source</th>
                <th>Status</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev._id}>
                  <td className="mono">{fmtTimestamp(ev.receivedAt)}</td>
                  <td>
                    <span className="pill">{ev.deliveryType}</span>
                  </td>
                  <td className="mono">{ev.summaryType}</td>
                  <td className="mono">{ev.itemCount}</td>
                  <td>
                    <span className="pill pill-good">{ev.source}</span>
                  </td>
                  <td>
                    <span
                      className={`pill ${
                        ev.status === "ingested"
                          ? "pill-good"
                          : ev.status === "error"
                            ? "pill-danger"
                            : "pill-warn"
                      }`}
                    >
                      {ev.status}
                    </span>
                  </td>
                  <td style={{ color: "var(--text-muted)" }}>
                    {ev.detail ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {config && (
        <details style={{ marginTop: 16 }}>
          <summary>
            Garmin Developer Portal Endpoint URLs (this deployment)
          </summary>
          <pre className="code-block">
            {[
              `OAuth Redirect URI:   ${config.oauthCallbackUrl}`,
              `OAuth Start URL:      ${config.oauthStartUrl}`,
              `Unified Webhook URL:  ${config.unifiedWebhookUrl}`,
              `Push Webhook URL:     ${config.pushWebhookUrl}`,
              `Ping Webhook URL:     ${config.pingWebhookUrl}`,
              `Deregistration URL:   ${config.deregistrationWebhookUrl}`,
            ].join("\n")}
          </pre>
        </details>
      )}
    </section>
  );
}
