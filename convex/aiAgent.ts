import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  action,
  env,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { fetchWaqiFeed, searchWaqiStations } from "./airQuality";
import { computePm25Exposure, computeUserContext } from "./garminHelpers";
import { defaultUserProfile } from "./profile";

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiPart {
  text?: string;
  thoughtSignature?: string;
  functionCall?: {
    name: string;
    args?: Record<string, unknown>;
    id?: string;
  };
  functionResponse?: {
    name: string;
    id?: string;
    response: Record<string, unknown>;
  };
}

interface GeminiContent {
  role: "user" | "model" | "function";
  parts: GeminiPart[];
}

interface GeminiResponse {
  candidates?: Array<{
    content?: GeminiContent;
    finishReason?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

const AGENT_TOOLS = [
  {
    functionDeclarations: [
      {
        name: "fetch_city_air_quality",
        description:
          "Fetch live AQICN/WAQI air quality, PM2.5, PM10, weather, and multi-day PM2.5 forecast for any city, Chiang Mai district, or station ID (e.g. 'chiang-mai', 'thailand/chiangmai/city-hall', 'bangkok', '@6817', 'pai'). Also saves it as the user's current station if setAsActive is true.",
        parameters: {
          type: "OBJECT",
          properties: {
            location: {
              type: "STRING",
              description:
                "City name, WAQI slug, or @uid station identifier (e.g. 'chiang-mai', 'bangkok', '@6817').",
            },
            setAsActive: {
              type: "BOOLEAN",
              description:
                "Set to true if the user is switching their active monitored location.",
            },
          },
          required: ["location"],
        },
      },
      {
        name: "search_local_stations",
        description:
          "Search live AQICN monitoring stations by keyword (e.g. 'chiang mai', 'bangkok', 'lamphun', 'chiang rai') to compare air quality across multiple stations.",
        parameters: {
          type: "OBJECT",
          properties: {
            keyword: {
              type: "STRING",
              description: "Search keyword for stations, e.g. 'chiang mai'.",
            },
          },
          required: ["keyword"],
        },
      },
      {
        name: "update_health_profile",
        description:
          "Update the user's account details, medical record, or personal AI context when they share their name, age, conditions (asthma, allergic_rhinitis, sensitive_lungs, copd, cardiovascular, pregnancy, sinusitis, migraine), medications/inhalers, allergies, medical notes, fitness goals, daily routine/commute, custom AI instructions, activity style, mask preference, air purifier, or custom AQI ceiling.",
        parameters: {
          type: "OBJECT",
          properties: {
            displayName: {
              type: "STRING",
              description: "User's name or nickname.",
            },
            age: {
              type: "NUMBER",
              description: "User's age in years (1-120).",
            },
            conditions: {
              type: "ARRAY",
              items: { type: "STRING" },
              description:
                "Conditions to add to the user's profile (merged with existing conditions; previously saved conditions are preserved). Allowed values: asthma, allergic_rhinitis, sensitive_lungs, copd, cardiovascular, pregnancy, sinusitis, migraine.",
            },
            removeConditions: {
              type: "ARRAY",
              items: { type: "STRING" },
              description:
                "Conditions to remove from the user's profile ONLY if the user explicitly says they no longer have them.",
            },
            medications: {
              type: "STRING",
              description: "Current medications or inhalers (e.g. 'Symbicort daily, Salbutamol rescue inhaler').",
            },
            allergies: {
              type: "STRING",
              description: "Known allergies or environmental triggers (e.g. 'biomass smoke, dust mites, pollen').",
            },
            medicalNotes: {
              type: "STRING",
              description: "Additional medical history or doctor's guidance.",
            },
            fitnessGoals: {
              type: "STRING",
              description: "Training schedule or fitness goals.",
            },
            dailyRoutineContext: {
              type: "STRING",
              description: "Commute, work environment, or home setup details.",
            },
            aiCustomInstructions: {
              type: "STRING",
              description: "User's preferred style or custom instructions for AI answers.",
            },
            activityProfile: {
              type: "STRING",
              description:
                "One of: runner, cyclist, commuter, indoor_focused, general.",
            },
            hasAirPurifier: { type: "BOOLEAN" },
            preferredMask: {
              type: "STRING",
              description: "One of: n95, kf94, surgical, none.",
            },
            preferredLocation: { type: "STRING" },
            customAqiCeiling: { type: "NUMBER" },
          },
        },
      },
      {
        name: "log_symptom_checkin",
        description:
          "Log the user's current respiratory or haze-related symptoms along with a snapshot of current AQI and Garmin HRV/SpO2.",
        parameters: {
          type: "OBJECT",
          properties: {
            symptoms: {
              type: "ARRAY",
              items: { type: "STRING" },
              description:
                "List of symptoms from: dry_throat, cough, eye_irritation, headache, shortness_of_breath, fatigue, feeling_great.",
            },
            severity: {
              type: "STRING",
              description: "One of: none, mild, moderate, severe.",
            },
            note: {
              type: "STRING",
              description: "Short optional context note.",
            },
          },
          required: ["symptoms", "severity"],
        },
      },
    ],
  },
];

function getGeminiConfig() {
  const apiKey = env.GEMINI_API_KEY?.trim();
  const model = env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return { apiKey, model };
}

async function callGemini(params: {
  apiKey: string;
  model: string;
  systemInstruction: string;
  contents: GeminiContent[];
  useTools?: boolean;
  responseMimeType?: string;
}): Promise<GeminiResponse> {
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(params.model)}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const payload: Record<string, unknown> = {
    systemInstruction: {
      parts: [{ text: params.systemInstruction }],
    },
    contents: params.contents,
    generationConfig: {
      temperature: params.responseMimeType ? 0.35 : 0.6,
      maxOutputTokens: 900,
      ...(params.responseMimeType
        ? { responseMimeType: params.responseMimeType }
        : {}),
    },
  };

  if (params.useTools) {
    payload.tools = AGENT_TOOLS;
  }

  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const json = (await resp.json()) as GeminiResponse;
  if (!resp.ok || json.error) {
    throw new Error(
      `Gemini API error (${resp.status}): ${json.error?.message ?? "Unknown error"}`,
    );
  }
  return json;
}

function buildSystemInstruction(snapshot: {
  userContext: ReturnType<typeof computeUserContext>;
  latestReading: {
    aqi: number;
    stationName: string;
    pm25?: number;
    pm10?: number;
    o3?: number;
    temperatureC?: number;
    humidityPct?: number;
    windMs?: number;
    measuredAt?: string;
    forecastPm25?: Array<{ day: string; avg: number; min: number; max: number }>;
  } | null;
  exposure: ReturnType<typeof computePm25Exposure> | null;
  profile: {
    displayName?: string;
    age?: number;
    biologicalSex?: string;
    preferredLocation: string;
    preferredLanguage: "auto" | "en" | "th";
    conditions: string[];
    medications?: string;
    allergies?: string;
    medicalNotes?: string;
    smokingStatus?: string;
    emergencyContact?: string;
    activityProfile: string;
    fitnessGoals?: string;
    dailyRoutineContext?: string;
    aiCustomInstructions?: string;
    hasAirPurifier: boolean;
    preferredMask: string;
    outdoorMinutesPerDay: number;
    customAqiCeiling?: number;
  };
  recentSymptoms: Array<{
    symptoms: string[];
    severity: string;
    aqiAtTime?: number;
    loggedAt: number;
  }>;
}, latestUserMessage?: string, overrideLanguage?: "en" | "th"): string {
  const ctx = snapshot.userContext;
  const r = snapshot.latestReading;
  const p = snapshot.profile;

  const userWroteThai = Boolean(
    latestUserMessage && /[\u0E00-\u0E7F]/.test(latestUserMessage),
  );
  const langRule =
    overrideLanguage === "th"
      ? "LANGUAGE REQUIREMENT: Respond strictly in natural, friendly Thai (ภาษาไทย)."
      : overrideLanguage === "en"
        ? "LANGUAGE REQUIREMENT: Respond strictly in clear, warm English (do NOT switch to Thai even if AQICN station names contain Thai characters)."
        : p.preferredLanguage === "th" && !latestUserMessage
          ? "LANGUAGE REQUIREMENT: Respond in natural, friendly Thai (ภาษาไทย)."
          : p.preferredLanguage === "en" && !userWroteThai
            ? "LANGUAGE REQUIREMENT: Respond strictly in clear, warm English (even if station names or tool outputs include Thai text)."
            : userWroteThai
              ? "LANGUAGE REQUIREMENT: The user wrote in Thai. You MUST reply in natural, friendly Thai (ภาษาไทย)."
              : "LANGUAGE REQUIREMENT: The user wrote in English. You MUST reply strictly in clear, warm English (do NOT switch to Thai even if AQICN station names contain Thai characters).";

  return [
    "You are doolae (ดูแล), a personal air-quality & wearable health AI coach built for people living in Chiang Mai and across Asia.",
    langRule,
    "Always ground your guidance in the user's REAL live numbers below — cite specific metrics (AQI, PM2.5, personal threshold, HRV, RHR, SpO2, Body Battery, conditions, or forecast) rather than generic advice.",
    "Use your tools proactively whenever the user asks about another city/station, wants to compare Chiang Mai neighborhoods, shares health conditions/gear preferences, or reports symptoms.",
    "Keep answers concise, structured, and immediately actionable (clear go/caution/stay-indoors verdict, mask type, workout intensity/timing, indoor filtration). Use short bullet points where helpful.",
    "Safety note: You are a wellness assistant, not a doctor. If the user reports severe shortness of breath, chest pain, or SpO2 persistently below 92%, clearly advise seeking medical care.",
    "",
    "=== LIVE USER SNAPSHOT ===",
    `Garmin Connected: ${ctx.connected ? `Yes (${ctx.mode ?? "live"})` : "No"}`,
    `Cardiopulmonary Sensitivity: ${ctx.cardiopulmonarySensitivity.toUpperCase()} | Personal AQI Alert Threshold: ${ctx.recommendedAqiAlertThreshold}`,
    `Sensitivity Drivers: ${ctx.sensitivityReasons.join("; ")}`,
    ctx.connected
      ? `Biometrics: RHR ${ctx.restingHrBpm ?? "—"} bpm (baseline ${ctx.restingHrBaselineBpm ?? "—"}), Overnight HRV ${ctx.hrvLastNightMs ?? "—"} ms (${ctx.hrvTrend}, 7d avg ${ctx.hrv7DayAvgMs ?? "—"} ms), SpO2 avg ${ctx.spo2AvgPct ?? "—"}% (min ${ctx.spo2MinPct ?? "—"}%), Resp ${ctx.respirationAvgBpm ?? "—"} brpm, Stress ${ctx.stressAvg ?? "—"}/100, Body Battery ${ctx.bodyBatteryLatest ?? "—"}/100, Sleep ${ctx.sleepDurationHours ?? "—"}h (score ${ctx.sleepScore ?? "—"}/100).`
      : "Biometrics: Not connected yet (user can connect Garmin via Personal API or OAuth 2.0 in the Garmin & Dev tab).",
    "",
    r
      ? `Live Air Quality (${r.stationName}): US AQI ${r.aqi}, PM2.5 AQI ${r.pm25 ?? "—"}, PM10 ${r.pm10 ?? "—"}, O3 ${r.o3 ?? "—"}, Temp ${r.temperatureC ?? "—"}°C, Humidity ${r.humidityPct ?? "—"}%, Wind ${r.windMs ?? "—"} m/s, Time ${r.measuredAt ?? "recent"}.`
      : "Live Air Quality: No reading loaded yet — call fetch_city_air_quality if needed.",
    r?.forecastPm25 && r.forecastPm25.length > 0
      ? `PM2.5 Daily Forecast (AQI): ${r.forecastPm25.map((d) => `${d.day}: avg ${d.avg} (${d.min}-${d.max})`).join(", ")}`
      : "PM2.5 Forecast: Not available on current reading.",
    snapshot.exposure
      ? `Estimated Daily PM2.5 Exposure: outdoor ${snapshot.exposure.outdoorPm25UgM3} µg/m³, effective 24h avg ${snapshot.exposure.effectiveDailyAvgUgM3} µg/m³ (${snapshot.exposure.whoMultiple}x WHO guideline), mask/HEPA cuts exposure by ${snapshot.exposure.exposureReductionPct}%.`
      : "",
    "",
    `Health Profile: Activity=${p.activityProfile}, Conditions=[${p.conditions.join(", ") || "none"}], Preferred Mask=${p.preferredMask.toUpperCase()}, Home HEPA Purifier=${p.hasAirPurifier ? "Yes" : "No"}, Typical Outdoor=${p.outdoorMinutesPerDay} min/day, Home Location=${p.preferredLocation}${p.customAqiCeiling ? `, Custom AQI Ceiling=${p.customAqiCeiling}` : ""}.`,
    "",
    "=== USER ACCOUNT, MEDICAL RECORD & PERSONAL AI CONTEXT ===",
    `Name: ${p.displayName ?? "Not provided"} | Age: ${p.age ?? "Not provided"} | Biological Sex: ${p.biologicalSex ?? "Not specified"} | Smoking Status: ${p.smokingStatus ?? "Not specified"}`,
    `Medications / Inhalers: ${p.medications ?? "None listed"}`,
    `Known Allergies & Triggers: ${p.allergies ?? "None listed"}`,
    `Medical History / Doctor's Notes: ${p.medicalNotes ?? "None listed"}`,
    `Fitness Goals & Training Schedule: ${p.fitnessGoals ?? "Not specified"}`,
    `Daily Routine & Commute Context: ${p.dailyRoutineContext ?? "Not specified"}`,
    p.aiCustomInstructions
      ? `CUSTOM USER INSTRUCTIONS (FOLLOW CAREFULLY): ${p.aiCustomInstructions}`
      : "",
    p.displayName
      ? `Personalization rule: Address the user warmly by name (${p.displayName}) and tailor advice precisely to their age, medical record, medications/inhalers, routine, and fitness goals.`
      : "",
    snapshot.recentSymptoms.length > 0
      ? `Recent Symptoms: ${snapshot.recentSymptoms
          .slice(0, 3)
          .map(
            (s) =>
              `${s.symptoms.join("+")} (${s.severity}, AQI ${s.aqiAtTime ?? "?"})`,
          )
          .join(" | ")}`
      : "Recent Symptoms: None logged.",
  ]
    .filter(Boolean)
    .join("\n");
}

// ---- Reactive Queries ----

export const getAgentState = query({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const [messages, latestBriefing] = await Promise.all([
      ctx.db
        .query("agentMessages")
        .withIndex("by_user_created", (q) => q.eq("userId", userId))
        .order("desc")
        .take(50),
      ctx.db
        .query("dailyBriefings")
        .withIndex("by_user_generated", (q) => q.eq("userId", userId))
        .order("desc")
        .first(),
    ]);

    return {
      geminiConfigured: Boolean(env.GEMINI_API_KEY?.trim()),
      model: env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
      messages: messages.reverse(),
      latestBriefing: latestBriefing ?? null,
    };
  },
});

