import { useEffect, useState } from "react";
import { useAction, useMutation } from "convex/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  HeartPulse,
  LogIn,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { api } from "../../convex/_generated/api";
import { translateConditionId, useI18n } from "../lib/i18n";
import { DoolaeLogoMark } from "./HugCoeurArtwork";

const MEDICAL_CONDITION_IDS = [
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
  { id: "commuter", labelEn: "Daily Commuter", labelTh: "เดินทางทุกวัน" },
  { id: "indoor_focused", labelEn: "Mostly Indoors", labelTh: "อยู่ในอาคารเป็นหลัก" },
  { id: "general", labelEn: "General Active", labelTh: "กิจกรรมทั่วไป" },
] as const;

const MASKS = [
  { id: "n95", labelEn: "N95", labelTh: "N95" },
  { id: "kf94", labelEn: "KF94", labelTh: "KF94" },
  { id: "surgical", labelEn: "Surgical", labelTh: "หน้ากากอนามัย" },
  { id: "none", labelEn: "None", labelTh: "ไม่ใส่" },
] as const;

const HOME_CITIES = [
  { value: "chiang-mai", labelEn: "Chiang Mai", labelTh: "เชียงใหม่" },
  {
    value: "thailand/chiangmai/city-hall",
    labelEn: "Chiang Mai — City Hall",
    labelTh: "เชียงใหม่ — ศูนย์ราชการ",
  },
  {
    value: "thailand/chiangmai/yupparaj-wittayalai-school",
    labelEn: "Chiang Mai — Yupparaj",
    labelTh: "เชียงใหม่ — ร.ร.ยุพราชฯ",
  },
  { value: "chiang-rai", labelEn: "Chiang Rai", labelTh: "เชียงราย" },
  { value: "bangkok", labelEn: "Bangkok", labelTh: "กรุงเทพฯ" },
  { value: "phuket", labelEn: "Phuket", labelTh: "ภูเก็ต" },
] as const;

export interface AccountProfileSnapshot {
  userId: string;
  email?: string;
  displayName?: string;
  age?: number;
  biologicalSex?: "male" | "female" | "other" | "prefer_not_to_say";
  preferredLocation: string;
  preferredLanguage: "auto" | "en" | "th";
  conditions: string[];
  medications?: string;
  allergies?: string;
  medicalNotes?: string;
  smokingStatus?: "never" | "former" | "current";
  emergencyContact?: string;
  activityProfile:
    | "runner"
    | "cyclist"
    | "commuter"
    | "indoor_focused"
    | "general";
  fitnessGoals?: string;
  dailyRoutineContext?: string;
  aiCustomInstructions?: string;
  hasAirPurifier: boolean;
  preferredMask: "n95" | "kf94" | "surgical" | "none";
  outdoorMinutesPerDay: number;
  customAqiCeiling?: number;
  onboardingCompleted?: boolean;
}

interface Props {
  open: boolean;
  userId: string;
  profile: AccountProfileSnapshot | undefined;
  hasEmailPassword: boolean;
  isEditing: boolean;
  onClose: () => void;
  onSwitchAccount: (nextUserId: string) => void;
}

