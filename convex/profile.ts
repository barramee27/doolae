import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";

const PBKDF2_ITERATIONS = 100_000;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const MAX_FAILED_SIGNIN_ATTEMPTS = 5;
const SIGNIN_LOCKOUT_MS = 15 * 60 * 1000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(Math.floor(hex.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function derivePasswordHash(
  password: string,
  saltHex: string,
  iterations: number,
): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const saltBytes = hexToBytes(saltHex);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBytes as BufferSource,
      iterations,
    },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

const languageValidator = v.union(
  v.literal("auto"),
  v.literal("en"),
  v.literal("th"),
);

const biologicalSexValidator = v.union(
  v.literal("male"),
  v.literal("female"),
  v.literal("other"),
  v.literal("prefer_not_to_say"),
);

const smokingStatusValidator = v.union(
  v.literal("never"),
  v.literal("former"),
  v.literal("current"),
);

const activityProfileValidator = v.union(
  v.literal("runner"),
  v.literal("cyclist"),
  v.literal("commuter"),
  v.literal("indoor_focused"),
  v.literal("general"),
);

const maskValidator = v.union(
  v.literal("n95"),
  v.literal("kf94"),
  v.literal("surgical"),
  v.literal("none"),
);

const severityValidator = v.union(
  v.literal("none"),
  v.literal("mild"),
  v.literal("moderate"),
  v.literal("severe"),
);

export function defaultUserProfile(userId: string) {
  return {
    userId,
    email: undefined as string | undefined,
    displayName: undefined as string | undefined,
    age: undefined as number | undefined,
    biologicalSex: undefined as
      | "male"
      | "female"
      | "other"
      | "prefer_not_to_say"
      | undefined,
    preferredLocation: "chiang-mai",
    preferredLanguage: "auto" as const,
    conditions: [] as string[],
    medications: undefined as string | undefined,
    allergies: undefined as string | undefined,
    medicalNotes: undefined as string | undefined,
    smokingStatus: undefined as "never" | "former" | "current" | undefined,
    emergencyContact: undefined as string | undefined,
    activityProfile: "runner" as const,
    fitnessGoals: undefined as string | undefined,
    dailyRoutineContext: undefined as string | undefined,
    aiCustomInstructions: undefined as string | undefined,
    hasAirPurifier: true,
    preferredMask: "n95" as const,
    outdoorMinutesPerDay: 60,
    customAqiCeiling: undefined as number | undefined,
    onboardingCompleted: false,
    updatedAt: 0,
  };
}

export const getProfileAndSymptoms = query({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const [profileDoc, symptoms, credentialDoc] = await Promise.all([
      ctx.db
        .query("userProfiles")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db
        .query("symptomLogs")
        .withIndex("by_user_logged", (q) => q.eq("userId", userId))
        .order("desc")
        .take(15),
      ctx.db
        .query("accountCredentials")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
    ]);

    return {
      profile: profileDoc ?? defaultUserProfile(userId),
      hasSavedProfile: Boolean(profileDoc),
      hasEmailPassword: Boolean(credentialDoc),
      onboardingCompleted: Boolean(profileDoc?.onboardingCompleted),
      symptoms,
    };
  },
});

const upsertProfileArgs = {
  userId: v.string(),
  email: v.optional(v.union(v.string(), v.null())),
  displayName: v.optional(v.union(v.string(), v.null())),
  age: v.optional(v.union(v.number(), v.null())),
  biologicalSex: v.optional(v.union(biologicalSexValidator, v.null())),
  preferredLocation: v.optional(v.string()),
  preferredLanguage: v.optional(languageValidator),
  conditions: v.optional(v.array(v.string())),
  medications: v.optional(v.union(v.string(), v.null())),
  allergies: v.optional(v.union(v.string(), v.null())),
  medicalNotes: v.optional(v.union(v.string(), v.null())),
  smokingStatus: v.optional(v.union(smokingStatusValidator, v.null())),
  emergencyContact: v.optional(v.union(v.string(), v.null())),
  activityProfile: v.optional(activityProfileValidator),
  fitnessGoals: v.optional(v.union(v.string(), v.null())),
  dailyRoutineContext: v.optional(v.union(v.string(), v.null())),
  aiCustomInstructions: v.optional(v.union(v.string(), v.null())),
  hasAirPurifier: v.optional(v.boolean()),
  preferredMask: v.optional(maskValidator),
  outdoorMinutesPerDay: v.optional(v.number()),
  customAqiCeiling: v.optional(v.union(v.number(), v.null())),
  onboardingCompleted: v.optional(v.boolean()),
};