// ---- Batched Internal Query for Actions (Convex Best Practice) ----

export const getFullAgentContext = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const [
      connection,
      dailies,
      hrvs,
      stresses,
      pulseOxes,
      respirations,
      sleeps,
      latestReading,
      profileDoc,
      recentSymptoms,
      messages,
    ] = await Promise.all([
      ctx.db
        .query("garminConnections")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db
        .query("garminDailies")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminHrv")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminStress")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminPulseOx")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminRespiration")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("garminSleeps")
        .withIndex("by_user_date", (q) => q.eq("userId", userId))
        .order("desc")
        .take(7),
      ctx.db
        .query("airQualityReadings")
        .withIndex("by_user_fetched", (q) => q.eq("userId", userId))
        .order("desc")
        .first(),
      ctx.db
        .query("userProfiles")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db
        .query("symptomLogs")
        .withIndex("by_user_logged", (q) => q.eq("userId", userId))
        .order("desc")
        .take(5),
      ctx.db
        .query("agentMessages")
        .withIndex("by_user_created", (q) => q.eq("userId", userId))
        .order("desc")
        .take(16),
    ]);

    const profile = profileDoc ?? defaultUserProfile(userId);
    const userContext = computeUserContext({
      connected: connection?.status === "connected",
      mode: connection?.mode ?? null,
      lastUpdatedAt: connection?.lastSyncAt ?? connection?.updatedAt ?? null,
      dailies,
      hrvs,
      stresses,
      pulseOxes,
      respirations,
      sleeps,
      profile,
      recentSymptoms,
    });

    const exposure = latestReading
      ? computePm25Exposure({
          pm25Aqi: latestReading.pm25 ?? latestReading.aqi,
          outdoorMinutes: profile.outdoorMinutesPerDay,
          hasAirPurifier: profile.hasAirPurifier,
          maskType: profile.preferredMask,
          isActiveExercise:
            profile.activityProfile === "runner" ||
            profile.activityProfile === "cyclist",
        })
      : null;

    return {
      userContext,
      latestReading: latestReading ?? null,
      exposure,
      profile,
      recentSymptoms,
      recentMessages: messages.reverse(),
    };
  },
});

