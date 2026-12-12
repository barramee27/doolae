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

interface Props {
  userId: string;
  onOpenAccountSetup?: () => void;
}

const CONDITIONS = [
  { id: "asthma", label: "Asthma" },
  { id: "allergic_rhinitis", label: "Allergic Rhinitis" },
  { id: "sensitive_lungs", label: "Sensitive Airways" },
  { id: "copd", label: "COPD" },
  { id: "cardiovascular", label: "Cardiovascular" },
  { id: "pregnancy", label: "Pregnancy" },
  { id: "sinusitis", label: "Sinusitis" },
  { id: "migraine", label: "Haze Migraines" },
];

const ACTIVITIES = [
  { id: "runner", label: "Runner" },
  { id: "cyclist", label: "Cyclist" },
  { id: "commuter", label: "Commuter" },
  { id: "indoor_focused", label: "Mostly Indoors" },
  { id: "general", label: "General Active" },
] as const;

const MASKS = [
  { id: "n95", label: "N95 (~88% cut)" },
  { id: "kf94", label: "KF94 (~84% cut)" },
  { id: "surgical", label: "Surgical (~45% cut)" },
  { id: "none", label: "No Mask" },
] as const;

const SYMPTOMS = [
  { id: "feeling_great", label: "Feeling Great" },
  { id: "dry_throat", label: "Dry Throat" },
  { id: "cough", label: "Cough" },
  { id: "eye_irritation", label: "Eye Irritation" },
  { id: "headache", label: "Headache" },
  { id: "shortness_of_breath", label: "Shortness of Breath" },
  { id: "fatigue", label: "Fatigue" },
];

const SEVERITIES = ["none", "mild", "moderate", "severe"] as const;