function resolveOptionalText(
  incoming: string | null | undefined,
  existing: string | undefined,
  maxLen = 600,
): string | undefined {
  if (incoming === undefined) return existing;
  if (incoming === null) return undefined;
  const trimmed = incoming.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : undefined;
}

async function applyUpsertProfile(
  ctx: {
    db: {
      query: (table: "userProfiles" | "accountCredentials") => any;
      patch: (id: any, doc: any) => Promise<void>;
      insert: (table: "userProfiles", doc: any) => Promise<any>;
      delete: (id: any) => Promise<void>;
    };
  },
  args: {
    userId: string;
    email?: string | null;
    displayName?: string | null;
    age?: number | null;
    biologicalSex?: "male" | "female" | "other" | "prefer_not_to_say" | null;
    preferredLocation?: string;
    preferredLanguage?: "auto" | "en" | "th";
    conditions?: string[];
    addConditions?: string[];
    removeConditions?: string[];
    medications?: string | null;
    allergies?: string | null;
    medicalNotes?: string | null;
    smokingStatus?: "never" | "former" | "current" | null;
    emergencyContact?: string | null;
    activityProfile?: "runner" | "cyclist" | "commuter" | "indoor_focused" | "general";
    fitnessGoals?: string | null;
    dailyRoutineContext?: string | null;
    aiCustomInstructions?: string | null;
    hasAirPurifier?: boolean;
    preferredMask?: "n95" | "kf94" | "surgical" | "none";
    outdoorMinutesPerDay?: number;
    customAqiCeiling?: number | null;
    onboardingCompleted?: boolean;
  },
) {
  const now = Date.now();
  const existing = await ctx.db
    .query("userProfiles")
    .withIndex("by_user", (q: any) => q.eq("userId", args.userId))
    .unique();

  const base = existing ?? defaultUserProfile(args.userId);

  let normalizedEmail = base.email;
  if (args.email !== undefined) {
    const existingCred = await ctx.db
      .query("accountCredentials")
      .withIndex("by_user", (q: any) => q.eq("userId", args.userId))
      .unique();

    if (args.email === null || args.email.trim() === "") {
      normalizedEmail = undefined;
      if (existingCred) {
        await ctx.db.delete(existingCred._id);
      }
    } else {
      normalizedEmail = args.email.trim().toLowerCase();
      // Ensure email uniqueness across other accounts
      const [emailOwner, credOwner] = await Promise.all([
        ctx.db
          .query("userProfiles")
          .withIndex("by_email", (q: any) => q.eq("email", normalizedEmail))
          .first(),
        ctx.db
          .query("accountCredentials")
          .withIndex("by_email", (q: any) => q.eq("email", normalizedEmail))
          .first(),
      ]);
      if (
        (emailOwner && emailOwner.userId !== args.userId) ||
        (credOwner && credOwner.userId !== args.userId)
      ) {
        throw new Error(
          `An account with ${normalizedEmail} already exists. Use "Sign In" to load that account.`,
        );
      }
      if (existingCred && existingCred.email !== normalizedEmail) {
        await ctx.db.delete(existingCred._id);
      }
    }
  }

  const age =
    args.age === null
      ? undefined
      : args.age !== undefined && Number.isFinite(args.age)
        ? Math.max(1, Math.min(120, Math.round(args.age)))
        : base.age;

  const biologicalSex =
    args.biologicalSex === null
      ? undefined
      : args.biologicalSex !== undefined
        ? args.biologicalSex
        : base.biologicalSex;

  const smokingStatus =
    args.smokingStatus === null
      ? undefined
      : args.smokingStatus !== undefined
        ? args.smokingStatus
        : base.smokingStatus;

  const customAqiCeiling =
    args.customAqiCeiling === null
      ? undefined
      : args.customAqiCeiling !== undefined
        ? Math.max(25, Math.min(200, Math.round(args.customAqiCeiling)))
        : base.customAqiCeiling;

  const outdoorMinutesPerDay =
    args.outdoorMinutesPerDay !== undefined
      ? Math.max(0, Math.min(720, Math.round(args.outdoorMinutesPerDay)))
      : base.outdoorMinutesPerDay;

  const normalizeConditions = (list: string[]) =>
    list.map((c) => c.trim().toLowerCase()).filter(Boolean);

  let nextConditions: string[] = base.conditions;
  if (args.conditions !== undefined) {
    nextConditions = Array.from(new Set(normalizeConditions(args.conditions)));
  }
  if (args.addConditions !== undefined) {
    nextConditions = Array.from(
      new Set([...nextConditions, ...normalizeConditions(args.addConditions)]),
    );
  }
  if (args.removeConditions !== undefined && args.removeConditions.length > 0) {
    const toRemove = new Set(normalizeConditions(args.removeConditions));
    nextConditions = nextConditions.filter((c) => !toRemove.has(c));
  }

  const nextDoc = {
    userId: args.userId,
    email: normalizedEmail,
    displayName: resolveOptionalText(args.displayName, base.displayName, 80),
    age,
    biologicalSex,
    preferredLocation:
      args.preferredLocation !== undefined
        ? args.preferredLocation.trim() || "chiang-mai"
        : base.preferredLocation,
    preferredLanguage: args.preferredLanguage ?? base.preferredLanguage,
    conditions: nextConditions,
    medications: resolveOptionalText(args.medications, base.medications, 400),
    allergies: resolveOptionalText(args.allergies, base.allergies, 300),
    medicalNotes: resolveOptionalText(args.medicalNotes, base.medicalNotes, 800),
    smokingStatus,
    emergencyContact: resolveOptionalText(
      args.emergencyContact,
      base.emergencyContact,
      160,
    ),
    activityProfile: args.activityProfile ?? base.activityProfile,
    fitnessGoals: resolveOptionalText(args.fitnessGoals, base.fitnessGoals, 500),
    dailyRoutineContext: resolveOptionalText(
      args.dailyRoutineContext,
      base.dailyRoutineContext,
      500,
    ),
    aiCustomInstructions: resolveOptionalText(
      args.aiCustomInstructions,
      base.aiCustomInstructions,
      500,
    ),
    hasAirPurifier: args.hasAirPurifier ?? base.hasAirPurifier,
    preferredMask: args.preferredMask ?? base.preferredMask,
    outdoorMinutesPerDay,
    customAqiCeiling,
    onboardingCompleted:
      args.onboardingCompleted !== undefined
        ? args.onboardingCompleted
        : base.onboardingCompleted,
    updatedAt: now,
  };

  if (existing) {
    await ctx.db.patch(existing._id, nextDoc);
  } else {
    await ctx.db.insert("userProfiles", nextDoc);
  }

  return nextDoc;
}