// ---- Mutations (Intent Capture + Scheduled Action Pattern) ----

export const sendMessage = mutation({
  args: {
    userId: v.string(),
    text: v.string(),
  },
  handler: async (ctx, { userId, text }) => {
    const trimmed = text.trim();
    if (!trimmed) {
      throw new Error("Message cannot be empty.");
    }
    const now = Date.now();
    await ctx.db.insert("agentMessages", {
      userId,
      role: "user",
      content: trimmed,
      status: "complete",
      createdAt: now,
    });

    const assistantMsgId = await ctx.db.insert("agentMessages", {
      userId,
      role: "assistant",
      content: "",
      status: "pending",
      createdAt: now + 1,
    });

    await ctx.scheduler.runAfter(0, internal.aiAgent.runAgentTurn, {
      userId,
      assistantMessageId: assistantMsgId,
    });

    return { assistantMessageId: assistantMsgId };
  },
});

const CLEAR_BATCH_SIZE = 500;

export const clearConversation = mutation({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const cutoff = Date.now();
    const msgs = await ctx.db
      .query("agentMessages")
      .withIndex("by_user_created", (q) =>
        q.eq("userId", userId).lte("createdAt", cutoff),
      )
      .order("desc")
      .take(CLEAR_BATCH_SIZE);
    for (const msg of msgs) {
      await ctx.db.delete(msg._id);
    }
    if (msgs.length === CLEAR_BATCH_SIZE) {
      await ctx.scheduler.runAfter(0, internal.aiAgent.clearConversationBatch, {
        userId,
        beforeCreatedAt: cutoff,
      });
    }
    return { deleted: msgs.length };
  },
});

