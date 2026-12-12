import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Activity,
  Bot,
  Loader2,
  MapPin,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  Wrench,
} from "lucide-react";
import { api } from "../../convex/_generated/api";

interface Props {
  userId: string;
  onOpenAccountSetup?: () => void;
}

const STARTER_PROMPTS = [
  {
    label: "Can I run 8km in Chiang Mai today?",
    text: "Based on my Garmin recovery and current Chiang Mai air quality, is it safe for me to run 8km outdoors today? What mask or timing should I use?",
  },
  {
    label: "Compare Chiang Mai stations",
    text: "Search and compare live air quality stations around Chiang Mai right now, and tell me which area has the cleanest air.",
  },
  {
    label: "วันนี้ค่าฝุ่นเชียงใหม่วิ่งได้ไหม?",
    text: "วันนี้ค่าฝุ่น PM2.5 ที่เชียงใหม่และค่าสุขภาพ Garmin ของฉันเป็นยังไงบ้าง ออกไปวิ่งกลางแจ้งได้ไหม?",
  },
  {
    label: "Log a mild dry throat",
    text: "Log a mild dry throat symptom right now. How does that change my air-quality plan?",
  },
];

function renderInlineMarkdown(text: string) {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderFormattedText(text: string) {
  const lines = text.split("\n");
  return lines.map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={i} style={{ height: 6 }} />;
    }
    if (/^#{1,4}\s+/.test(trimmed)) {
      const heading = trimmed.replace(/^#{1,4}\s+/, "");
      return (
        <div
          key={i}
          style={{
            fontWeight: 700,
            fontSize: "0.94rem",
            marginTop: 8,
            marginBottom: 4,
            color: "var(--text)",
          }}
        >
          {renderInlineMarkdown(heading)}
        </div>
      );
    }
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      const body = trimmed.replace(/^[-*]\s+/, "");
      return (
        <div key={i} className="chat-bullet">
          <span>•</span>
          <span>{renderInlineMarkdown(body)}</span>
        </div>
      );
    }
    return (
      <p key={i} style={{ margin: "2px 0" }}>
        {renderInlineMarkdown(trimmed)}
      </p>
    );
  });
}