export function HealthProfileAndExposurePanel({
  userId,
  onOpenAccountSetup,
}: Props) {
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
    flashSaved("Health profile updated — AQI threshold recalculated.");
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
      flashSaved("Symptom check-in saved with live AQI & Garmin snapshot.");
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
            <p className="section-kicker">WHO 24h Guideline Estimator</p>
            <h2 className="section-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Wind size={19} color="#0f766e" />
              Daily PM2.5 Exposure &amp; Protection Calculator
            </h2>
            <p className="section-desc">
              Estimates your effective inhaled PM2.5 combining live outdoor
              PM2.5, your Garmin/profile outdoor minutes, home HEPA filtration,
              and mask choice.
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
              {exposure.whoMultiple}× WHO 24h limit (15 µg/m³)
            </span>
          )}
        </div>

        {exposure && profile ? (
          <div className="stack" style={{ gap: 16 }}>
            <div className="exposure-grid">
              <div className="exposure-stat">
                <div className="meta-label">Outdoor PM2.5</div>
                <div className="exposure-num">
                  {exposure.outdoorPm25UgM3}{" "}
                  <span className="metric-unit">µg/m³</span>
                </div>
                <div className="sidebar-sub">Live ambient air</div>
              </div>

              <div className="exposure-stat">
                <div className="meta-label">Effective 24h Avg</div>
                <div className="exposure-num">
                  {exposure.effectiveDailyAvgUgM3}{" "}
                  <span className="metric-unit">µg/m³</span>
                </div>
                <div className="sidebar-sub">
                  With {profile.preferredMask.toUpperCase()} +{" "}
                  {profile.hasAirPurifier ? "HEPA on" : "no HEPA"}
                </div>
              </div>

              <div className="exposure-stat">
                <div className="meta-label">Estimated Dose</div>
                <div className="exposure-num">
                  {exposure.protectedDailyUg}{" "}
                  <span className="metric-unit">µg/day</span>
                </div>
                <div className="sidebar-sub">
                  Unmasked: {exposure.unmaskedDailyUg} µg ·{" "}
                  <strong>-{exposure.exposureReductionPct}%</strong> cut
                </div>
              </div>

              <div className="exposure-stat">
                <div className="meta-label">Relative Load</div>
                <div className="exposure-num">
                  ~{exposure.cigaretteEquivalent}{" "}
                  <span className="metric-unit">cig eq.</span>
                </div>
                <div className="sidebar-sub">
                  Based on {exposure.outdoorMinutesUsed} outdoor min/day
                </div>
              </div>
            </div>

            <div className="exposure-controls">
              <div>
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  Mask Protection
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
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  Indoor HEPA Air Purifier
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
                    HEPA Purifier On
                  </button>
                  <button
                    type="button"
                    className={`toggle-chip ${!profile.hasAirPurifier ? "toggle-chip-active" : ""}`}
                    onClick={() =>
                      void upsertProfile({ userId, hasAirPurifier: false })
                    }
                  >
                    No Purifier
                  </button>
                </div>
              </div>

              <div>
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  Planned Outdoor Time: <strong>{profile.outdoorMinutesPerDay} min/day</strong>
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
            Refresh an AQICN station to calculate your live daily PM2.5 exposure.
          </div>
        )}
      </section>

      <section className="two-col">
        {/* Personal Health Profile */}
        <article className="card">
          <div className="section-header" style={{ marginBottom: 14 }}>
            <div>
              <p className="section-kicker">Account, Medical Record &amp; AI Context</p>
              <h2 className="section-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <HeartHandshake size={18} color="#0f766e" />
                Health Profile &amp; Thresholds
              </h2>
            </div>
            {onOpenAccountSetup && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onOpenAccountSetup}
              >
                <Edit3 size={13} />
                {profile?.displayName ? "Edit Medical Record" : "Create Account"}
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
                        ? `${profile.displayName}${profile.age ? `, ${profile.age} yrs` : ""}`
                        : "Account not set up yet"}
                    </strong>
                    {profile.biologicalSex &&
                      profile.biologicalSex !== "prefer_not_to_say" && (
                        <span className="pill pill-info">{profile.biologicalSex}</span>
                      )}
                  </div>
                  {profile.email && (
                    <span className="muted" style={{ fontSize: 12 }}>
                      {profile.email}
                    </span>
                  )}
                </div>

                {(profile.medications ||
                  profile.allergies ||
                  profile.medicalNotes ||
                  profile.fitnessGoals ||
                  profile.dailyRoutineContext ||
                  profile.aiCustomInstructions) ? (
                  <div className="account-summary-grid">
                    {profile.medications && (
                      <div>
                        <span className="meta-label">Medications / Inhalers</span>
                        <div className="account-summary-val">{profile.medications}</div>
                      </div>
                    )}
                    {profile.allergies && (
                      <div>
                        <span className="meta-label">Allergies &amp; Triggers</span>
                        <div className="account-summary-val">{profile.allergies}</div>
                      </div>
                    )}
                    {profile.medicalNotes && (
                      <div>
                        <span className="meta-label">Medical Record / Notes</span>
                        <div className="account-summary-val">{profile.medicalNotes}</div>
                      </div>
                    )}
                    {profile.fitnessGoals && (
                      <div>
                        <span className="meta-label">Fitness Goals &amp; Schedule</span>
                        <div className="account-summary-val">{profile.fitnessGoals}</div>
                      </div>
                    )}
                    {profile.dailyRoutineContext && (
                      <div>
                        <span className="meta-label">Daily Routine &amp; Commute</span>
                        <div className="account-summary-val">{profile.dailyRoutineContext}</div>
                      </div>
                    )}
                    {profile.aiCustomInstructions && (
                      <div>
                        <span className="meta-label">Custom AI Instructions</span>
                        <div className="account-summary-val">{profile.aiCustomInstructions}</div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
                    Add your age, medications, allergies, medical history, and daily routine so Gemini gives medically grounded, hyper-specific guidance.
                  </div>
                )}
              </div>

              <div>
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  Respiratory / Health Sensitivity Factors
                </div>
                <div className="toggle-group">
                  {CONDITIONS.map((c) => {
                    const active = profile.conditions.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`toggle-chip ${active ? "toggle-chip-active" : ""}`}
                        onClick={() => void toggleCondition(c.id)}
                      >
                        {active && <Check size={12} />}
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  Primary Outdoor Activity Style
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
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="two-col" style={{ gap: 12 }}>
                <div>
                  <div className="meta-label" style={{ marginBottom: 6 }}>
                    AI Coach Language
                  </div>
                  <div className="toggle-group">
                    {(
                      [
                        { id: "auto", label: "Auto EN/TH" },
                        { id: "en", label: "English" },
                        { id: "th", label: "ไทย" },
                      ] as const
                    ).map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        className={`toggle-chip ${profile.preferredLanguage === lang.id ? "toggle-chip-active" : ""}`}
                        onClick={() =>
                          void upsertProfile({
                            userId,
                            preferredLanguage: lang.id,
                          })
                        }
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="meta-label" style={{ marginBottom: 6 }}>
                    Custom Max AQI Alert Ceiling
                  </div>
                  <div className="toggle-group">
                    {[
                      { val: null, label: "Auto" },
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
            <div className="empty-state">Loading health profile...</div>
          )}
        </article>

        {/* 1-Tap Symptom Check-in */}
        <article className="card">
          <div className="section-header" style={{ marginBottom: 14 }}>
            <div>
              <p className="section-kicker">Airway &amp; Haze Journal</p>
              <h2 className="section-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Stethoscope size={18} color="#0f766e" />
                1-Tap Symptom Check-in
              </h2>
            </div>
          </div>

          <div className="stack" style={{ gap: 12 }}>
            <div>
              <div className="meta-label" style={{ marginBottom: 6 }}>
                How are you feeling right now?
              </div>
              <div className="toggle-group">
                {SYMPTOMS.map((s) => {
                  const active = selectedSymptoms.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={`toggle-chip ${active ? "toggle-chip-active" : ""}`}
                      onClick={() => toggleSymptomTag(s.id)}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {!selectedSymptoms.includes("feeling_great") && (
              <div>
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  Severity
                </div>
                <div className="toggle-group">
                  {(["mild", "moderate", "severe"] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      className={`toggle-chip ${severity === sev ? "toggle-chip-active" : ""}`}
                      onClick={() => setSeverity(sev)}
                    >
                      {sev.charAt(0).toUpperCase() + sev.slice(1)}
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
                placeholder="Optional note (e.g., after 30 min commute in Nimman)"
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={savingSymptom}
                onClick={() => void handleLogSymptom()}
              >
                <Activity size={14} />
                {savingSymptom ? "Logging..." : "Log Check-in"}
              </button>
            </div>

            {symptoms.length > 0 && (
              <div className="symptom-history">
                <div className="meta-label" style={{ marginBottom: 6 }}>
                  Recent Check-ins (with AQI &amp; Garmin snapshot)
                </div>
                <div className="stack" style={{ gap: 8 }}>
                  {symptoms.slice(0, 5).map((item) => (
                    <div key={item._id} className="symptom-item">
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>
                          {item.symptoms
                            .map((s) => s.replace(/_/g, " "))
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
                            style={{ padding: "2px 7px", fontSize: 11 }}
                          >
                            {item.severity}
                          </span>
                        </div>
                        <div className="sidebar-sub">
                          {new Date(item.loggedAt).toLocaleString([], {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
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
                        style={{ padding: "4px 7px" }}
                        onClick={() =>
                          void deleteSymptom({ userId, symptomId: item._id })
                        }
                        title="Delete check-in"
                      >
                        <Trash2 size={12} />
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
