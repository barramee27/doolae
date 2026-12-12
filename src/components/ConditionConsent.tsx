import { useState } from "react";
import { Check } from "lucide-react";

interface Factor {
  id: string;
  label: string;
}

interface Props {
  options: readonly Factor[];
  selected: readonly string[];
  onChange: (conditions: string[], consent: boolean) => void | Promise<void>;
  immediate?: boolean;
}

export function ConditionConsent({ options, selected, onChange, immediate }: Props) {
  const [pending, setPending] = useState<Factor | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function change(factor: Factor, adding: boolean) {
    if (saving) return;
    setSaving(true);
    setError(false);
    setPending(null);
    try {
      const next = adding ? [...selected, factor.id] : selected.filter((id) => id !== factor.id);
      await onChange(next, adding);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className={immediate ? "toggle-group" : "chip-wrap"}>
        {options.map((factor) => {
          const active = selected.includes(factor.id);
          return (
            <button
              key={factor.id}
              type="button"
              className={`toggle-chip ${active ? "toggle-chip-active" : ""}`}
              aria-pressed={active}
              disabled={saving}
              onClick={() => {
                if (active) void change(factor, false);
                else setPending(pending?.id === factor.id ? null : factor);
              }}
            >
              {immediate && active && <Check size={12} aria-hidden="true" />}
              {factor.label}
            </button>
          );
        })}
      </div>
      {pending && !selected.includes(pending.id) && (
        <div className="account-info-box" aria-live="polite">
          <label
            style={{ display: "flex", alignItems: "center", gap: 9, minHeight: 44, cursor: "pointer" }}
          >
            <input
              key={pending.id}
              type="checkbox"
              checked={false}
              onChange={(event) => {
                if (event.target.checked) void change(pending, true);
              }}
              style={{ width: 20, height: 20, flexShrink: 0, accentColor: "var(--accent)" }}
            />
            <span>
              I consent to saving <strong>{pending.label}</strong> in my health profile and sharing this
              factor with Gemini when I use AI coaching for personalized air-quality guidance.
            </span>
          </label>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPending(null)}>
            Cancel
          </button>
        </div>
      )}
      {error && <p role="alert">Could not update your health factors. Please try again.</p>}
    </>
  );
}
