import { Webhook } from "lucide-react";
import { useI18n } from "../lib/i18n";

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

export function WebhookLogPanel({ events, config }: Props) {
  const { isThai, t } = useI18n();

  const fmtTimestamp = (ts: number): string =>
    new Date(ts).toLocaleTimeString(isThai ? "th-TH" : "en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

  return (
    <section className="card">
      <div className="section-header" style={{ marginBottom: 12 }}>
        <div>
          <p className="section-kicker">
            {t("Garmin Ingestion Audit Log", "บันทึกการซิงก์และ Webhook ของ Garmin")}
          </p>
          <h2 className="section-title">
            {t(
              "Recent Garmin Sync & Webhook Events",
              "เหตุการณ์การซิงก์ Garmin และ Webhook ล่าสุด",
            )}
          </h2>
          <p className="section-desc">
            {t(
              "Logs every real Garmin Personal API sync and every Garmin Connect Push/Ping/Deregistration webhook received at POST /api/garmin/webhooks.",
              "บันทึกการซิงก์ Garmin Personal API จริงทุกครั้งและทุก Webhook ที่ส่งมายัง POST /api/garmin/webhooks",
            )}
          </p>
        </div>
        <span className="pill">
          <Webhook size={14} />
          {events.length}{" "}
          {isThai
            ? "รายการล่าสุด"
            : `recent event${events.length === 1 ? "" : "s"}`}
        </span>
      </div>

      {events.length === 0 ? (
        <div className="empty-state">
          {t(
            "No Garmin syncs or webhook deliveries recorded yet for this user.",
            "ยังไม่มีประวัติการซิงก์ Garmin หรือ Webhook สำหรับบัญชีนี้",
          )}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="log-table">
            <thead>
              <tr>
                <th>{t("Time", "เวลา")}</th>
                <th>{t("Type", "ประเภท")}</th>
                <th>{t("Summary", "ชุดข้อมูล")}</th>
                <th>{t("Items", "จำนวน")}</th>
                <th>{t("Source", "แหล่งที่มา")}</th>
                <th>{t("Status", "สถานะ")}</th>
                <th>{t("Detail", "รายละเอียด")}</th>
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
                  <td style={{ color: "var(--muted)" }}>{ev.detail ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {config && (
        <details style={{ marginTop: 16 }}>
          <summary>
            {t(
              "Garmin Developer Portal Endpoint URLs (this deployment)",
              "URL ปลายทางสำหรับ Garmin Developer Portal (การติดตั้งนี้)",
            )}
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
