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

const MEDICAL_CONDITIONS = [
  { id: "asthma", label: "Asthma" },
  { id: "allergic_rhinitis", label: "Allergic Rhinitis" },
  { id: "sensitive_lungs", label: "Sensitive Airways" },
  { id: "copd", label: "COPD / Chronic Bronchitis" },
  { id: "cardiovascular", label: "Cardiovascular / BP" },
  { id: "pregnancy", label: "Pregnancy" },
  { id: "sinusitis", label: "Chronic Sinusitis" },
  { id: "migraine", label: "Haze / Smoke Migraines" },
] as const;

const ACTIVITIES = [
  { id: "runner", label: "Runner" },
  { id: "cyclist", label: "Cyclist" },
  { id: "commuter", label: "Daily Commuter" },
  { id: "indoor_focused", label: "Mostly Indoors" },
  { id: "general", label: "General Active" },
] as const;

const MASKS = [
  { id: "n95", label: "N95" },
  { id: "kf94", label: "KF94" },
  { id: "surgical", label: "Surgical" },
  { id: "none", label: "None" },
] as const;

const HOME_CITIES = [
  { value: "chiang-mai", label: "Chiang Mai" },
  { value: "thailand/chiangmai/city-hall", label: "Chiang Mai — City Hall" },
  { value: "thailand/chiangmai/yupparaj-wittayalai-school", label: "Chiang Mai — Yupparaj" },
  { value: "chiang-rai", label: "Chiang Rai" },
  { value: "bangkok", label: "Bangkok" },
  { value: "phuket", label: "Phuket" },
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
  activityProfile: "runner" | "cyclist" | "commuter" | "indoor_focused" | "general";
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
  const upsertProfile = useMutation(api.profile.upsertProfile);
  const setEmailPassword = useAction(api.profile.setEmailPassword);
  const signInByEmail = useAction(api.profile.signInByEmail);
  const claimLegacyEmailAccount = useAction(api.profile.claimLegacyEmailAccount);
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
  const [preferredLanguage, setPreferredLanguage] = useState<"auto" | "en" | "th">("auto");

  // Step 2: Medical Record
  const [conditions, setConditions] = useState<string[]>([]);
  const [medications, setMedications] = useState("");
  const [allergies, setAllergies] = useState("");
  const [smokingStatus, setSmokingStatus] = useState<"" | "never" | "former" | "current">("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");

  // Step 3: AI Precision Context
  const [activityProfile, setActivityProfile] = useState<
    "runner" | "cyclist" | "commuter" | "indoor_focused" | "general"
  >("runner");
  const [preferredMask, setPreferredMask] = useState<"n95" | "kf94" | "surgical" | "none">("n95");
  const [hasAirPurifier, setHasAirPurifier] = useState(true);
  const [outdoorMinutesPerDay, setOutdoorMinutesPerDay] = useState(60);
  const [customAqiCeiling, setCustomAqiCeiling] = useState<number | null>(null);
  const [fitnessGoals, setFitnessGoals] = useState("");
  const [dailyRoutineContext, setDailyRoutineContext] = useState("");
  const [aiCustomInstructions, setAiCustomInstructions] = useState("");

  // Sign-in state
  const [signInEmail, setSignInEmail] = useState("");
  const [signInPassword, setSignInPassword] = useState("");
  const [legacyRecoveryMode, setLegacyRecoveryMode] = useState(false);
  const [legacyNewPassword, setLegacyNewPassword] = useState("");
  const [legacyConfirmPassword, setLegacyConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !profile) return;
    setDisplayName(profile.displayName ?? "");
    setEmail(profile.email ?? "");
    setAccountPassword("");
    setSignInPassword("");
    setLegacyRecoveryMode(false);
    setLegacyNewPassword("");
    setLegacyConfirmPassword("");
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

  // Compute live AI Precision Readiness score (0-100%)
  const filledSignals = [
    Boolean(displayName.trim()),
    parsedAge !== undefined && ageValid,
    conditions.length > 0 || Boolean(medicalNotes.trim()) || Boolean(medications.trim()) || Boolean(allergies.trim()),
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
      setError("Please enter your name so doolae AI can personalize your guidance.");
      setStep(1);
      return;
    }
    if (!ageValid) {
      setError("Please enter a valid age between 1 and 120.");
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

      // Refresh live AQI for their chosen home city in the background if changed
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
        err instanceof Error ? err.message : "Failed to save your account.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signInEmail.trim() || !signInPassword) {
      setError("Enter both your account email address and password.");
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
        if (res.needsPasswordSetup) {
          setSignInPassword("");
          setLegacyNewPassword("");
          setLegacyConfirmPassword("");
          setLegacyRecoveryMode(true);
          return;
        }
        setError(res.error);
        return;
      }
      setSignInPassword("");
      onSwitchAccount(res.userId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleLegacyRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signInEmail.trim()) {
      setError("Enter the email address saved on your existing account.");
      return;
    }
    if (legacyNewPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (legacyNewPassword !== legacyConfirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await claimLegacyEmailAccount({
        email: signInEmail.trim(),
        password: legacyNewPassword,
      });
      if (!res.found) {
        setError(res.error);
        return;
      }
      setLegacyNewPassword("");
      setLegacyConfirmPassword("");
      setLegacyRecoveryMode(false);
      onSwitchAccount(res.userId);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Account recovery failed.",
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
            <div className="brand-mark" style={{ width: 34, height: 34, fontSize: "0.95rem" }}>
              d
            </div>
            <div>
              <h2 id="account-modal-title" style={{ margin: 0, fontSize: "1.1rem" }}>
                {isEditing
                  ? "Account, Medical Record & AI Context"
                  : "Create Your doolae Health Account"}
              </h2>
              <div className="muted" style={{ fontSize: "0.78rem" }}>
                Share your age, medical record &amp; daily context so Gemini gives truly precise answers
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={14} />
          </button>
        </div>

        {/* Create vs Sign In Mode Switcher */}
        <div className="modal-mode-bar">
          <button
            type="button"
            className={`toggle-chip ${mode === "create" ? "toggle-chip-active" : ""}`}
            onClick={() => {
              setMode("create");
              setLegacyRecoveryMode(false);
              setError(null);
            }}
          >
            <UserPlus size={13} />
            {isEditing ? "Edit Profile & Medical Record" : "Create Account"}
          </button>
          <button
            type="button"
            className={`toggle-chip ${mode === "signin" ? "toggle-chip-active" : ""}`}
            onClick={() => {
              setMode("signin");
              setLegacyRecoveryMode(false);
              setError(null);
            }}
          >
            <LogIn size={13} />
            Sign In by Email
          </button>
          <div style={{ marginLeft: "auto" }} className="pill pill-good">
            <Sparkles size={11} />
            AI Precision: {precisionPct}%
          </div>
        </div>

        {error && (
          <div className="alert-banner alert-danger" style={{ margin: "0 0 12px" }}>
            {error}
          </div>
        )}

        {mode === "signin" ? (
          legacyRecoveryMode ? (
            <form
              onSubmit={(e) => void handleLegacyRecovery(e)}
              className="modal-body"
            >
              <div className="account-info-box">
                This account was created before passwords were required. Set a
                new password below to secure and restore your medical record,
                Garmin connection, symptom journal, and Gemini AI chat history.
              </div>
              <label className="form-field">
                <span className="profile-label">Account Email Address</span>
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
                  New Password (min 8 chars)
                </span>
                <input
                  type="password"
                  className="input"
                  autoComplete="new-password"
                  minLength={8}
                  placeholder="Create a password (at least 8 characters)"
                  value={legacyNewPassword}
                  onChange={(e) => setLegacyNewPassword(e.target.value)}
                  required
                />
              </label>
              <label className="form-field">
                <span className="profile-label">Confirm Password</span>
                <input
                  type="password"
                  className="input"
                  autoComplete="new-password"
                  minLength={8}
                  placeholder="Re-enter your new password"
                  value={legacyConfirmPassword}
                  onChange={(e) => setLegacyConfirmPassword(e.target.value)}
                  required
                />
              </label>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setLegacyRecoveryMode(false);
                    setLegacyNewPassword("");
                    setLegacyConfirmPassword("");
                    setError(null);
                  }}
                >
                  <ArrowLeft size={14} />
                  Back to Sign In
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy}
                >
                  <ShieldCheck size={14} />
                  {busy
                    ? "Restoring Account..."
                    : "Set Password & Restore Account"}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={(e) => void handleSignIn(e)} className="modal-body">
              <div className="account-info-box">
                Enter your email and password to restore your medical record,
                Garmin connection, symptom journal, and Gemini AI chat history.
              </div>
              <label className="form-field">
                <span className="profile-label">Account Email Address</span>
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
                <span className="profile-label">Password</span>
                <input
                  type="password"
                  className="input"
                  autoComplete="current-password"
                  placeholder="Enter your account password"
                  value={signInPassword}
                  onChange={(e) => setSignInPassword(e.target.value)}
                  required
                />
              </label>
              <div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setSignInPassword("");
                    setLegacyNewPassword("");
                    setLegacyConfirmPassword("");
                    setLegacyRecoveryMode(true);
                    setError(null);
                  }}
                >
                  Created your account before passwords were required? Set a
                  password
                </button>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onClose}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy}
                >
                  <LogIn size={14} />
                  {busy ? "Loading Account..." : "Sign In & Load Profile"}
                </button>
              </div>
            </form>
          )
        ) : (
          <div className="modal-body">
            {/* 3-Step Navigation Pills */}
            <div className="wizard-steps">
              <button
                type="button"
                className={`wizard-step ${step === 1 ? "wizard-step-active" : step > 1 ? "wizard-step-done" : ""}`}
                onClick={() => setStep(1)}
              >
                <span className="wizard-num">{step > 1 ? <Check size={12} /> : "1"}</span>
                <span>Account &amp; Basics</span>
              </button>
              <button
                type="button"
                className={`wizard-step ${step === 2 ? "wizard-step-active" : step > 2 ? "wizard-step-done" : ""}`}
                onClick={() => setStep(2)}
              >
                <span className="wizard-num">{step > 2 ? <Check size={12} /> : "2"}</span>
                <span>Medical Record</span>
              </button>
              <button
                type="button"
                className={`wizard-step ${step === 3 ? "wizard-step-active" : ""}`}
                onClick={() => setStep(3)}
              >
                <span className="wizard-num">3</span>
                <span>AI Precision Context</span>
              </button>
            </div>

            {/* STEP 1: ACCOUNT & BASICS */}
            {step === 1 && (
              <div className="form-stack">
                <div className="form-grid-2">
                  <label className="form-field">
                    <span className="profile-label">Your Name / Nickname *</span>
                    <input
                      type="text"
                      className="input"
                      placeholder="e.g. Mint, Beam, Alex"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                    />
                  </label>
                  <label className="form-field">
                    <span className="profile-label">Email (optional — for Sign In)</span>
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
                        ? "Account Password * (min 8 chars — protects email sign-in)"
                        : "New Password (optional — leave blank to keep current)"}
                    </span>
                    <input
                      type="password"
                      className="input"
                      autoComplete="new-password"
                      minLength={8}
                      placeholder={
                        needsEmailPassword
                          ? "Create a password (at least 8 characters)"
                          : "Leave blank to keep your current password"
                      }
                      value={accountPassword}
                      onChange={(e) => setAccountPassword(e.target.value)}
                    />
                  </label>
                )}

                <div className="form-grid-2">
                  <label className="form-field">
                    <span className="profile-label">Age (years)</span>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      className="input"
                      placeholder="e.g. 28"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                    />
                    {parsedAge !== undefined && parsedAge >= 65 && (
                      <span className="field-hint">
                        Age 65+ automatically tightens PM2.5 cardiopulmonary alert thresholds.
                      </span>
                    )}
                    {parsedAge !== undefined && parsedAge > 0 && parsedAge <= 12 && (
                      <span className="field-hint">
                        Developing airways — doolae will automatically tighten PM2.5 protection thresholds.
                      </span>
                    )}
                  </label>

                  <label className="form-field">
                    <span className="profile-label">Biological Sex (optional)</span>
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
                      <option value="">Prefer not to say</option>
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                </div>

                <div className="form-grid-2">
                  <label className="form-field">
                    <span className="profile-label">Primary City / Station</span>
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
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="form-field">
                    <span className="profile-label">AI Coach Language</span>
                    <div className="chip-wrap">
                      {(
                        [
                          { id: "auto", label: "Auto EN/TH" },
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
                    <HeartPulse size={12} style={{ marginRight: 4, verticalAlign: "-2px" }} />
                    Medical Conditions &amp; Respiratory Sensitivities
                  </span>
                  <div className="chip-wrap">
                    {MEDICAL_CONDITIONS.map((cond) => {
                      const active = conditions.includes(cond.id);
                      return (
                        <button
                          key={cond.id}
                          type="button"
                          className={`toggle-chip ${active ? "toggle-chip-active" : ""}`}
                          onClick={() => toggleCondition(cond.id)}
                        >
                          {cond.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="form-grid-2">
                  <label className="form-field">
                    <span className="profile-label">Current Medications / Inhalers</span>
                    <input
                      type="text"
                      className="input"
                      placeholder="e.g. Symbicort daily, Ventolin rescue inhaler, Cetirizine 10mg"
                      value={medications}
                      onChange={(e) => setMedications(e.target.value)}
                    />
                  </label>

                  <label className="form-field">
                    <span className="profile-label">Known Allergies &amp; Air Triggers</span>
                    <input
                      type="text"
                      className="input"
                      placeholder="e.g. Biomass smoke, PM2.5 haze, dust mites, pollen"
                      value={allergies}
                      onChange={(e) => setAllergies(e.target.value)}
                    />
                  </label>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <span className="profile-label">Smoking / Vaping History</span>
                    <div className="chip-wrap">
                      {(
                        [
                          { id: "never", label: "Never" },
                          { id: "former", label: "Former" },
                          { id: "current", label: "Current" },
                        ] as const
                      ).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className={`toggle-chip ${smokingStatus === s.id ? "toggle-chip-active" : ""}`}
                          onClick={() => setSmokingStatus(s.id)}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="form-field">
                    <span className="profile-label">Emergency Contact (optional)</span>
                    <input
                      type="text"
                      className="input"
                      placeholder="e.g. Mom / Dr. Somchai — 081-xxx-xxxx"
                      value={emergencyContact}
                      onChange={(e) => setEmergencyContact(e.target.value)}
                    />
                  </label>
                </div>

                <label className="form-field">
                  <span className="profile-label">Medical Record Notes / Doctor&apos;s Guidance</span>
                  <textarea
                    className="input textarea"
                    rows={3}
                    placeholder="e.g. Mild exercise-induced asthma during Chiang Mai burning season; doctor advised carrying Salbutamol when AQI > 75 and keeping peak HR under 165 on hazy days."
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
                    <span className="profile-label">Activity Lifestyle</span>
                    <div className="chip-wrap">
                      {ACTIVITIES.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          className={`toggle-chip ${activityProfile === a.id ? "toggle-chip-active" : ""}`}
                          onClick={() => setActivityProfile(a.id)}
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="form-field">
                    <span className="profile-label">Mask &amp; Home Air Purifier</span>
                    <div className="chip-wrap">
                      {MASKS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className={`toggle-chip ${preferredMask === m.id ? "toggle-chip-active" : ""}`}
                          onClick={() => setPreferredMask(m.id)}
                        >
                          {m.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        className={`toggle-chip ${hasAirPurifier ? "toggle-chip-active" : ""}`}
                        onClick={() => setHasAirPurifier((v) => !v)}
                      >
                        {hasAirPurifier ? "HEPA: Yes" : "HEPA: No"}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="form-grid-2">
                  <label className="form-field">
                    <span className="profile-label">
                      Typical Outdoor Time: <strong>{outdoorMinutesPerDay} min/day</strong>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={300}
                      step={15}
                      value={outdoorMinutesPerDay}
                      onChange={(e) => setOutdoorMinutesPerDay(Number(e.target.value))}
                    />
                  </label>

                  <div className="form-field">
                    <span className="profile-label">Custom Max AQI Ceiling</span>
                    <div className="chip-wrap">
                      {[null, 50, 75, 100].map((val) => (
                        <button
                          key={String(val)}
                          type="button"
                          className={`toggle-chip ${customAqiCeiling === val ? "toggle-chip-active" : ""}`}
                          onClick={() => setCustomAqiCeiling(val)}
                        >
                          {val === null ? "Auto" : `≤ ${val}`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="form-field">
                  <span className="profile-label">Fitness Goals &amp; Usual Schedule</span>
                  <input
                    type="text"
                    className="input"
                    placeholder="e.g. Training for 10K run at CMU Ang Kaew at 6:00 AM, gym 3x/week"
                    value={fitnessGoals}
                    onChange={(e) => setFitnessGoals(e.target.value)}
                  />
                </label>

                <label className="form-field">
                  <span className="profile-label">Daily Commute &amp; Environment Context</span>
                  <input
                    type="text"
                    className="input"
                    placeholder="e.g. 25-min motorbike commute on Suthep Rd, bedroom has Xiaomi HEPA purifier"
                    value={dailyRoutineContext}
                    onChange={(e) => setDailyRoutineContext(e.target.value)}
                  />
                </label>

                <label className="form-field">
                  <span className="profile-label">Custom Instructions for Gemini AI Coach</span>
                  <textarea
                    className="input textarea"
                    rows={2}
                    placeholder="e.g. Give specific heart-rate zones, remind me to pack my rescue inhaler when AQI > 70, suggest indoor alternatives, keep answers concise."
                    value={aiCustomInstructions}
                    onChange={(e) => setAiCustomInstructions(e.target.value)}
                  />
                </label>

                {/* Live AI Context Preview */}
                <div className="account-info-box">
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, marginBottom: 4 }}>
                    <ShieldCheck size={14} color="#0f766e" />
                    How Gemini will personalize your answers:
                  </div>
                  <div style={{ fontSize: "0.78rem", lineHeight: 1.45 }}>
                    {displayName.trim() ? `Addressing ${displayName.trim()}` : "Your name"}
                    {parsedAge ? ` (${parsedAge}y)` : ""} ·{" "}
                    {conditions.length > 0
                      ? `Conditions: ${conditions.map((c) => c.replace(/_/g, " ")).join(", ")}`
                      : "Standard respiratory baseline"}
                    {medications.trim() ? ` · Meds: ${medications.trim()}` : ""}
                    {fitnessGoals.trim() ? ` · Goal: ${fitnessGoals.trim()}` : ""}
                    {dailyRoutineContext.trim() ? ` · Routine: ${dailyRoutineContext.trim()}` : ""}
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
                    Back
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={onClose}
                  >
                    {isEditing ? "Cancel" : "Skip for now"}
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
                      Save Now
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        if (step === 1 && !displayName.trim()) {
                          setError("Please enter your name to continue.");
                          return;
                        }
                        if (step === 1 && !ageValid) {
                          setError("Please enter a valid age between 1 and 120.");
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
                      Next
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
                      ? "Saving Account..."
                      : isEditing
                        ? "Save Profile & AI Context"
                        : "Create Account & Personalize AI"}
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