export function AiCoachPanel({ userId, onOpenAccountSetup }: Props) {
  const agentState = useQuery(api.aiAgent.getAgentState, { userId });
  const aqiData = useQuery(api.airQuality.getPersonalizedAdvisory, { userId });
  const profileData = useQuery(api.profile.getProfileAndSymptoms, { userId });

  const sendMessage = useMutation(api.aiAgent.sendMessage);
  const clearConversation = useMutation(api.aiAgent.clearConversation);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const messages = agentState?.messages ?? [];
  const hasPending = messages.some((m) => m.status === "pending");

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, hasPending]);

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending || hasPending) return;
    setSending(true);
    setError(null);
    if (!overrideText) setInput("");
    try {
      await sendMessage({ userId, text });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to send message.",
      );
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    await clearConversation({ userId });
  };

  const reading = aqiData?.reading;
  const userContext = aqiData?.userContext;
  const profile = profileData?.profile;

  return (
    <section className="coach-layout">
      {/* Main Chat Panel */}
      <article className="card chat-card">
        <div className="section-header" style={{ marginBottom: 12 }}>
          <div>
            <p className="section-kicker">
              Tool-Calling AI Agent · Bilingual EN / ไทย
            </p>
            <h2 className="section-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Bot size={20} color="#0f766e" />
              doolae AI Coach
            </h2>
          </div>

          <div className="btn-row">
            <span
              className={`pill ${agentState?.geminiConfigured ? "pill-good" : "pill-warn"}`}
            >
              <Sparkles size={12} />
              {agentState?.geminiConfigured
                ? agentState.model
                : "GEMINI_API_KEY unset"}
            </span>
            {messages.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void handleClear()}
                title="Clear conversation"
              >
                <Trash2 size={13} />
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Starter Prompt Chips */}
        <div className="prompt-chips">
          {STARTER_PROMPTS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="prompt-chip"
              disabled={sending || hasPending}
              onClick={() => void handleSend(p.text)}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Message Thread */}
        <div className="chat-thread">
          {messages.length === 0 ? (
            <div className="empty-state" style={{ margin: "auto 0" }}>
              <Bot size={28} color="#0f766e" style={{ marginBottom: 8 }} />
              <div style={{ fontWeight: 700, color: "var(--text)", marginBottom: 4 }}>
                Ask doolae anything about today&apos;s air &amp; your body
              </div>
              <div style={{ maxWidth: 460, margin: "0 auto", fontSize: 13 }}>
                I can read your live Garmin HRV/RHR/SpO2, check &amp; compare
                real AQICN stations across Chiang Mai or Thailand, update your
                activity preferences, and log symptoms in English or ภาษาไทย. Gemini receives topic summaries and selected metrics. Names, contact details and private notes stay out of prompts. Use Health to add conditions.
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg._id}
                className={`chat-row ${msg.role === "user" ? "chat-row-user" : "chat-row-assistant"}`}
              >
                <div
                  className={`chat-bubble ${
                    msg.role === "user"
                      ? "chat-bubble-user"
                      : msg.status === "error"
                        ? "chat-bubble-error"
                        : "chat-bubble-assistant"
                  }`}
                >
                  {msg.toolCalls && msg.toolCalls.length > 0 && (
                    <div className="tool-pills">
                      {msg.toolCalls.map((tc, idx) => (
                        <span key={idx} className="tool-pill">
                          <Wrench size={11} />
                          <strong>{tc.name.replace(/_/g, " ")}:</strong>{" "}
                          {tc.summary}
                        </span>
                      ))}
                    </div>
                  )}

                  {msg.status === "pending" ? (
                    <div className="chat-pending">
                      <Loader2 size={15} className="spin" />
                      <span>
                        Analyzing Garmin metrics, live AQICN data &amp; tools...
                      </span>
                    </div>
                  ) : (
                    <div className="chat-content">
                      {renderFormattedText(msg.content)}
                    </div>
                  )}

                  <div className="chat-meta">
                    <span>
                      {msg.role === "user"
                        ? "You"
                        : `doolae${msg.model ? ` · ${msg.model}` : ""}`}
                    </span>
                    <span>
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="banner banner-danger" style={{ marginTop: 10 }}>
            <span>{error}</span>
          </div>
        )}

        {/* Composer */}
        <form
          className="chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
        >
          <input
            type="text"
            className="text-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask in English or ภาษาไทย (e.g. 'Compare Chiang Mai stations' or 'วันนี้วิ่งได้ไหม')..."
            disabled={sending || hasPending}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!input.trim() || sending || hasPending}
          >
            <Send size={15} />
            Send
          </button>
        </form>
      </article>

      {/* Live Context Sidebar */}
      <aside className="card coach-sidebar">
        <p className="section-kicker">Grounded Agent Context</p>
        <h3 className="section-title" style={{ fontSize: 16, marginBottom: 12 }}>
          Your dashboard context
        </h3>

        <div className="stack" style={{ gap: 12 }}>
          <div className="sidebar-block">
            <div className="meta-label" style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <MapPin size={12} /> Active Station
            </div>
            <div className="meta-value">
              {reading
                ? `${reading.stationName} · AQI ${reading.aqi}`
                : "No station loaded yet"}
            </div>
            {reading?.pm25 !== undefined && (
              <div className="sidebar-sub">
                PM2.5: {reading.pm25} · Temp: {reading.temperatureC ?? "—"}°C ·
                Humidity: {reading.humidityPct ?? "—"}%
              </div>
            )}
          </div>

          <div className="sidebar-block">
            <div className="meta-label" style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <Activity size={12} /> Garmin &amp; Sensitivity
            </div>
            <div className="meta-value">
              {userContext
                ? `${userContext.cardiopulmonarySensitivity.toUpperCase()} (Limit AQI ${userContext.recommendedAqiAlertThreshold})`
                : "Loading..."}
            </div>
            <div className="sidebar-sub">
              {userContext?.connected
                ? `RHR ${userContext.restingHrBpm ?? "—"} bpm · HRV ${userContext.hrvLastNightMs ?? "—"} ms · SpO2 ${userContext.spo2AvgPct ?? "—"}%`
                : "Connect Garmin (Personal API or OAuth 2.0) to add live biometrics."}
            </div>
          </div>

          <div className="sidebar-block">
            <div
              className="meta-label"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 6,
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <UserCheck size={12} /> Account &amp; Medical Record
              </span>
              {onOpenAccountSetup && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ padding: "2px 8px", fontSize: 11 }}
                  onClick={onOpenAccountSetup}
                >
                  Edit
                </button>
              )}
            </div>
            <div className="meta-value">
              {profile?.displayName
                ? `${profile.displayName}${profile.age ? ` · ${profile.age}y` : ""}`
                : "Guest (No account yet)"}
            </div>
            <div className="sidebar-sub">
              Conditions:{" "}
              {profile && profile.conditions.length > 0
                ? profile.conditions.map((c) => c.replace(/_/g, " ")).join(", ")
                : "None set"}{" "}
              · Mask: {profile?.preferredMask?.toUpperCase() ?? "N95"} · HEPA:{" "}
              {profile?.hasAirPurifier ? "Yes" : "No"}
            </div>
            {profile?.medications && (
              <div className="sidebar-sub" style={{ marginTop: 4 }}>
                <strong>Meds:</strong> {profile.medications}
              </div>
            )}
            {profile?.allergies && (
              <div className="sidebar-sub" style={{ marginTop: 2 }}>
                <strong>Allergies:</strong> {profile.allergies}
              </div>
            )}
            {profile?.fitnessGoals && (
              <div className="sidebar-sub" style={{ marginTop: 2 }}>
                <strong>Goals:</strong> {profile.fitnessGoals}
              </div>
            )}
            {profile?.dailyRoutineContext && (
              <div className="sidebar-sub" style={{ marginTop: 2 }}>
                <strong>Routine:</strong> {profile.dailyRoutineContext}
              </div>
            )}
            {profile?.aiCustomInstructions && (
              <div className="sidebar-sub" style={{ marginTop: 2 }}>
                <strong>AI Rules:</strong> {profile.aiCustomInstructions}
              </div>
            )}
          </div>

          <div className="sidebar-block">
            <div className="meta-label">Enabled Agent Tools</div>
            <ul className="reason-list" style={{ marginTop: 6, fontSize: 12.5 }}>
              <li>
                <code>fetch_city_air_quality</code> — pull any city/station live
              </li>
              <li>
                <code>search_local_stations</code> — compare local monitors
              </li>
              <li>
                <code>update_health_profile</code> — save activity &amp; gear
              </li>
              <li>
                <code>log_symptom_checkin</code> — log symptoms + vitals
              </li>
            </ul>
          </div>
        </div>
      </aside>
    </section>
  );
}