export function AccountSetupModal({
  open,
  userId,
  profile,
  hasEmailPassword,
  isEditing,
  onClose,
  onSwitchAccount,
}: Props) {
  const { isThai, t } = useI18n();
  const upsertProfile = useMutation(api.profile.upsertProfile);
  const setEmailPassword = useAction(api.profile.setEmailPassword);
  const signInByEmail = useAction(api.profile.signInByEmail);
  const refreshAirQuality = useAction(api.airQuality.refreshAirQuality);

  const [mode, setMode] = useState<"create" | "signin">("create");
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Account & Basics
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [age, setAge] = useState("");
  const [biologicalSex, setBiologicalSex] = useState<
    "" | "male" | "female" | "other" | "prefer_not_to_say"
  >("");
  const [preferredLocation, setPreferredLocation] = useState("chiang-mai");
  const [preferredLanguage, setPreferredLanguage] = useState<
    "auto" | "en" | "th"
  >("auto");

  // Step 2: Medical Record
  const [conditions, setConditions] = useState<string[]>([]);
  const [medications, setMedications] = useState("");
  const [allergies, setAllergies] = useState("");
  const [smokingStatus, setSmokingStatus] = useState<
    "" | "never" | "former" | "current"
  >("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");

  // Step 3: AI Precision Context
  const [activityProfile, setActivityProfile] = useState<
    "runner" | "cyclist" | "commuter" | "indoor_focused" | "general"
  >("runner");
  const [preferredMask, setPreferredMask] = useState<
    "n95" | "kf94" | "surgical" | "none"
  >("n95");
  const [hasAirPurifier, setHasAirPurifier] = useState(true);
  const [outdoorMinutesPerDay, setOutdoorMinutesPerDay] = useState(60);
  const [customAqiCeiling, setCustomAqiCeiling] = useState<number | null>(null);
  const [fitnessGoals, setFitnessGoals] = useState("");
  const [dailyRoutineContext, setDailyRoutineContext] = useState("");
  const [aiCustomInstructions, setAiCustomInstructions] = useState("");

  // Sign-in state
  const [signInEmail, setSignInEmail] = useState("");
  const [signInPassword, setSignInPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !profile) return;
    setDisplayName(profile.displayName ?? "");
    setEmail(profile.email ?? "");
    setAccountPassword("");
    setSignInPassword("");
    setAge(profile.age !== undefined ? String(profile.age) : "");
    setBiologicalSex(profile.biologicalSex ?? "");
    setPreferredLocation(profile.preferredLocation || "chiang-mai");
    setPreferredLanguage(profile.preferredLanguage ?? "auto");
    setConditions(profile.conditions ?? []);
    setMedications(profile.medications ?? "");
    setAllergies(profile.allergies ?? "");
    setSmokingStatus(profile.smokingStatus ?? "");
    setMedicalNotes(profile.medicalNotes ?? "");
    setEmergencyContact(profile.emergencyContact ?? "");
    setActivityProfile(profile.activityProfile ?? "runner");
    setPreferredMask(profile.preferredMask ?? "n95");
    setHasAirPurifier(profile.hasAirPurifier ?? true);
    setOutdoorMinutesPerDay(profile.outdoorMinutesPerDay ?? 60);
    setCustomAqiCeiling(profile.customAqiCeiling ?? null);
    setFitnessGoals(profile.fitnessGoals ?? "");
    setDailyRoutineContext(profile.dailyRoutineContext ?? "");
    setAiCustomInstructions(profile.aiCustomInstructions ?? "");
    setError(null);
    setMode("create");
    setStep(1);
  }, [open, profile]);

  if (!open) return null;

  const toggleCondition = (id: string) => {
    setConditions((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id],
    );
  };

  const parsedAge = age.trim() ? Number(age.trim()) : undefined;
  const ageValid =
    parsedAge === undefined ||
    (Number.isFinite(parsedAge) && parsedAge >= 1 && parsedAge <= 120);

  const filledSignals = [
    Boolean(displayName.trim()),
    parsedAge !== undefined && ageValid,
    conditions.length > 0 ||
      Boolean(medicalNotes.trim()) ||
      Boolean(medications.trim()) ||
      Boolean(allergies.trim()),
    Boolean(fitnessGoals.trim()) || Boolean(dailyRoutineContext.trim()),
    Boolean(aiCustomInstructions.trim()) || Boolean(smokingStatus),
  ].filter(Boolean).length;
  const precisionPct = Math.min(100, 20 + filledSignals * 16);

  const normalizedEmail = email.trim().toLowerCase();
  const needsEmailPassword =
    Boolean(normalizedEmail) &&
    (!hasEmailPassword || normalizedEmail !== (profile?.email ?? ""));

  const handleSaveAccount = async () => {
    if (!displayName.trim()) {
      setError(
        t(
          "Please enter your name so Doolae AI can personalize your guidance.",
          "กรุณากรอกชื่อหรือชื่อเล่น เพื่อให้ Doolae AI ปรับคำแนะนำเฉพาะคุณ",
        ),
      );
      setStep(1);
      return;
    }
    if (!ageValid) {
      setError(
        t(
          "Please enter a valid age between 1 and 120.",
          "กรุณากรอกอายุที่ถูกต้องระหว่าง 1 ถึง 120 ปี",
        ),
      );
      setStep(1);
      return;
    }
    if (needsEmailPassword && accountPassword.length < 8) {
      setError(
        "Please set a password (at least 8 characters) to protect email sign-in for your medical record.",
      );
      setStep(1);
      return;
    }
    if (accountPassword.length > 0 && accountPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      setStep(1);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (normalizedEmail && accountPassword.length >= 8) {
        await setEmailPassword({
          userId,
          email: normalizedEmail,
          password: accountPassword,
        });
      }

      await upsertProfile({
        userId,
        displayName: displayName.trim(),
        email: normalizedEmail || null,
        age: parsedAge !== undefined ? Math.round(parsedAge) : null,
        biologicalSex: biologicalSex || null,
        preferredLocation: preferredLocation.trim() || "chiang-mai",
        preferredLanguage,
        conditions,
        medications: medications.trim() || null,
        allergies: allergies.trim() || null,
        smokingStatus: smokingStatus || null,
        medicalNotes: medicalNotes.trim() || null,
        emergencyContact: emergencyContact.trim() || null,
        activityProfile,
        preferredMask,
        hasAirPurifier,
        outdoorMinutesPerDay,
        customAqiCeiling,
        fitnessGoals: fitnessGoals.trim() || null,
        dailyRoutineContext: dailyRoutineContext.trim() || null,
        aiCustomInstructions: aiCustomInstructions.trim() || null,
        onboardingCompleted: true,
      });

      if (
        preferredLocation.trim() &&
        preferredLocation.trim() !== profile?.preferredLocation
      ) {
        void refreshAirQuality({
          userId,
          location: preferredLocation.trim(),
        }).catch(() => {});
      }

      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Failed to save your account.", "บันทึกบัญชีไม่สำเร็จ"),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signInEmail.trim() || !signInPassword) {
      setError(
        t(
          "Enter both your account email address and password.",
          "กรุณากรอกทั้งอีเมลและรหัสผ่านบัญชีของคุณ",
        ),
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await signInByEmail({
        email: signInEmail.trim(),
        password: signInPassword,
      });
      if (!res.found) {
        setError(res.error);
        return;
      }
      setSignInPassword("");
      onSwitchAccount(res.userId);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Sign-in failed.", "เข้าสู่ระบบไม่สำเร็จ"),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div className="modal-card">
        {/* Top Modal Header */}
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ color: "var(--teal)" }}>
              <DoolaeLogoMark size={32} />
            </span>
            <div>
              <h2
                id="account-modal-title"
                style={{ margin: 0, fontSize: "1.12rem" }}
              >
                {isEditing
                  ? t(
                      "Account, Medical Record & AI Context",
                      "บัญชี ประวัติการแพทย์ และบริบท AI",
                    )
                  : t(
                      "Create Your Doolae Health Account",
                      "สร้างบัญชีสุขภาพ Doolae ดูแล",
                    )}
              </h2>
              <div className="da-muted" style={{ fontSize: "0.8rem" }}>
                {t(
                  "Share your age, medical record & daily context so Gemini gives truly precise answers",
                  "ระบุอายุ ประวัติการแพทย์ และกิจวัตรประจำวัน เพื่อให้ Gemini AI ให้คำแนะนำที่แม่นยำเฉพาะคุณ",
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="da-icon-circle"
            onClick={onClose}
            aria-label={t("Close modal", "ปิดหน้าต่าง")}
          >
            <X size={16} />
          </button>
        </div>

        {/* Create vs Sign In Mode Switcher */}
        <div className="modal-mode-bar">
          <button
            type="button"
            className={`toggle-chip ${mode === "create" ? "toggle-chip-active" : ""}`}
            onClick={() => {
              setMode("create");
              setError(null);
            }}
          >
            <UserPlus size={13} />
            {isEditing
              ? t("Edit Profile & Medical Record", "แก้ไขโปรไฟล์และประวัติสุขภาพ")
              : t("Create Account", "สร้างบัญชีใหม่")}
          </button>
          <button
            type="button"
            className={`toggle-chip ${mode === "signin" ? "toggle-chip-active" : ""}`}
            onClick={() => {
              setMode("signin");
              setError(null);
            }}
          >
            <LogIn size={13} />
            {t("Sign In by Email", "เข้าสู่ระบบด้วยอีเมล")}
          </button>
          <div style={{ marginLeft: "auto" }} className="pill pill-good">
            <Sparkles size={11} />
            {t("AI Precision:", "ความแม่นยำ AI:")} {precisionPct}%
          </div>
        </div>

        {error && (
          <div
            className="alert-banner alert-danger"
            style={{ margin: "0 0 12px" }}
          >
            {error}
          </div>
        )}

        {mode === "signin" ? (
          <form onSubmit={(e) => void handleSignIn(e)} className="modal-body">
            <div className="account-info-box">
              {t(
                "Enter your email and password to restore your medical record, Garmin connection, symptom journal, and Gemini AI chat history. Accounts created before passwords were required must first set a password from Edit Profile on the device where they are signed in.",
                "กรอกอีเมลและรหัสผ่านเพื่อเรียกคืนประวัติการแพทย์ การเชื่อมต่อ Garmin บันทึกอาการ และประวัติแชท AI (บัญชีที่สร้างก่อนระบบรหัสผ่านต้องตั้งรหัสผ่านจากหน้าแก้ไขโปรไฟล์บนอุปกรณ์ที่เข้าสู่ระบบอยู่ก่อน)",
              )}
            </div>
            <label className="form-field">
              <span className="profile-label">
                {t("Account Email Address", "อีเมลบัญชีของคุณ")}
              </span>
              <input
                type="email"
                className="input"
                autoComplete="email"
                placeholder="you@example.com"
                value={signInEmail}
                onChange={(e) => setSignInEmail(e.target.value)}
                required
              />
            </label>
            <label className="form-field">
              <span className="profile-label">
                {t("Password", "รหัสผ่าน")}
              </span>
              <input
                type="password"
                className="input"
                autoComplete="current-password"
                placeholder={t(
                  "Enter your account password",
                  "กรอกรหัสผ่านบัญชีของคุณ",
                )}
                value={signInPassword}
                onChange={(e) => setSignInPassword(e.target.value)}
                required
              />
            </label>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
              >
                {t("Cancel", "ยกเลิก")}
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <LogIn size={14} />
                {busy
                  ? t("Loading Account...", "กำลังโหลดบัญชี...")
                  : t("Sign In & Load Profile", "เข้าสู่ระบบและโหลดโปรไฟล์")}
              </button>
            </div>
          </form>
        ) : (
          <div className="modal-body">
            {/* 3-Step Navigation Pills */}
            <div className="wizard-steps">
              <button
                type="button"
                className={`wizard-step ${step === 1 ? "wizard-step-active" : step > 1 ? "wizard-step-done" : ""}`}
                onClick={() => setStep(1)}
              >
                <span className="wizard-num">
                  {step > 1 ? <Check size={12} /> : "1"}
                </span>
                <span>{t("Account & Basics", "ข้อมูลพื้นฐาน")}</span>
              </button>
              <button
                type="button"
                className={`wizard-step ${step === 2 ? "wizard-step-active" : step > 2 ? "wizard-step-done" : ""}`}
                onClick={() => setStep(2)}
              >
                <span className="wizard-num">
                  {step > 2 ? <Check size={12} /> : "2"}
                </span>
                <span>{t("Medical Record", "ประวัติการแพทย์")}</span>
              </button>
              <button
                type="button"
                className={`wizard-step ${step === 3 ? "wizard-step-active" : ""}`}
                onClick={() => setStep(3)}
              >
                <span className="wizard-num">3</span>
                <span>{t("AI Precision Context", "บริบทเฉพาะบุคคล")}</span>
              </button>
            </div>

            {/* STEP 1: ACCOUNT & BASICS */}
            {step === 1 && (
              <div className="form-stack">
                <div className="form-grid-2">
                  <label className="form-field">
                    <span className="profile-label">
                      {t("Your Name / Nickname *", "ชื่อหรือชื่อเล่น *")}
                    </span>
                    <input
                      type="text"
                      className="input"
                      placeholder={t("e.g. Mint, Beam, Alex", "เช่น มิ้นต์, บีม, อเล็กซ์")}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                    />
                  </label>
                  <label className="form-field">
                    <span className="profile-label">
                      {t("Email (optional — for Sign In)", "อีเมล (ไม่บังคับ — สำหรับเข้าสู่ระบบ)")}
                    </span>
                    <input
                      type="email"
                      className="input"
                      autoComplete="email"
                      placeholder="mint@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                </div>

                {normalizedEmail && (
                  <label className="form-field">
                    <span className="profile-label">
                      {needsEmailPassword
                        ? t(
                            "Account Password * (min 8 chars — protects email sign-in)",
                            "รหัสผ่านบัญชี * (อย่างน้อย 8 ตัวอักษร — ปกป้องการเข้าสู่ระบบด้วยอีเมล)",
                          )
                        : t(
                            "New Password (optional — leave blank to keep current)",
                            "รหัสผ่านใหม่ (ไม่บังคับ — เว้นว่างเพื่อใช้รหัสผ่านเดิม)",
                          )}
                    </span>
                    <input
                      type="password"
                      className="input"
                      autoComplete="new-password"
                      minLength={8}
                      placeholder={
                        needsEmailPassword
                          ? t(
                              "Create a password (at least 8 characters)",
                              "ตั้งรหัสผ่าน (อย่างน้อย 8 ตัวอักษร)",
                            )
                          : t(
                              "Leave blank to keep your current password",
                              "เว้นว่างไว้เพื่อใช้รหัสผ่านเดิม",
                            )
                      }
                      value={accountPassword}
                      onChange={(e) => setAccountPassword(e.target.value)}
                    />
                  </label>
                )}

                <div className="form-grid-2">
                  <label className="form-field">
                    <span className="profile-label">
                      {t("Age (years)", "อายุ (ปี)")}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      className="input"
                      placeholder={t("e.g. 28", "เช่น 28")}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                    />
                    {parsedAge !== undefined && parsedAge >= 65 && (
                      <span className="field-hint">
                        {t(
                          "Age 65+ automatically tightens PM2.5 cardiopulmonary alert thresholds.",
                          "อายุ 65 ปีขึ้นไป ระบบจะปรับเกณฑ์เตือนฝุ่น PM2.5 ให้เข้มงวดขึ้นโดยอัตโนมัติ",
                        )}
                      </span>
                    )}
                    {parsedAge !== undefined && parsedAge > 0 && parsedAge <= 12 && (
                      <span className="field-hint">
                        {t(
                          "Developing airways — Doolae will automatically tighten PM2.5 protection thresholds.",
                          "ทางเดินหายใจเด็กยังพัฒนาไม่เต็มที่ — ระบบจะปรับเกณฑ์ป้องกันให้เข้มงวดขึ้น",
                        )}
                      </span>
                    )}
                  </label>

                  <label className="form-field">
                    <span className="profile-label">
                      {t("Biological Sex (optional)", "เพศ (ไม่บังคับ)")}
                    </span>
                    <select
                      className="input"
                      value={biologicalSex}
                      onChange={(e) =>
                        setBiologicalSex(
                          e.target.value as
                            | ""
                            | "male"
                            | "female"
                            | "other"
                            | "prefer_not_to_say",
                        )
                      }
                    >
                      <option value="">
                        {t("Prefer not to say", "ไม่ระบุ")}
                      </option>
                      <option value="female">{t("Female", "หญิง")}</option>
                      <option value="male">{t("Male", "ชาย")}</option>
                      <option value="other">{t("Other", "อื่น ๆ")}</option>
                    </select>
                  </label>
                </div>

                <div className="form-grid-2">
                  <label className="form-field">
                    <span className="profile-label">
                      {t("Primary City / Station", "เมือง / สถานีหลัก")}
                    </span>
                    <select
                      className="input"
                      value={
                        HOME_CITIES.some((c) => c.value === preferredLocation)
                          ? preferredLocation
                          : "chiang-mai"
                      }
                      onChange={(e) => setPreferredLocation(e.target.value)}
                    >
                      {HOME_CITIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {isThai ? c.labelTh : c.labelEn}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="form-field">
                    <span className="profile-label">
                      {t("AI Coach Language", "ภาษาของโค้ช AI")}
                    </span>
                    <div className="chip-wrap">
                      {(
                        [
                          { id: "auto", label: t("Auto EN/TH", "อัตโนมัติ") },
                          { id: "en", label: "English" },
                          { id: "th", label: "ไทย" },
                        ] as const
                      ).map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          className={`toggle-chip ${preferredLanguage === l.id ? "toggle-chip-active" : ""}`}
                          onClick={() => setPreferredLanguage(l.id)}
                        >
                          {l.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: MEDICAL RECORD */}
            {step === 2 && (
              <div className="form-stack">
                <div className="form-field">
                  <span className="profile-label">
                    <HeartPulse
                      size={12}
                      style={{ marginRight: 4, verticalAlign: "-2px" }}
                    />
                    {t(
                      "Medical Conditions & Respiratory Sensitivities",
                      "โรคประจำตัวและความไวทางเดินหายใจ",
                    )}
                  </span>
                  <div className="chip-wrap">
                    {MEDICAL_CONDITION_IDS.map((cid) => {
                      const active = conditions.includes(cid);
                      return (
                        <button
                          key={cid}
                          type="button"
                          className={`toggle-chip ${active ? "toggle-chip-active" : ""}`}
                          onClick={() => toggleCondition(cid)}
                        >
                          {translateConditionId(cid, isThai)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="form-grid-2">
                  <label className="form-field">
                    <span className="profile-label">
                      {t("Current Medications / Inhalers", "ยาประจำ / ยาพ่น")}
                    </span>
                    <input
                      type="text"
                      className="input"
                      placeholder={t(
                        "e.g. Symbicort daily, Ventolin rescue inhaler",
                        "เช่น ยาพ่น Ventolin, ยาแก้แพ้ Cetirizine",
                      )}
                      value={medications}
                      onChange={(e) => setMedications(e.target.value)}
                    />
                  </label>

                  <label className="form-field">
                    <span className="profile-label">
                      {t("Known Allergies & Air Triggers", "อาการแพ้และสิ่งกระตุ้น")}
                    </span>
                    <input
                      type="text"
                      className="input"
                      placeholder={t(
                        "e.g. Biomass smoke, PM2.5 haze, dust mites",
                        "เช่น ควันไฟป่า ฝุ่น PM2.5 ไรฝุ่น เกสรดอกไม้",
                      )}
                      value={allergies}
                      onChange={(e) => setAllergies(e.target.value)}
                    />
                  </label>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <span className="profile-label">
                      {t("Smoking / Vaping History", "ประวัติการสูบบุหรี่")}
                    </span>
                    <div className="chip-wrap">
                      {(
                        [
                          { id: "never", labelEn: "Never", labelTh: "ไม่เคยสูบ" },
                          { id: "former", labelEn: "Former", labelTh: "เคยสูบ" },
                          { id: "current", labelEn: "Current", labelTh: "สูบอยู่" },
                        ] as const
                      ).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className={`toggle-chip ${smokingStatus === s.id ? "toggle-chip-active" : ""}`}
                          onClick={() => setSmokingStatus(s.id)}
                        >
                          {isThai ? s.labelTh : s.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="form-field">
                    <span className="profile-label">
                      {t("Emergency Contact (optional)", "ผู้ติดต่อฉุกเฉิน (ไม่บังคับ)")}
                    </span>
                    <input
                      type="text"
                      className="input"
                      placeholder={t(
                        "e.g. Mom / Dr. Somchai — 081-xxx-xxxx",
                        "เช่น คุณแม่ / นพ.สมชาย — 081-xxx-xxxx",
                      )}
                      value={emergencyContact}
                      onChange={(e) => setEmergencyContact(e.target.value)}
                    />
                  </label>
                </div>

                <label className="form-field">
                  <span className="profile-label">
                    {t(
                      "Medical Record Notes / Doctor's Guidance",
                      "บันทึกประวัติสุขภาพ / คำแนะนำแพทย์",
                    )}
                  </span>
                  <textarea
                    className="input textarea"
                    rows={3}
                    placeholder={t(
                      "e.g. Mild exercise-induced asthma during Chiang Mai burning season; carry Salbutamol when AQI > 75.",
                      "เช่น หอบหืดเมื่อออกกำลังช่วงฤดูฝุ่นเชียงใหม่ แพทย์แนะนำพกยาพ่นเมื่อ AQI > 75",
                    )}
                    value={medicalNotes}
                    onChange={(e) => setMedicalNotes(e.target.value)}
                  />
                </label>
              </div>
            )}

            {/* STEP 3: AI PRECISION CONTEXT */}
            {step === 3 && (
              <div className="form-stack">
                <div className="form-grid-2">
                  <div className="form-field">
                    <span className="profile-label">
                      {t("Activity Lifestyle", "ไลฟ์สไตล์กิจกรรม")}
                    </span>
                    <div className="chip-wrap">
                      {ACTIVITIES.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          className={`toggle-chip ${activityProfile === a.id ? "toggle-chip-active" : ""}`}
                          onClick={() => setActivityProfile(a.id)}
                        >
                          {isThai ? a.labelTh : a.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="form-field">
                    <span className="profile-label">
                      {t("Mask & Home Air Purifier", "หน้ากากและเครื่องฟอกอากาศ")}
                    </span>
                    <div className="chip-wrap">
                      {MASKS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className={`toggle-chip ${preferredMask === m.id ? "toggle-chip-active" : ""}`}
                          onClick={() => setPreferredMask(m.id)}
                        >
                          {isThai ? m.labelTh : m.labelEn}
                        </button>
                      ))}
                      <button
                        type="button"
                        className={`toggle-chip ${hasAirPurifier ? "toggle-chip-active" : ""}`}
                        onClick={() => setHasAirPurifier((v) => !v)}
                      >
                        {hasAirPurifier
                          ? t("HEPA: Yes", "เครื่องฟอก HEPA: มี")
                          : t("HEPA: No", "เครื่องฟอก HEPA: ไม่มี")}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="form-grid-2">
                  <label className="form-field">
                    <span className="profile-label">
                      {t("Typical Outdoor Time:", "เวลาอยู่กลางแจ้งปกติ:")}{" "}
                      <strong>
                        {outdoorMinutesPerDay} {t("min/day", "นาที/วัน")}
                      </strong>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={300}
                      step={15}
                      value={outdoorMinutesPerDay}
                      onChange={(e) =>
                        setOutdoorMinutesPerDay(Number(e.target.value))
                      }
                      style={{ accentColor: "#0f766e" }}
                    />
                  </label>

                  <div className="form-field">
                    <span className="profile-label">
                      {t("Custom Max AQI Ceiling", "เพดานแจ้งเตือน AQI สูงสุด")}
                    </span>
                    <div className="chip-wrap">
                      {[null, 50, 75, 100].map((val) => (
                        <button
                          key={String(val)}
                          type="button"
                          className={`toggle-chip ${customAqiCeiling === val ? "toggle-chip-active" : ""}`}
                          onClick={() => setCustomAqiCeiling(val)}
                        >
                          {val === null ? t("Auto", "อัตโนมัติ") : `≤ ${val}`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="form-field">
                  <span className="profile-label">
                    {t("Fitness Goals & Usual Schedule", "เป้าหมายและตารางออกกำลังกาย")}
                  </span>
                  <input
                    type="text"
                    className="input"
                    placeholder={t(
                      "e.g. Training for 10K run at CMU Ang Kaew at 6:00 AM",
                      "เช่น ซ้อมวิ่ง 10 กม. ที่อ่างแก้ว มช. เวลา 6:00 น.",
                    )}
                    value={fitnessGoals}
                    onChange={(e) => setFitnessGoals(e.target.value)}
                  />
                </label>

                <label className="form-field">
                  <span className="profile-label">
                    {t("Daily Commute & Environment Context", "การเดินทางและสภาพแวดล้อม")}
                  </span>
                  <input
                    type="text"
                    className="input"
                    placeholder={t(
                      "e.g. 25-min motorbike commute on Suthep Rd, bedroom has HEPA purifier",
                      "เช่น ขี่มอเตอร์ไซค์ถนนสุเทพ 25 นาที ห้องนอนมีเครื่องฟอกอากาศ",
                    )}
                    value={dailyRoutineContext}
                    onChange={(e) => setDailyRoutineContext(e.target.value)}
                  />
                </label>

                <label className="form-field">
                  <span className="profile-label">
                    {t("Custom Instructions for Gemini AI Coach", "คำสั่งเพิ่มเติมให้โค้ช AI")}
                  </span>
                  <textarea
                    className="input textarea"
                    rows={2}
                    placeholder={t(
                      "e.g. Give specific heart-rate zones, remind me to pack rescue inhaler when AQI > 70.",
                      "เช่น แนะนำโซนหัวใจ เตือนให้พกยาพ่นเมื่อ AQI > 70 และสรุปกระชับอ่านง่าย",
                    )}
                    value={aiCustomInstructions}
                    onChange={(e) => setAiCustomInstructions(e.target.value)}
                  />
                </label>

                {/* Live AI Context Preview */}
                <div className="account-info-box">
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontWeight: 700,
                      marginBottom: 4,
                    }}
                  >
                    <ShieldCheck size={14} color="#0f766e" />
                    {t(
                      "How Gemini will personalize your answers:",
                      "วิธีที่ Gemini AI จะปรับคำตอบให้คุณ:",
                    )}
                  </div>
                  <div style={{ fontSize: "0.78rem", lineHeight: 1.45 }}>
                    {displayName.trim() || t("Your name", "ชื่อของคุณ")}
                    {parsedAge ? ` (${parsedAge}${t("y", " ปี")})` : ""} ·{" "}
                    {conditions.length > 0
                      ? conditions
                          .map((c) => translateConditionId(c, isThai))
                          .join(", ")
                      : t("Standard respiratory baseline", "เกณฑ์สุขภาพมาตรฐาน")}
                    {medications.trim()
                      ? ` · ${t("Meds:", "ยา:")} ${medications.trim()}`
                      : ""}
                    {fitnessGoals.trim()
                      ? ` · ${t("Goal:", "เป้าหมาย:")} ${fitnessGoals.trim()}`
                      : ""}
                  </div>
                </div>
              </div>
            )}

            {/* Modal Footer */}
            <div className="modal-footer">
              <div>
                {step > 1 ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                  >
                    <ArrowLeft size={14} />
                    {t("Back", "ย้อนกลับ")}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={onClose}
                  >
                    {isEditing
                      ? t("Cancel", "ยกเลิก")
                      : t("Skip for now", "ข้ามไปก่อน")}
                  </button>
                )}
              </div>

              <div className="btn-row">
                {step < 3 ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => void handleSaveAccount()}
                      disabled={busy || !displayName.trim()}
                    >
                      {t("Save Now", "บันทึกเลย")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        if (step === 1 && !displayName.trim()) {
                          setError(
                            t(
                              "Please enter your name to continue.",
                              "กรุณากรอกชื่อเพื่อดำเนินการต่อ",
                            ),
                          );
                          return;
                        }
                        if (step === 1 && !ageValid) {
                          setError(
                            t(
                              "Please enter a valid age between 1 and 120.",
                              "กรุณากรอกอายุระหว่าง 1 ถึง 120 ปี",
                            ),
                          );
                          return;
                        }
                        if (step === 1 && needsEmailPassword && accountPassword.length < 8) {
                          setError(
                            "Please set a password (at least 8 characters) to protect email sign-in.",
                          );
                          return;
                        }
                        if (step === 1 && accountPassword.length > 0 && accountPassword.length < 8) {
                          setError("Password must be at least 8 characters.");
                          return;
                        }
                        setError(null);
                        setStep((s) => (s === 1 ? 2 : 3));
                      }}
                    >
                      {t("Next", "ถัดไป")}
                      <ArrowRight size={14} />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleSaveAccount()}
                    disabled={busy}
                  >
                    <Sparkles size={14} />
                    {busy
                      ? t("Saving Account...", "กำลังบันทึก...")
                      : isEditing
                        ? t("Save Profile & AI Context", "บันทึกโปรไฟล์และบริบท AI")
                        : t(
                            "Create Account & Personalize AI",
                            "สร้างบัญชีและเริ่มใช้งาน AI",
                          )}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
