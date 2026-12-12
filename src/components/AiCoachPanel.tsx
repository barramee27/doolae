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
import {
  translateConditionId,
  translateSensitivity,
  useI18n,
} from "../lib/i18n";

interface Props {
  userId: string;
  onOpenAccountSetup?: () => void;
}

const STARTER_PROMPTS = [
  {
    labelEn: "Can I run 8km in Chiang Mai today?",
    labelTh: "วันนี้วิ่ง 8 กม. ที่เชียงใหม่ได้ไหม?",
    textEn:
      "Based on my Garmin recovery and current Chiang Mai air quality, is it safe for me to run 8km outdoors today? What mask or timing should I use?",
    textTh:
      "จากค่าฟื้นตัว Garmin และค่าฝุ่นเชียงใหม่ตอนนี้ ฉันออกไปวิ่ง 8 กม. กลางแจ้งได้ไหม ควรใส่หน้ากากแบบไหนหรือวิ่งกี่โมงดี?",
  },
  {
    labelEn: "Compare Chiang Mai stations",
    labelTh: "เทียบค่าฝุ่นสถานีในเชียงใหม่",
    textEn:
      "Search and compare live air quality stations around Chiang Mai right now, and tell me which area has the cleanest air.",
    textTh:
      "ช่วยค้นหาและเปรียบเทียบสถานีตรวจวัดฝุ่นสดรอบเมืองเชียงใหม่ตอนนี้ และบอกว่าโซนไหนอากาศสะอาดที่สุด",
  },
  {
    labelEn: "Plan my family's outdoor safety",
    labelTh: "วางแผนดูแลผู้สูงอายุและครอบครัววันนี้",
    textEn:
      "Give me a clear outdoor safety plan for today based on live Chiang Mai PM2.5, including indoor HEPA guidance and mask recommendations.",
    textTh:
      "ช่วยวางแผนป้องกันฝุ่น PM2.5 วันนี้สำหรับครอบครัว รวมถึงคำแนะนำเครื่องฟอกอากาศ HEPA และหน้ากากที่เหมาะสม",
  },
  {
    labelEn: "Log asthma + dry throat",
    labelTh: "บันทึกหอบหืด + อาการคอแห้ง",
    textEn:
      "Please note in my health profile that I have mild asthma, and log a mild dry throat symptom right now. How does that change my air-quality plan?",
    textTh:
      "ช่วยอัปเดตโปรไฟล์สุขภาพว่าฉันมีหอบหืดเล็กน้อย และบันทึกอาการคอแห้งเล็กน้อยตอนนี้ แล้วบอกด้วยว่าแผนป้องกันฝุ่นของฉันควรปรับอย่างไร",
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
            color: "var(--navy)",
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
  const { isThai, t, formatTime } = useI18n();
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
        err instanceof Error
          ? err.message
          : t("Failed to send message.", "ส่งข้อความไม่สำเร็จ"),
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
              {t(
                "Tool-Calling AI Agent · Bilingual EN / ไทย",
                "ผู้ช่วย AI เรียกเครื่องมืออัตโนมัติ · ภาษาไทย / อังกฤษ",
              )}
            </p>
            <h2
              className="section-title"
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <Bot size={20} color="#0f766e" />
              {t("Doolae AI Coach", "โค้ช AI ดูแล (Doolae)")}
            </h2>
          </div>

          <div className="btn-row">
            <span
              className={`pill ${agentState?.geminiConfigured ? "pill-good" : "pill-warn"}`}
            >
              <Sparkles size={12} />
              {agentState?.geminiConfigured
                ? agentState.model
                : t("GEMINI_API_KEY unset", "ยังไม่ตั้งค่า GEMINI_API_KEY")}
            </span>
            {messages.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void handleClear()}
                title={t("Clear conversation", "ล้างประวัติแชท")}
              >
                <Trash2 size={13} />
                {t("Clear", "ล้างแชท")}
              </button>
            )}
          </div>
        </div>

        {/* Starter Prompt Chips */}
        <div className="prompt-chips">
          {STARTER_PROMPTS.map((p) => (
            <button
              key={p.labelEn}
              type="button"
              className="prompt-chip"
              disabled={sending || hasPending}
              onClick={() => void handleSend(isThai ? p.textTh : p.textEn)}
            >
              {isThai ? p.labelTh : p.labelEn}
            </button>
          ))}
        </div>

        {/* Message Thread */}
        <div className="chat-thread">
          {messages.length === 0 ? (
            <div className="empty-state" style={{ margin: "auto 0" }}>
              <Bot size={28} color="#0f766e" style={{ margin: "0 auto 8px" }} />
              <div
                style={{
                  fontWeight: 700,
                  color: "var(--navy)",
                  marginBottom: 4,
                }}
              >
                {t(
                  "Ask Doolae anything about today's air & your body",
                  "ถามโค้ช AI ดูแลได้ทุกเรื่องเกี่ยวกับฝุ่นวันนี้และสุขภาพของคุณ",
                )}
              </div>
              <div style={{ maxWidth: 460, margin: "0 auto", fontSize: 13 }}>
                {t(
                  "I can read your live Garmin HRV/RHR/SpO2, check & compare real AQICN stations across Chiang Mai or Thailand, update your health profile, and log symptoms — in English or Thai.",
                  "ฉันช่วยอ่านค่า Garmin HRV/RHR/SpO2 สด เทียบสถานีฝุ่น AQICN ทั่วเชียงใหม่และไทย อัปเดตโปรไฟล์สุขภาพ และบันทึกอาการของคุณได้ทันทีทั้งภาษาไทยและอังกฤษ",
                )}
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
                        {t(
                          "Analyzing Garmin metrics, live AQICN data & tools...",
                          "กำลังวิเคราะห์ค่า Garmin ข้อมูลฝุ่น AQICN สด และเครื่องมือ...",
                        )}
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
                        ? t("You", "คุณ")
                        : `Doolae${msg.model ? ` · ${msg.model}` : ""}`}
                    </span>
                    <span>{formatTime(msg.createdAt)}</span>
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
            placeholder={t(
              "Ask in English or Thai (e.g. 'Compare Chiang Mai stations')...",
              "พิมพ์ถามเป็นภาษาไทยหรืออังกฤษ (เช่น 'วันนี้วิ่งที่อ่างแก้วได้ไหม')...",
            )}
            disabled={sending || hasPending}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!input.trim() || sending || hasPending}
          >
            <Send size={15} />
            {t("Send", "ส่ง")}
          </button>
        </form>
      </article>

      {/* Live Context Sidebar */}
      <aside className="card coach-sidebar">
        <p className="section-kicker">
          {t("Grounded Agent Context", "ข้อมูลสดที่ AI ใช้ประกอบการตอบ")}
        </p>
        <h3 className="section-title" style={{ fontSize: 16, marginBottom: 12 }}>
          {t("What Gemini Sees Live", "บริบทเรียลไทม์ของ Gemini")}
        </h3>

        <div className="stack" style={{ gap: 12 }}>
          <div className="sidebar-block">
            <div
              className="meta-label"
              style={{ display: "flex", alignItems: "center", gap: 5 }}
            >
              <MapPin size={12} /> {t("Active Station", "สถานีที่ใช้งาน")}
            </div>
            <div className="meta-value">
              {reading
                ? `${reading.stationName} · AQI ${reading.aqi}`
                : t("No station loaded yet", "ยังไม่ได้โหลดสถานี")}
            </div>
            {reading?.pm25 !== undefined && (
              <div className="sidebar-sub">
                PM2.5: {reading.pm25} · {t("Temp", "อุณหภูมิ")}:{" "}
                {reading.temperatureC ?? "—"}°C · {t("Humidity", "ความชื้น")}:{" "}
                {reading.humidityPct ?? "—"}%
              </div>
            )}
          </div>

          <div className="sidebar-block">
            <div
              className="meta-label"
              style={{ display: "flex", alignItems: "center", gap: 5 }}
            >
              <Activity size={12} /> {t("Garmin & Sensitivity", "Garmin และความไว")}
            </div>
            <div className="meta-value">
              {userContext
                ? `${translateSensitivity(userContext.cardiopulmonarySensitivity, isThai)} (${t("Limit", "เกณฑ์")} AQI ${userContext.recommendedAqiAlertThreshold})`
                : t("Loading...", "กำลังโหลด...")}
            </div>
            <div className="sidebar-sub">
              {userContext?.connected
                ? `RHR ${userContext.restingHrBpm ?? "—"} bpm · HRV ${userContext.hrvLastNightMs ?? "—"} ms · SpO2 ${userContext.spo2AvgPct ?? "—"}%`
                : t(
                    "Connect Garmin (Personal API or OAuth 2.0) to add live biometrics.",
                    "เชื่อมต่อ Garmin เพื่อเพิ่มค่าชีพจร HRV และ SpO2 สดให้ AI",
                  )}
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
                <UserCheck size={12} />{" "}
                {t("Account & Medical Record", "บัญชีและข้อมูลการแพทย์")}
              </span>
              {onOpenAccountSetup && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ padding: "3px 9px", fontSize: 11, minHeight: 32 }}
                  onClick={onOpenAccountSetup}
                >
                  {t("Edit", "แก้ไข")}
                </button>
              )}
            </div>
            <div className="meta-value">
              {profile?.displayName
                ? `${profile.displayName}${profile.age ? ` · ${profile.age}${t("y", " ปี")}` : ""}`
                : t("Guest (No account yet)", "ผู้เยี่ยมชม (ยังไม่สร้างบัญชี)")}
            </div>
            <div className="sidebar-sub">
              {t("Conditions:", "โรค/ความเสี่ยง:")}{" "}
              {profile && profile.conditions.length > 0
                ? profile.conditions
                    .map((c) => translateConditionId(c, isThai))
                    .join(", ")
                : t("None set", "ยังไม่ได้ระบุ")}{" "}
              · {t("Mask:", "หน้ากาก:")}{" "}
              {profile?.preferredMask?.toUpperCase() ?? "N95"} · HEPA:{" "}
              {profile?.hasAirPurifier ? t("Yes", "มี") : t("No", "ไม่มี")}
            </div>
            {profile?.medications && (
              <div className="sidebar-sub" style={{ marginTop: 4 }}>
                <strong>{t("Meds:", "ยาประจำ:")}</strong> {profile.medications}
              </div>
            )}
            {profile?.allergies && (
              <div className="sidebar-sub" style={{ marginTop: 2 }}>
                <strong>{t("Allergies:", "อาการแพ้:")}</strong>{" "}
                {profile.allergies}
              </div>
            )}
            {profile?.fitnessGoals && (
              <div className="sidebar-sub" style={{ marginTop: 2 }}>
                <strong>{t("Goals:", "เป้าหมาย:")}</strong>{" "}
                {profile.fitnessGoals}
              </div>
            )}
            {profile?.dailyRoutineContext && (
              <div className="sidebar-sub" style={{ marginTop: 2 }}>
                <strong>{t("Routine:", "กิจวัตร:")}</strong>{" "}
                {profile.dailyRoutineContext}
              </div>
            )}
            {profile?.aiCustomInstructions && (
              <div className="sidebar-sub" style={{ marginTop: 2 }}>
                <strong>{t("AI Rules:", "คำสั่ง AI:")}</strong>{" "}
                {profile.aiCustomInstructions}
              </div>
            )}
          </div>

          <div className="sidebar-block">
            <div className="meta-label">
              {t("Enabled Agent Tools", "เครื่องมือที่ AI เรียกใช้ได้")}
            </div>
            <ul className="reason-list" style={{ marginTop: 6, fontSize: 12.5 }}>
              <li>
                <code>fetch_city_air_quality</code> —{" "}
                {t("pull any city/station live", "ดึงค่าฝุ่นเมือง/สถานีสด")}
              </li>
              <li>
                <code>search_local_stations</code> —{" "}
                {t("compare local monitors", "เทียบสถานีใกล้เคียง")}
              </li>
              <li>
                <code>update_health_profile</code> —{" "}
                {t("save conditions & gear", "บันทึกโรคและอุปกรณ์ป้องกัน")}
              </li>
              <li>
                <code>log_symptom_checkin</code> —{" "}
                {t("log symptoms + vitals", "บันทึกอาการพร้อมค่าชีพจร")}
              </li>
            </ul>
          </div>
        </div>
      </aside>
    </section>
  );
}
