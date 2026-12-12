import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Activity,
  Check,
  Edit3,
  HeartHandshake,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserCheck,
  Wind,
} from "lucide-react";
import { api } from "../../convex/_generated/api";
import {
  translateConditionId,
  translateSeverity,
  translateSymptomId,
  useI18n,
} from "../lib/i18n";

interface Props {
  userId: string;
  onOpenAccountSetup?: () => void;
}

const CONDITION_IDS = [
  "asthma",
  "allergic_rhinitis",
  "sensitive_lungs",
  "copd",
  "cardiovascular",
  "pregnancy",
  "sinusitis",
  "migraine",
] as const;

const ACTIVITIES = [
  { id: "runner", labelEn: "Runner", labelTh: "นักวิ่ง" },
  { id: "cyclist", labelEn: "Cyclist", labelTh: "ปั่นจักรยาน" },
  { id: "commuter", labelEn: "Commuter", labelTh: "เดินทางไปทำงาน" },
  { id: "indoor_focused", labelEn: "Mostly Indoors", labelTh: "อยู่ในอาคารเป็นหลัก" },
  { id: "general", labelEn: "General Active", labelTh: "กิจกรรมทั่วไป" },
] as const;

const MASKS = [
  { id: "n95", labelEn: "N95 (~88% cut)", labelTh: "N95 (ลด ~88%)" },
  { id: "kf94", labelEn: "KF94 (~84% cut)", labelTh: "KF94 (ลด ~84%)" },
  { id: "surgical", labelEn: "Surgical (~45% cut)", labelTh: "อนามัย (ลด ~45%)" },
  { id: "none", labelEn: "No Mask", labelTh: "ไม่ใส่หน้ากาก" },
] as const;

const SYMPTOM_IDS = [
  "feeling_great",
  "dry_throat",
  "cough",
  "eye_irritation",
  "headache",
  "shortness_of_breath",
  "fatigue",
] as const;

const SEVERITIES = ["none", "mild", "moderate", "severe"] as const;