export const upsertProfile = mutation({
  args: upsertProfileArgs,
  handler: async (ctx, args) => {
    return await applyUpsertProfile(ctx, args);
  },
});

export const upsertProfileInternal = internalMutation({
  args: {
    ...upsertProfileArgs,
    addConditions: v.optional(v.array(v.string())),
    removeConditions: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    return await applyUpsertProfile(ctx, args);
  },
});

export const saveEmailCredentialInternal = internalMutation({
  args: {
    userId: v.string(),
    email: v.string(),
    passwordHash: v.string(),
    passwordSalt: v.string(),
    iterations: v.number(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const [profileOwner, credOwner, existingForUser] = await Promise.all([
      ctx.db
        .query("userProfiles")
        .withIndex("by_email", (q) => q.eq("email", args.email))
        .first(),
      ctx.db
        .query("accountCredentials")
        .withIndex("by_email", (q) => q.eq("email", args.email))
        .first(),
      ctx.db
        .query("accountCredentials")
        .withIndex("by_user", (q) => q.eq("userId", args.userId))
        .unique(),
    ]);

    if (
      (profileOwner && profileOwner.userId !== args.userId) ||
      (credOwner && credOwner.userId !== args.userId)
    ) {
      throw new Error(
        `An account with ${args.email} already exists. Use "Sign In" to load that account.`,
      );
    }

    const credDoc = {
      userId: args.userId,
      email: args.email,
      passwordHash: args.passwordHash,
      passwordSalt: args.passwordSalt,
      iterations: args.iterations,
      failedAttempts: 0,
      lockedUntil: undefined,
      updatedAt: now,
    };

    if (existingForUser) {
      await ctx.db.patch(existingForUser._id, credDoc);
    } else {
      await ctx.db.insert("accountCredentials", credDoc);
    }

    const existingProfile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .unique();
    if (existingProfile && existingProfile.email !== args.email) {
      await ctx.db.patch(existingProfile._id, {
        email: args.email,
        updatedAt: now,
      });
    }
  },
});

export const getCredentialByEmailInternal = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const cred = await ctx.db
      .query("accountCredentials")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    if (cred) {
      const profile = await ctx.db
        .query("userProfiles")
        .withIndex("by_user", (q) => q.eq("userId", cred.userId))
        .unique();

      return {
        kind: "credential" as const,
        cred,
        displayName: profile?.displayName,
      };
    }

    const legacyProfile = await ctx.db
      .query("userProfiles")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    if (!legacyProfile) return null;

    const existingCredForUser = await ctx.db
      .query("accountCredentials")
      .withIndex("by_user", (q) => q.eq("userId", legacyProfile.userId))
      .unique();
    if (existingCredForUser) return null;

    return {
      kind: "legacy" as const,
      userId: legacyProfile.userId,
      email: legacyProfile.email ?? email,
      displayName: legacyProfile.displayName,
    };
  },
});