export const clearConversationBatch = internalMutation({
  args: {
    userId: v.string(),
    beforeCreatedAt: v.number(),
  },
  handler: async (ctx, { userId, beforeCreatedAt }) => {
    const msgs = await ctx.db
      .query("agentMessages")
      .withIndex("by_user_created", (q) =>
        q.eq("userId", userId).lte("createdAt", beforeCreatedAt),
      )
      .order("desc")
      .take(CLEAR_BATCH_SIZE);
    for (const msg of msgs) {
      await ctx.db.delete(msg._id);
    }
    if (msgs.length === CLEAR_BATCH_SIZE) {
      await ctx.scheduler.runAfter(0, internal.aiAgent.clearConversationBatch, {
        userId,
        beforeCreatedAt,
      });
    }
    return { deleted: msgs.length };
  },
});

export const finalizeAssistantMessage = internalMutation({
  args: {
    messageId: v.id("agentMessages"),
    content: v.string(),
    status: v.union(v.literal("complete"), v.literal("error")),
    model: v.optional(v.string()),
    toolCalls: v.optional(
      v.array(v.object({ name: v.string(), summary: v.string() })),
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.messageId, {
      content: args.content,
      status: args.status,
      model: args.model,
      toolCalls: args.toolCalls,
    });
  },
});