export function HealthProfileAndExposurePanel({
  userId,
  onOpenAccountSetup,
}: Props) {
  const { isThai, t } = useI18n();
  const profileData = useQuery(api.profile.getProfileAndSymptoms, { userId });
  const aqiData = useQuery(api.airQuality.getPersonalizedAdvisory, { userId });

  const upsertProfile = useMutation(api.profile.upsertProfile);
  const logSymptom = useMutation(api.profile.logSymptom);
  const deleteSymptom = useMutation(api.profile.deleteSymptom);

  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([
    "dry_throat",
  ]);
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>("mild");
  const [symptomNote, setSymptomNote] = useState("");
  const [savingSymptom, setSavingSymptom] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const profile = profileData?.profile;
  const symptoms = profileData?.symptoms ?? [];
  const exposure = aqiData?.exposure;

  const flashSaved = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2200);
  };

  const toggleCondition = async (condId: string) => {
    if (!profile) return;
    const exists = profile.conditions.includes(condId);
    const next = exists
      ? profile.conditions.filter((c) => c !== condId)
      : [...profile.conditions, condId];
    await upsertProfile({ userId, conditions: next });
    flashSaved(
      t(
        "Health profile updated — AQI threshold recalculated.",
        "อัปเดตโปรไฟล์สุขภาพแล้ว — คำนวณเกณฑ์ AQI ใหม่เรียบร้อย",
      ),
    );
  };

  const toggleSymptomTag = (id: string) => {
    if (id === "feeling_great") {
      setSelectedSymptoms(["feeling_great"]);
      setSeverity("none");
      return;
    }
    setSelectedSymptoms((prev) => {
      const withoutGreat = prev.filter((s) => s !== "feeling_great");
      if (withoutGreat.includes(id)) {
        const next = withoutGreat.filter((s) => s !== id);
        return next.length > 0 ? next : ["feeling_great"];
      }
      if (severity === "none") setSeverity("mild");
      return [...withoutGreat, id];
    });
  };

  const handleLogSymptom = async () => {
    setSavingSymptom(true);
    try {
      await logSymptom({
        userId,
        symptoms: selectedSymptoms,
        severity: selectedSymptoms.includes("feeling_great")
          ? "none"
          : severity,
        note: symptomNote.trim() || undefined,
      });
      setSymptomNote("");
      flashSaved(
        t(
          "Symptom check-in saved with live AQI & Garmin snapshot.",
          "บันทึกอาการพร้อมค่า AQI และ Garmin ณ เวลาปัจจุบันแล้ว",
        ),
      );
    } finally {
      setSavingSymptom(false);
    }
  };

  return (
    <div className="stack">
      {savedNotice && (
        <div className="banner banner-good">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Check size={15} />
            {savedNotice}
          </span>
        </div>
      )}

      {/* PM2.5 Exposure Calculator */}
      <section className="card">
        <div className="section-header" style={{ marginBottom: 14 }}>
          <div>
            <p className="section-kicker">
              {t("WHO 24h Guideline Estimator", "เครื่องคำนวณปริมาณรับฝุ่นตามเกณฑ์ WHO")}
            </p>
            <h2
              className="section-title"
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <Wind size={19} color="#0f766e" />
              {t(
                "Daily PM2.5 Exposure & Protection Calculator",
                "คำนวณปริมาณรับฝุ่น PM2.5 และการป้องกันรายวัน",
              )}
            </h2>
            <p className="section-desc">
              {t(
                "Estimates your effective inhaled PM2.5 combining live outdoor PM2.5, your Garmin/profile outdoor minutes, home HEPA filtration, and mask choice.",
                "ประเมินปริมาณฝุ่น PM2.5 ที่ร่างกายได้รับจริง โดยรวมค่าฝุ่นภายนอกสด เวลาอยู่กลางแจ้ง เครื่องฟอกอากาศ HEPA และชนิดหน้ากากที่คุณเลือก",
              )}
            </p>
          </div>
          {exposure && (
            <span
              className={`pill ${
                exposure.whoMultiple <= 1
                  ? "pill-good"
                  : exposure.whoMultiple <= 2
                    ? "pill-warn"
                    : "pill-danger"
              }`}
            >
              {exposure.whoMultiple}×{" "}
              {t("WHO 24h limit (15 µg/m³)", "เกณฑ์ WHO 24 ชม. (15 µg/m³)")}
            </span>
          )}
        </div>

        {exposure && profile ? (
          <div className="stack" style={{ gap: 16 }}>
            <div className="exposure-grid">
              <div className="exposure-stat">
                <div className="meta-label">
                  {t("Outdoor PM2.5", "PM2.5 ภายนอก")}
                </div>
                <div className="exposure-num">
                  {exposure.outdoorPm25UgM3}{" "}
                  <span className="metric-unit">µg/m³</span>
                </div>
                <div className="sidebar-sub">
                  {t("Live ambient air", "อากาศภายนอกปัจจุบัน")}
                </div>
              </div>

              <div className="exposure-stat">
                <div className="meta-label">
                  {t("Effective 24h Avg", "ค่าเฉลี่ยรับจริง 24 ชม.")}
                </div>
                <div className="exposure-num">
                  {exposure.effectiveDailyAvgUgM3}{" "}
                  <span className="metric-unit">µg/m³</span>
                </div>
                <div className="sidebar-sub">
                  {t("With", "เมื่อใช้")}{" "}
                  {profile.preferredMask.toUpperCase()} +{" "}
                  {profile.hasAirPurifier
                    ? t("HEPA on", "เปิด HEPA")
                    : t("no HEPA", "ไม่มี HEPA")}
                </div>
              </div>

              <div className="exposure-stat">
                <div className="meta-label">
                  {t("Estimated Dose", "ปริมาณฝุ่นสะสม")}
                </div>
                <div className="exposure-num">
                  {exposure.protectedDailyUg}{" "}
                  <span className="metric-unit">
                    {t("µg/day", "µg/วัน")}
                  </span>
                </div>
                <div className="sidebar-sub">
                  {t("Unmasked:", "ไม่ป้องกัน:")} {exposure.unmaskedDailyUg} µg ·{" "}
                  <strong>-{exposure.exposureReductionPct}%</strong>{" "}
                  {t("cut", "ลดลง")}
                </div>
              </div>

              <div className="exposure-stat">
                <div className="meta-label">
                  {t("Relative Load", "เทียบเท่าการสูบบุหรี่")}
                </div>
                <div className="exposure-num">
                  ~{exposure.cigaretteEquivalent}{" "}
                  <span className="metric-unit">
                    {t("cig eq.", "มวน/วัน")}
                  </span>
                </div>
                <div className="sidebar-sub">
                  {t("Based on", "คำนวณจาก")} {exposure.outdoorMinutesUsed}{" "}
                  {t("outdoor min/day", "นาทีกลางแจ้ง/วัน")}
                </div>
              </div>
            </div>

            <div className="exposure-controls">
              <div>
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  {t("Mask Protection", "การป้องกันด้วยหน้ากาก")}
                </div>
                <div className="toggle-group">
                  {MASKS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`toggle-chip ${profile.preferredMask === m.id ? "toggle-chip-active" : ""}`}
                      onClick={() =>
                        void upsertProfile({ userId, preferredMask: m.id })
                      }
                    >
                      {isThai ? m.labelTh : m.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  {t("Indoor HEPA Air Purifier", "เครื่องฟอกอากาศ HEPA ในบ้าน")}
                </div>
                <div className="toggle-group">
                  <button
                    type="button"
                    className={`toggle-chip ${profile.hasAirPurifier ? "toggle-chip-active" : ""}`}
                    onClick={() =>
                      void upsertProfile({ userId, hasAirPurifier: true })
                    }
                  >
                    <ShieldCheck size={13} />
                    {t("HEPA Purifier On", "เปิดเครื่องฟอก HEPA")}
                  </button>
                  <button
                    type="button"
                    className={`toggle-chip ${!profile.hasAirPurifier ? "toggle-chip-active" : ""}`}
                    onClick={() =>
                      void upsertProfile({ userId, hasAirPurifier: false })
                    }
                  >
                    {t("No Purifier", "ไม่มีเครื่องฟอก")}
                  </button>
                </div>
              </div>

              <div>
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  {t("Planned Outdoor Time:", "เวลาที่อยู่กลางแจ้ง:")}{" "}
                  <strong>
                    {profile.outdoorMinutesPerDay}{" "}
                    {t("min/day", "นาที/วัน")}
                  </strong>
                </div>
                <input
                  type="range"
                  min={10}
                  max={240}
                  step={10}
                  value={profile.outdoorMinutesPerDay}
                  onChange={(e) =>
                    void upsertProfile({
                      userId,
                      outdoorMinutesPerDay: Number(e.target.value),
                    })
                  }
                  style={{ width: "100%", accentColor: "#0f766e" }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="empty-state">
            {t(
              "Refresh an AQICN station to calculate your live daily PM2.5 exposure.",
              "โหลดข้อมูลสถานี AQICN เพื่อคำนวณปริมาณการรับฝุ่น PM2.5 รายวันของคุณ",
            )}
          </div>
        )}
      </section>

      <section className="two-col">
        {/* Personal Health Profile */}
        <article className="card">
          <div className="section-header" style={{ marginBottom: 14 }}>
            <div>
              <p className="section-kicker">
                {t(
                  "Account, Medical Record & AI Context",
                  "บัญชี ประวัติการแพทย์ และบริบท AI",
                )}
              </p>
              <h2
                className="section-title"
                style={{ display: "flex", alignItems: "center", gap: 8 }}
              >
                <HeartHandshake size={18} color="#0f766e" />
                {t("Health Profile & Thresholds", "โปรไฟล์สุขภาพและเกณฑ์แจ้งเตือน")}
              </h2>
            </div>
            {onOpenAccountSetup && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onOpenAccountSetup}
              >
                <Edit3 size={13} />
                {profile?.displayName
                  ? t("Edit Medical Record", "แก้ไขประวัติสุขภาพ")
                  : t("Create Account", "สร้างบัญชี")}
              </button>
            )}
          </div>

          {profile ? (
            <div className="stack" style={{ gap: 16 }}>
              {/* Saved Account & Medical Record Summary */}
              <div className="account-summary-card">
                <div className="account-summary-head">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <UserCheck size={16} color="#0f766e" />
                    <strong>
                      {profile.displayName
                        ? `${profile.displayName}${profile.age ? `, ${profile.age} ${t("yrs", "ปี")}` : ""}`
                        : t("Account not set up yet", "ยังไม่ได้ตั้งค่าบัญชีสุขภาพ")}
                    </strong>
                    {profile.biologicalSex &&
                      profile.biologicalSex !== "prefer_not_to_say" && (
                        <span className="pill pill-info">
                          {profile.biologicalSex}
                        </span>
                      )}
                  </div>
                  {profile.email && (
                    <span className="da-muted" style={{ fontSize: 12 }}>
                      {profile.email}
                    </span>
                  )}
                </div>

                {profile.medications ||
                profile.allergies ||
                profile.medicalNotes ||
                profile.fitnessGoals ||
                profile.dailyRoutineContext ||
                profile.aiCustomInstructions ? (
                  <div className="account-summary-grid">
                    {profile.medications && (
                      <div>
                        <span className="meta-label">
                          {t("Medications / Inhalers", "ยาประจำ / ยาพ่น")}
                        </span>
                        <div className="account-summary-val">
                          {profile.medications}
                        </div>
                      </div>
                    )}
                    {profile.allergies && (
                      <div>
                        <span className="meta-label">
                          {t("Allergies & Triggers", "อาการแพ้และสิ่งกระตุ้น")}
                        </span>
                        <div className="account-summary-val">
                          {profile.allergies}
                        </div>
                      </div>
                    )}
                    {profile.medicalNotes && (
                      <div>
                        <span className="meta-label">
                          {t("Medical Record / Notes", "บันทึกแพทย์ / ประวัติสุขภาพ")}
                        </span>
                        <div className="account-summary-val">
                          {profile.medicalNotes}
                        </div>
                      </div>
                    )}
                    {profile.fitnessGoals && (
                      <div>
                        <span className="meta-label">
                          {t("Fitness Goals & Schedule", "เป้าหมายและตารางออกกำลังกาย")}
                        </span>
                        <div className="account-summary-val">
                          {profile.fitnessGoals}
                        </div>
                      </div>
                    )}
                    {profile.dailyRoutineContext && (
                      <div>
                        <span className="meta-label">
                          {t("Daily Routine & Commute", "กิจวัตรและการเดินทาง")}
                        </span>
                        <div className="account-summary-val">
                          {profile.dailyRoutineContext}
                        </div>
                      </div>
                    )}
                    {profile.aiCustomInstructions && (
                      <div>
                        <span className="meta-label">
                          {t("Custom AI Instructions", "คำสั่งเฉพาะสำหรับ AI")}
                        </span>
                        <div className="account-summary-val">
                          {profile.aiCustomInstructions}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    className="da-muted"
                    style={{ fontSize: 12.5, marginTop: 6 }}
                  >
                    {t(
                      "Add your age, medications, allergies, medical history, and daily routine so Gemini gives medically grounded, hyper-specific guidance.",
                      "เพิ่มอายุ ยาประจำ อาการแพ้ ประวัติสุขภาพ และกิจวัตรประจำวัน เพื่อให้ Gemini AI ให้คำแนะนำที่แม่นยำเฉพาะบุคคลยิ่งขึ้น",
                    )}
                  </div>
                )}
              </div>

              <div>
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  {t(
                    "Respiratory / Health Sensitivity Factors",
                    "ปัจจัยความไวของระบบทางเดินหายใจและสุขภาพ",
                  )}
                </div>
                <div className="toggle-group">
                  {CONDITION_IDS.map((cid) => {
                    const active = profile.conditions.includes(cid);
                    return (
                      <button
                        key={cid}
                        type="button"
                        className={`toggle-chip ${active ? "toggle-chip-active" : ""}`}
                        onClick={() => void toggleCondition(cid)}
                      >
                        {active && <Check size={12} />}
                        {translateConditionId(cid, isThai)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  {t("Primary Outdoor Activity Style", "รูปแบบกิจกรรมกลางแจ้งหลัก")}
                </div>
                <div className="toggle-group">
                  {ACTIVITIES.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      className={`toggle-chip ${profile.activityProfile === act.id ? "toggle-chip-active" : ""}`}
                      onClick={() =>
                        void upsertProfile({ userId, activityProfile: act.id })
                      }
                    >
                      {isThai ? act.labelTh : act.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              <div className="two-col" style={{ gap: 12 }}>
                <div>
                  <div className="meta-label" style={{ marginBottom: 6 }}>
                    {t("AI Coach Language", "ภาษาของโค้ช AI")}
                  </div>
                  <div className="toggle-group">
                    {(
                      [
                        { id: "auto", label: t("Auto EN/TH", "อัตโนมัติ") },
                        { id: "en", label: "English" },
                        { id: "th", label: "ไทย" },
                      ] as const
                    ).map((langOpt) => (
                      <button
                        key={langOpt.id}
                        type="button"
                        className={`toggle-chip ${profile.preferredLanguage === langOpt.id ? "toggle-chip-active" : ""}`}
                        onClick={() =>
                          void upsertProfile({
                            userId,
                            preferredLanguage: langOpt.id,
                          })
                        }
                      >
                        {langOpt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="meta-label" style={{ marginBottom: 6 }}>
                    {t("Custom Max AQI Alert Ceiling", "เพดานแจ้งเตือน AQI สูงสุด")}
                  </div>
                  <div className="toggle-group">
                    {[
                      { val: null, label: t("Auto", "อัตโนมัติ") },
                      { val: 50, label: "50" },
                      { val: 75, label: "75" },
                      { val: 100, label: "100" },
                    ].map((opt) => {
                      const active =
                        (profile.customAqiCeiling ?? null) === opt.val;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          className={`toggle-chip ${active ? "toggle-chip-active" : ""}`}
                          onClick={() =>
                            void upsertProfile({
                              userId,
                              customAqiCeiling: opt.val,
                            })
                          }
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="empty-state">
              {t("Loading health profile...", "กำลังโหลดโปรไฟล์สุขภาพ...")}
            </div>
          )}
        </article>

        {/* 1-Tap Symptom Check-in */}
        <article className="card">
          <div className="section-header" style={{ marginBottom: 14 }}>
            <div>
              <p className="section-kicker">
                {t("Airway & Haze Journal", "บันทึกอาการและผลกระทบจากฝุ่น")}
              </p>
              <h2
                className="section-title"
                style={{ display: "flex", alignItems: "center", gap: 8 }}
              >
                <Stethoscope size={18} color="#0f766e" />
                {t("1-Tap Symptom Check-in", "เช็กอินอาการในคลิกเดียว")}
              </h2>
            </div>
          </div>

          <div className="stack" style={{ gap: 12 }}>
            <div>
              <div className="meta-label" style={{ marginBottom: 6 }}>
                {t("How are you feeling right now?", "ตอนนี้คุณรู้สึกอย่างไรบ้าง?")}
              </div>
              <div className="toggle-group">
                {SYMPTOM_IDS.map((sid) => {
                  const active = selectedSymptoms.includes(sid);
                  return (
                    <button
                      key={sid}
                      type="button"
                      className={`toggle-chip ${active ? "toggle-chip-active" : ""}`}
                      onClick={() => toggleSymptomTag(sid)}
                    >
                      {translateSymptomId(sid, isThai)}
                    </button>
                  );
                })}
              </div>
            </div>

            {!selectedSymptoms.includes("feeling_great") && (
              <div>
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  {t("Severity", "ระดับความรุนแรง")}
                </div>
                <div className="toggle-group">
                  {(["mild", "moderate", "severe"] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      className={`toggle-chip ${severity === sev ? "toggle-chip-active" : ""}`}
                      onClick={() => setSeverity(sev)}
                    >
                      {translateSeverity(sev, isThai)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="input-group">
              <input
                type="text"
                className="text-input"
                value={symptomNote}
                onChange={(e) => setSymptomNote(e.target.value)}
                placeholder={t(
                  "Optional note (e.g., after 30 min commute in Nimman)",
                  "หมายเหตุเพิ่มเติม (เช่น หลังขี่รถผ่านนิมมาน 30 นาที)",
                )}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={savingSymptom}
                onClick={() => void handleLogSymptom()}
              >
                <Activity size={14} />
                {savingSymptom
                  ? t("Logging...", "กำลังบันทึก...")
                  : t("Log Check-in", "บันทึกอาการ")}
              </button>
            </div>

            {symptoms.length > 0 && (
              <div className="symptom-history">
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  {t(
                    "Recent Check-ins (with AQI & Garmin snapshot)",
                    "ประวัติการเช็กอินล่าสุด (พร้อมค่า AQI และ Garmin)",
                  )}
                </div>
                <div className="stack" style={{ gap: 8 }}>
                  {symptoms.slice(0, 5).map((item) => (
                    <div key={item._id} className="symptom-item">
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>
                          {item.symptoms
                            .map((s) => translateSymptomId(s, isThai))
                            .join(", ")}{" "}
                          <span
                            className={`pill ${
                              item.severity === "severe"
                                ? "pill-danger"
                                : item.severity === "moderate" ||
                                    item.severity === "mild"
                                  ? "pill-warn"
                                  : "pill-good"
                            }`}
                            style={{ padding: "2px 8px", fontSize: 11 }}
                          >
                            {translateSeverity(item.severity, isThai)}
                          </span>
                        </div>
                        <div className="sidebar-sub">
                          {new Date(item.loggedAt).toLocaleString(
                            isThai ? "th-TH" : "en-GB",
                            {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )}
                          {item.aqiAtTime !== undefined
                            ? ` · AQI ${item.aqiAtTime}`
                            : ""}
                          {item.hrvAtTime !== undefined
                            ? ` · HRV ${item.hrvAtTime}ms`
                            : ""}
                          {item.spo2AtTime !== undefined
                            ? ` · SpO2 ${item.spo2AtTime}%`
                            : ""}
                          {item.note ? ` · "${item.note}"` : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: "6px 8px", minHeight: 36 }}
                        onClick={() =>
                          void deleteSymptom({ userId, symptomId: item._id })
                        }
                        title={t("Delete check-in", "ลบรายการ")}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