export const claimLegacyCredentialInternal = internalMutation({
  args: {
    email: v.string(),
    passwordHash: v.string(),
    passwordSalt: v.string(),
    iterations: v.number(),
  },
  handler: async (ctx, args) => {
    const [existingCredByEmail, legacyProfile] = await Promise.all([
      ctx.db
        .query("accountCredentials")
        .withIndex("by_email", (q) => q.eq("email", args.email))
        .first(),
      ctx.db
        .query("userProfiles")
        .withIndex("by_email", (q) => q.eq("email", args.email))
        .first(),
    ]);

    if (existingCredByEmail) {
      return {
        found: false as const,
        error:
          "This account already has a password. Please sign in with your email and password.",
      };
    }

    if (!legacyProfile) {
      return {
        found: false as const,
        error:
          "No legacy account found for this email. Switch to Create Account to set one up.",
      };
    }

    const existingCredForUser = await ctx.db
      .query("accountCredentials")
      .withIndex("by_user", (q) => q.eq("userId", legacyProfile.userId))
      .unique();

    if (existingCredForUser) {
      return {
        found: false as const,
        error:
          "This account already has a password. Please sign in with your email and password.",
      };
    }

    await ctx.db.insert("accountCredentials", {
      userId: legacyProfile.userId,
      email: args.email,
      passwordHash: args.passwordHash,
      passwordSalt: args.passwordSalt,
      iterations: args.iterations,
      failedAttempts: 0,
      lockedUntil: undefined,
      updatedAt: Date.now(),
    });

    return {
      found: true as const,
      userId: legacyProfile.userId,
      displayName: legacyProfile.displayName ?? args.email.split("@")[0],
      email: legacyProfile.email ?? args.email,
    };
  },
});

export const recordSignInAttemptInternal = internalMutation({
  args: {
    credId: v.id("accountCredentials"),
    success: v.boolean(),
  },
  handler: async (ctx, { credId, success }) => {
    const cred = await ctx.db.get(credId);
    if (!cred) return;
    const now = Date.now();
    if (success) {
      await ctx.db.patch(credId, {
        failedAttempts: 0,
        lockedUntil: undefined,
      });
      return;
    }
    const priorFailed =
      cred.lockedUntil && cred.lockedUntil <= now ? 0 : cred.failedAttempts;
    const nextFailed = priorFailed + 1;
    await ctx.db.patch(credId, {
      failedAttempts: nextFailed,
      lockedUntil:
        nextFailed >= MAX_FAILED_SIGNIN_ATTEMPTS
          ? now + SIGNIN_LOCKOUT_MS
          : undefined,
    });
  },
});

