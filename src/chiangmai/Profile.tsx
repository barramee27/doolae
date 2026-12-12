import { Check, Bike, Footprints, HardHat, ShieldCheck, UserRound } from "lucide-react";
import { useId, useState } from "react";
import type { Condition } from "./rules";
import type { Preferences } from "./usePrefs";
import { activityLabel, conditionLabel } from "./labels";

type ProfileKey = Condition | "healthy";
const profileKeys: ProfileKey[] = ["healthy", "older", "asthma", "pregnant", "lung", "heart"];
const activityKeys = [
  ["run", Footprints],
  ["work", HardHat],
  ["trip", Bike],
] as const;
export default function Profile({
  prefs,
  update,
}: {
  prefs: Preferences;
  update: (patch: Partial<Preferences>) => void;
}) {
  const { profile, thai, activity } = prefs;
  const [pending, select] = useState<Condition[]>([]);
  const id = useId();
  function change(key: ProfileKey) {
    if (key === "healthy") {
      select([]);
      update({ profile: [], consent: false });
      return;
    }
    if (profile.includes(key)) {
      const next = profile.filter((k) => k !== key);
      update({ profile: next, consent: next.length > 0 });
      return;
    }
    select(pending.includes(key) ? pending.filter((k) => k !== key) : [...pending, key]);
  }
  return (
    <section className="da-card da-profile">
      <h2>
        <UserRound size={20} />
        {thai ? "โปรไฟล์สุขภาพ" : "Health profile"}
      </h2>
      <fieldset className="da-options" aria-label={thai ? "เลือกโปรไฟล์" : "Choose profile"}>
        {profileKeys.map((key) => {
          const active = key === "healthy" ? profile.length === 0 : profile.includes(key);
          const waiting = key !== "healthy" && pending.includes(key);
          return (
            <button
              type="button"
              key={key}
              aria-pressed={active}
              className={waiting ? "is-waiting" : undefined}
              aria-describedby={waiting ? id : undefined}
              onClick={() => change(key)}
            >
              {active && <Check size={16} />}
              {conditionLabel(key, thai)}
            </button>
          );
        })}
      </fieldset>
      {pending.length > 0 && (
        <div id={id} className="da-consent">
          <div>
            <ShieldCheck size={18} />
            {pending.map((k) => conditionLabel(k, thai)).join(" + ")}
          </div>
          <label>
            <input
              type="checkbox"
              checked={false}
              onChange={() => {
                update({ profile: [...new Set([...profile, ...pending])], consent: true });
                select([]);
              }}
            />
            {thai
              ? "ฉันยินยอมให้ใช้ปัจจัยที่เลือกเพื่อปรับคำแนะนำ และบันทึกแบบเข้ารหัสเมื่อเชื่อมต่อ Convex"
              : "I consent to using these factors for advice and saving them encrypted when Convex is connected."}
          </label>
          <button type="button" onClick={() => select([])}>
            {thai ? "ยกเลิก" : "Cancel"}
          </button>
        </div>
      )}
      <h3>{thai ? "กิจกรรมวันนี้" : "Today's activity"}</h3>
      <fieldset className="da-options da-actions" aria-label={thai ? "กิจกรรม" : "Activity"}>
        {activityKeys.map(([key, Icon]) => (
          <button
            type="button"
            key={key}
            aria-pressed={activity === key}
            onClick={() => update({ activity: key })}
          >
            <Icon size={18} />
            {activityLabel(key, thai)}
          </button>
        ))}
      </fieldset>
    </section>
  );
}