export const saveDailyBriefing = internalMutation({
  args: {
    userId: v.string(),
    verdict: v.union(
      v.literal("go"),
      v.literal("caution"),
      v.literal("stay_indoors"),
    ),
    headline: v.string(),
    summary: v.string(),
    bestWindow: v.string(),
    maskAdvice: v.string(),
    workoutAdvice: v.string(),
    indoorAdvice: v.string(),
    language: v.union(v.literal("en"), v.literal("th")),
    aqiSnapshot: v.optional(v.number()),
    stationSnapshot: v.optional(v.string()),
    sensitivitySnapshot: v.string(),
    model: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("dailyBriefings", {
      ...args,
      generatedAt: Date.now(),
    });
  },
});

// ---- Gemini Tool-Calling Execution Action ----

export const runAgentTurn = internalAction({
  args: {
    userId: v.string(),
    assistantMessageId: v.id("agentMessages"),
  },
  handler: async (ctx, { userId, assistantMessageId }) => {
    const { apiKey, model } = getGeminiConfig();
    if (!apiKey) {
      await ctx.runMutation(internal.aiAgent.finalizeAssistantMessage, {
        messageId: assistantMessageId,
        status: "error",
        content:
          "Gemini AI Agent is not configured yet. Set GEMINI_API_KEY in Convex environment variables (`npx convex env set GEMINI_API_KEY '...'`).",
      });
      return;
    }

    try {
      const snapshot = await ctx.runQuery(
        internal.aiAgent.getFullAgentContext,
        { userId },
      );

      // Build conversation history from completed messages (excluding the pending placeholder)
      const contents: GeminiContent[] = [];
      let latestUserMessage = "";
      for (const msg of snapshot.recentMessages) {
        if (msg._id === assistantMessageId) continue;
        if (msg.status !== "complete" || !msg.content.trim()) continue;
        if (msg.role === "user") {
          latestUserMessage = msg.content;
        }
        contents.push({
          role: msg.role === "user" ? "user" : "model",
          parts: [{ text: msg.content }],
        });
      }

      const systemInstruction = buildSystemInstruction(
        snapshot,
        latestUserMessage,
      );

      if (contents.length === 0) {
        contents.push({ role: "user", parts: [{ text: "Hello!" }] });
      }

      const toolAudit: Array<{ name: string; summary: string }> = [];
      let finalText = "";
      let lastPartialText = "";

      for (let step = 0; step < 4; step += 1) {
        const res = await callGemini({
          apiKey,
          model,
          systemInstruction,
          contents,
          useTools: true,
        });

        const modelContent = res.candidates?.[0]?.content;
        const parts = modelContent?.parts ?? [];
        const functionCalls = parts.filter((p) => p.functionCall);
        const stepText = parts
          .map((p) => p.text ?? "")
          .join("")
          .trim();

        if (functionCalls.length === 0) {
          finalText = stepText;
          break;
        }
        if (stepText) {
          lastPartialText = stepText;
        }

        // Preserve exact model parts (including thoughtSignature!) per Gemini 3.x spec
        contents.push({
          role: "model",
          parts,
        });

        const responseParts: GeminiPart[] = [];
        for (const fcPart of functionCalls) {
          const fc = fcPart.functionCall!;
          const argsObj = (fc.args ?? {}) as Record<string, unknown>;
          let toolResult: Record<string, unknown> = { ok: false };

          try {
            if (fc.name === "fetch_city_air_quality") {
              const location =
                typeof argsObj.location === "string"
                  ? argsObj.location
                  : "chiang-mai";
              const setAsActive = argsObj.setAsActive === true;
              const reading = await fetchWaqiFeed(
                { location },
                env.AQICN_TOKEN,
              );
              if (setAsActive) {
                await ctx.runMutation(
                  internal.airQuality.saveAirQualityReading,
                  {
                    userId,
                    ...reading,
                  },
                );
              }
              toolAudit.push({
                name: "fetch_city_air_quality",
                summary: `${reading.stationName}: AQI ${reading.aqi} (PM2.5 ${reading.pm25 ?? "—"})`,
              });
              toolResult = {
                ok: true,
                stationName: reading.stationName,
                aqi: reading.aqi,
                dominantPollutant: reading.dominantPollutant,
                pm25: reading.pm25,
                pm10: reading.pm10,
                o3: reading.o3,
                temperatureC: reading.temperatureC,
                humidityPct: reading.humidityPct,
                windMs: reading.windMs,
                measuredAt: reading.measuredAt,
                forecastPm25: reading.forecastPm25 ?? [],
                savedAsActive: setAsActive,
              };
            } else if (fc.name === "search_local_stations") {
              const keyword =
                typeof argsObj.keyword === "string"
                  ? argsObj.keyword
                  : "chiang mai";
              const found = await searchWaqiStations(keyword, env.AQICN_TOKEN);
              toolAudit.push({
                name: "search_local_stations",
                summary: `Found ${found.stations.length} stations for "${keyword}"`,
              });
              toolResult = {
                ok: true,
                keyword,
                stations: found.stations.slice(0, 6),
              };
            } else if (fc.name === "update_health_profile") {
              const validActivities = new Set([
                "runner",
                "cyclist",
                "commuter",
                "indoor_focused",
                "general",
              ]);
              const validMasks = new Set(["n95", "kf94", "surgical", "none"]);
              const updated = await ctx.runMutation(
                internal.profile.upsertProfileInternal,
                {
                  userId,
                  displayName:
                    typeof argsObj.displayName === "string"
                      ? argsObj.displayName
                      : undefined,
                  age:
                    typeof argsObj.age === "number" ? argsObj.age : undefined,
                  addConditions: Array.isArray(argsObj.conditions)
                    ? argsObj.conditions.filter(
                        (c): c is string => typeof c === "string",
                      )
                    : undefined,
                  removeConditions: Array.isArray(argsObj.removeConditions)
                    ? argsObj.removeConditions.filter(
                        (c): c is string => typeof c === "string",
                      )
                    : undefined,
                  medications:
                    typeof argsObj.medications === "string"
                      ? argsObj.medications
                      : undefined,
                  allergies:
                    typeof argsObj.allergies === "string"
                      ? argsObj.allergies
                      : undefined,
                  medicalNotes:
                    typeof argsObj.medicalNotes === "string"
                      ? argsObj.medicalNotes
                      : undefined,
                  fitnessGoals:
                    typeof argsObj.fitnessGoals === "string"
                      ? argsObj.fitnessGoals
                      : undefined,
                  dailyRoutineContext:
                    typeof argsObj.dailyRoutineContext === "string"
                      ? argsObj.dailyRoutineContext
                      : undefined,
                  aiCustomInstructions:
                    typeof argsObj.aiCustomInstructions === "string"
                      ? argsObj.aiCustomInstructions
                      : undefined,
                  activityProfile:
                    typeof argsObj.activityProfile === "string" &&
                    validActivities.has(argsObj.activityProfile)
                      ? (argsObj.activityProfile as
                          | "runner"
                          | "cyclist"
                          | "commuter"
                          | "indoor_focused"
                          | "general")
                      : undefined,
                  hasAirPurifier:
                    typeof argsObj.hasAirPurifier === "boolean"
                      ? argsObj.hasAirPurifier
                      : undefined,
                  preferredMask:
                    typeof argsObj.preferredMask === "string" &&
                    validMasks.has(argsObj.preferredMask)
                      ? (argsObj.preferredMask as
                          | "n95"
                          | "kf94"
                          | "surgical"
                          | "none")
                      : undefined,
                  preferredLocation:
                    typeof argsObj.preferredLocation === "string"
                      ? argsObj.preferredLocation
                      : undefined,
                  customAqiCeiling:
                    typeof argsObj.customAqiCeiling === "number"
                      ? argsObj.customAqiCeiling
                      : undefined,
                },
              );
              toolAudit.push({
                name: "update_health_profile",
                summary: `Saved profile (${updated.conditions.join(", ") || "standard"} · ${updated.activityProfile})`,
              });
              toolResult = { ok: true, profile: updated };
            } else if (fc.name === "log_symptom_checkin") {
              const validSev = new Set(["none", "mild", "moderate", "severe"]);
              const symptoms = Array.isArray(argsObj.symptoms)
                ? argsObj.symptoms.filter(
                    (s): s is string => typeof s === "string",
                  )
                : ["feeling_great"];
              const severity =
                typeof argsObj.severity === "string" &&
                validSev.has(argsObj.severity)
                  ? (argsObj.severity as "none" | "mild" | "moderate" | "severe")
                  : "mild";
              const note =
                typeof argsObj.note === "string" ? argsObj.note : undefined;

              const logged = await ctx.runMutation(
                internal.profile.logSymptomInternal,
                {
                  userId,
                  symptoms,
                  severity,
                  note,
                },
              );
              toolAudit.push({
                name: "log_symptom_checkin",
                summary: `Logged ${logged.symptoms.join(", ")} (${logged.severity})`,
              });
              toolResult = { ok: true, logged };
            } else {
              toolResult = { ok: false, error: `Unknown tool: ${fc.name}` };
            }
          } catch (toolErr) {
            toolResult = {
              ok: false,
              error:
                toolErr instanceof Error ? toolErr.message : "Tool call failed",
            };
          }

          responseParts.push({
            functionResponse: {
              name: fc.name,
              ...(fc.id ? { id: fc.id } : {}),
              response: toolResult,
            },
          });
        }

        contents.push({
          role: "user",
          parts: responseParts,
        });
      }

      if (
        !finalText &&
        contents[contents.length - 1]?.parts.some((p) => p.functionResponse)
      ) {
        const summaryRes = await callGemini({
          apiKey,
          model,
          systemInstruction,
          contents,
          useTools: false,
        });
        const summaryParts = summaryRes.candidates?.[0]?.content?.parts ?? [];
        finalText = summaryParts
          .map((p) => p.text ?? "")
          .join("")
          .trim();
      }

      if (!finalText) {
        finalText =
          lastPartialText ||
          "I checked your live data, but could not generate a final summary. Please try asking again.";
      }

      await ctx.runMutation(internal.aiAgent.finalizeAssistantMessage, {
        messageId: assistantMessageId,
        status: "complete",
        content: finalText,
        model,
        toolCalls: toolAudit.length > 0 ? toolAudit : undefined,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gemini AI request failed.";
      await ctx.runMutation(internal.aiAgent.finalizeAssistantMessage, {
        messageId: assistantMessageId,
        status: "error",
        content: `Sorry, I hit an error contacting Gemini: ${msg.slice(0, 240)}`,
        model,
      });
    }
  },
});

// ---- One-Click AI Daily Briefing Action ----

export const generateDailyBriefing = action({
  args: {
    userId: v.string(),
    language: v.optional(v.union(v.literal("en"), v.literal("th"))),
  },
  handler: async (
    ctx,
    { userId, language },
  ): Promise<{ verdict: string; headline: string }> => {
    const { apiKey, model } = getGeminiConfig();
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured in Convex env vars.");
    }

    const snapshot = await ctx.runQuery(internal.aiAgent.getFullAgentContext, {
      userId,
    });
    const lang: "en" | "th" =
      language ??
      (snapshot.profile.preferredLanguage === "th" ? "th" : "en");

    const systemInstruction = [
      buildSystemInstruction(snapshot, undefined, lang),
      "",
      `Generate a concise, personalized Air-Quality & Wearable Daily Briefing strictly as JSON in ${lang === "th" ? "natural Thai (ภาษาไทย)" : "English"}.`,
      'Return ONLY valid JSON with these exact keys: "verdict" ("go" | "caution" | "stay_indoors"), "headline" (max 14 words), "summary" (2 crisp sentences citing real AQI + Garmin/profile metrics), "bestWindow" (short guidance on timing or forecast trend), "maskAdvice" (short specific mask advice), "workoutAdvice" (short specific exercise guidance), "indoorAdvice" (short HEPA/window advice).',
    ].join("\n");

    const res = await callGemini({
      apiKey,
      model,
      systemInstruction,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Create my personalized daily air-quality and recovery briefing now in ${lang === "th" ? "Thai (ภาษาไทย)" : "English"} based on my latest Garmin data and live AQICN reading.`,
            },
          ],
        },
      ],
      useTools: false,
      responseMimeType: "application/json",
    });

    const rawText =
      res.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "{}";

    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      const match = rawText.match(/\{[\s\S]*\}/);
      if (match) {
        parsed = JSON.parse(match[0]) as Record<string, unknown>;
      }
    }

    const rawVerdict = parsed.verdict;
    const verdict: "go" | "caution" | "stay_indoors" =
      rawVerdict === "go" ||
      rawVerdict === "caution" ||
      rawVerdict === "stay_indoors"
        ? rawVerdict
        : snapshot.latestReading &&
            snapshot.latestReading.aqi >
              snapshot.userContext.recommendedAqiAlertThreshold
          ? "stay_indoors"
          : "caution";

    const strOr = (val: unknown, fallback: string) =>
      typeof val === "string" && val.trim().length > 0 ? val.trim() : fallback;

    const headline = strOr(
      parsed.headline,
      verdict === "go"
        ? "Clear to enjoy outdoor activity today"
        : verdict === "caution"
          ? "Moderate haze — pace outdoor sessions wisely"
          : "Protect your airways — shift workouts indoors",
    );

    await ctx.runMutation(internal.aiAgent.saveDailyBriefing, {
      userId,
      verdict,
      headline,
      summary: strOr(
        parsed.summary,
        snapshot.userContext.summaryText,
      ),
      bestWindow: strOr(
        parsed.bestWindow,
        "Check afternoon wind dispersion or lower-AQI early windows.",
      ),
      maskAdvice: strOr(
        parsed.maskAdvice,
        "Carry a well-fitted N95/KF94 mask for outdoor commutes.",
      ),
      workoutAdvice: strOr(
        parsed.workoutAdvice,
        "Match intensity to your Garmin HRV recovery and local PM2.5.",
      ),
      indoorAdvice: strOr(
        parsed.indoorAdvice,
        "Keep windows closed during haze peaks and run HEPA filtration.",
      ),
      language: lang,
      aqiSnapshot: snapshot.latestReading?.aqi,
      stationSnapshot: snapshot.latestReading?.stationName,
      sensitivitySnapshot: snapshot.userContext.cardiopulmonarySensitivity,
      model,
    });

    return { verdict, headline };
  },
});