export const setEmailPassword = action({
  args: {
    userId: v.string(),
    email: v.string(),
    password: v.string(),
  },
  handler: async (ctx, { userId, email, password }): Promise<{ ok: true }> => {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !normalized.includes("@")) {
      throw new Error("Please enter a valid email address.");
    }
    if (
      password.length < MIN_PASSWORD_LENGTH ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      throw new Error(
        `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
      );
    }

    const saltBytes = new Uint8Array(16);
    crypto.getRandomValues(saltBytes);
    const passwordSalt = bytesToHex(saltBytes);
    const passwordHash = await derivePasswordHash(
      password,
      passwordSalt,
      PBKDF2_ITERATIONS,
    );

    await ctx.runMutation(internal.profile.saveEmailCredentialInternal, {
      userId,
      email: normalized,
      passwordHash,
      passwordSalt,
      iterations: PBKDF2_ITERATIONS,
    });

    return { ok: true };
  },
});

export const signInByEmail = action({
  args: {
    email: v.string(),
    password: v.string(),
  },
  handler: async (
    ctx,
    { email, password },
  ): Promise<
    | { found: true; userId: string; displayName: string; email: string }
    | { found: false; error: string; needsPasswordSetup?: boolean }
  > => {
    const normalized = email.trim().toLowerCase();
    if (!normalized) {
      return { found: false, error: "Invalid email or password." };
    }

    const record = await ctx.runQuery(
      internal.profile.getCredentialByEmailInternal,
      { email: normalized },
    );
    if (!record) {
      return { found: false, error: "Invalid email or password." };
    }

    if (record.kind === "legacy") {
      return {
        found: false,
        needsPasswordSetup: true,
        error:
          "This account was created before passwords were required. Set a new password below to secure and restore it.",
      };
    }

    if (!password) {
      return { found: false, error: "Invalid email or password." };
    }

    const now = Date.now();
    if (record.cred.lockedUntil && record.cred.lockedUntil > now) {
      return {
        found: false,
        error:
          "Too many failed sign-in attempts. Please wait 15 minutes and try again.",
      };
    }

    const candidateHash = await derivePasswordHash(
      password,
      record.cred.passwordSalt,
      record.cred.iterations,
    );
    const valid = constantTimeEqual(
      hexToBytes(candidateHash),
      hexToBytes(record.cred.passwordHash),
    );

    await ctx.runMutation(internal.profile.recordSignInAttemptInternal, {
      credId: record.cred._id,
      success: valid,
    });

    if (!valid) {
      return { found: false, error: "Invalid email or password." };
    }

    return {
      found: true,
      userId: record.cred.userId,
      displayName: record.displayName ?? normalized.split("@")[0],
      email: record.cred.email,
    };
  },
});

export const claimLegacyEmailAccount = action({
  args: {
    email: v.string(),
    password: v.string(),
  },
  handler: async (
    ctx,
    { email, password },
  ): Promise<
    | { found: true; userId: string; displayName: string; email: string }
    | { found: false; error: string }
  > => {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !normalized.includes("@")) {
      return { found: false, error: "Please enter a valid email address." };
    }
    if (
      password.length < MIN_PASSWORD_LENGTH ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      return {
        found: false,
        error: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
      };
    }

    const saltBytes = new Uint8Array(16);
    crypto.getRandomValues(saltBytes);
    const passwordSalt = bytesToHex(saltBytes);
    const passwordHash = await derivePasswordHash(
      password,
      passwordSalt,
      PBKDF2_ITERATIONS,
    );

    return await ctx.runMutation(
      internal.profile.claimLegacyCredentialInternal,
      {
        email: normalized,
        passwordHash,
        passwordSalt,
        iterations: PBKDF2_ITERATIONS,
      },
    );
  },
});

const logSymptomArgs = {
  userId: v.string(),
  symptoms: v.array(v.string()),
  severity: severityValidator,
  note: v.optional(v.string()),
};

async function applyLogSymptom(
  ctx: any,
  args: {
    userId: string;
    symptoms: string[];
    severity: "none" | "mild" | "moderate" | "severe";
    note?: string;
  },
) {
  const [latestAqi, latestHrv, latestPulseOx] = await Promise.all([
    ctx.db
      .query("airQualityReadings")
      .withIndex("by_user_fetched", (q: any) => q.eq("userId", args.userId))
      .order("desc")
      .first(),
    ctx.db
      .query("garminHrv")
      .withIndex("by_user_date", (q: any) => q.eq("userId", args.userId))
      .order("desc")
      .first(),
    ctx.db
      .query("garminPulseOx")
      .withIndex("by_user_date", (q: any) => q.eq("userId", args.userId))
      .order("desc")
      .first(),
  ]);

  const cleanedSymptoms = Array.from(
    new Set(args.symptoms.map((s) => s.trim().toLowerCase()).filter(Boolean)),
  );
  if (cleanedSymptoms.length === 0) {
    cleanedSymptoms.push("feeling_great");
  }

  const doc = {
    userId: args.userId,
    symptoms: cleanedSymptoms,
    severity: args.severity,
    note: args.note?.trim() || undefined,
    aqiAtTime: latestAqi?.aqi,
    stationAtTime: latestAqi?.stationName,
    hrvAtTime: latestHrv?.lastNightAvgMs,
    spo2AtTime: latestPulseOx?.averageSpo2 ?? latestPulseOx?.latestSpo2,
    loggedAt: Date.now(),
  };

  const id = await ctx.db.insert("symptomLogs", doc);
  return { _id: id, ...doc };
}

export const logSymptom = mutation({
  args: logSymptomArgs,
  handler: async (ctx, args) => {
    return await applyLogSymptom(ctx, args);
  },
});

export const logSymptomInternal = internalMutation({
  args: logSymptomArgs,
  handler: async (ctx, args) => {
    return await applyLogSymptom(ctx, args);
  },
});

export const deleteSymptom = mutation({
  args: {
    userId: v.string(),
    symptomId: v.id("symptomLogs"),
  },
  handler: async (ctx, { userId, symptomId }) => {
    const row = await ctx.db.get(symptomId);
    if (!row || row.userId !== userId) {
      return { deleted: false };
    }
    await ctx.db.delete(symptomId);
    return { deleted: true };
  },
});
