const STORAGE_KEY = "doolae_anon_user_id";

function createAnonymousId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `anon_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  return `anon_${Math.random().toString(36).slice(2, 14)}${Date.now().toString(36)}`;
}

export function getOrCreateUserId(): string {
  try {
    const existing = window.localStorage.getItem(STORAGE_KEY);
    if (existing && existing.trim().length > 0) {
      return existing;
    }
    const created = createAnonymousId();
    window.localStorage.setItem(STORAGE_KEY, created);
    return created;
  } catch {
    return createAnonymousId();
  }
}

export function setStoredUserId(nextUserId: string): string {
  const cleaned = nextUserId.trim();
  try {
    window.localStorage.setItem(STORAGE_KEY, cleaned);
  } catch {
    // ignore storage errors
  }
  return cleaned;
}

export function resetAnonymousUserId(): string {
  const created = createAnonymousId();
  try {
    window.localStorage.setItem(STORAGE_KEY, created);
  } catch {
    // ignore storage errors in restricted environments
  }
  return created;
}
