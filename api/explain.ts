import { activities, bands, plan, type Activity, type Condition } from "../src/chiangmai/rules.ts";
import { thaiPlan } from "../src/chiangmai/plan-th.ts";
import { cachedProvider, isObject, privateHeaders, providerJson, readAdvice } from "./_lib/sponsor.ts";

type Localized = readonly [en: string, th: string];

interface Source {
  url: string;
  title: Localized;
}

// The client receives only reviewed URLs and titles. No search output goes to Grok.
// Exa ranks the pages. Provider titles, snippets, redirects and URL parameters are discarded.
const sources: Source[] = [
  {
    title: ["WHO · Who is more sensitive to air pollution?", "WHO · ใครบ้างที่ไวต่อมลพิษทางอากาศ"],
    url: "https://www.who.int/news-room/questions-and-answers/item/air-pollution-personal-interventions-and-risk-communication",
  },
  {
    title: ["Thai Department of Health · Exercise and PM2.5", "กรมอนามัย · การออกกำลังกายเมื่อฝุ่นสูง"],
    url: "https://multimedia.anamai.moph.go.th/news/news210166/",
  },
  {
    title: ["Thai Department of Health · Reducing dust exposure", "กรมอนามัย · วิธีลดการสัมผัสฝุ่น"],
    url: "https://multimedia.anamai.moph.go.th/news/1112691/",
  },
  {
    title: ["Pollution Control Department · AQI and PM2.5", "กรมควบคุมมลพิษ · ดัชนีคุณภาพอากาศและ PM2.5"],
    url: "https://www.pcd.go.th/pcd_news/34396/",
  },
  {
    title: ["Thai Department of Health · Clean indoor air", "กรมอนามัย · ห้องปลอดฝุ่น"],
    url: "https://www.anamai.moph.go.th/th/news-anamai/44896",
  },
  {
    title: ["WHO · Health effects of outdoor air pollution", "WHO · ผลของมลพิษทางอากาศต่อสุขภาพ"],
    url: "https://www.who.int/news-room/fact-sheets/detail/ambient-(outdoor)-air-quality-and-health",
  },
];

function matchedPage(raw: string) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.port || url.username || url.password) return undefined;
    const path = url.origin + url.pathname.replace(/\/$/, "");
    return sources.find((source) => source.url.replace(/\/$/, "") === path);
  } catch {
    return undefined;
  }
}

const search = cachedProvider<Source[]>(60 * 60_000, 4);

async function findPages(key: string) {
  const result = await providerJson(
    "https://api.exa.ai/search",
    { "x-api-key": key },
    {
      query:
        "PM2.5 air pollution guidance, sensitive groups, exercise and reducing exposure ฝุ่น กรมอนามัย",
      includeDomains: sources.map(({ url }) => url.slice("https://".length).replace(/\/$/, "")),
      numResults: sources.length,
      type: "auto",
    },
  );
  if (!isObject(result) || !Array.isArray(result.results)) throw new Error("Invalid search result");
  const found = new Set<Source>();
  for (const hit of result.results) {
    if (!isObject(hit) || typeof hit.url !== "string") continue;
    const approved = matchedPage(hit.url);
    if (approved) found.add(approved);
  }
  if (!found.size) throw new Error("No vetted source matched");
  return [...found];
}

const reasons: Record<Activity, Localized> = {
  run: [
    "You breathe more deeply when you run, so you can inhale more fine particles.",
    "ขณะวิ่งคุณหายใจลึกขึ้น จึงอาจสูดฝุ่นละอองขนาดเล็กเข้าไปมากขึ้น",
  ],
  work: [
    "Heavy outdoor work increases how much air and dust you breathe in.",
    "การทำงานหนักกลางแจ้งทำให้คุณสูดอากาศและฝุ่นเข้าไปมากขึ้น",
  ],
  trip: [
    "Traffic and the time you spend outside both affect how much pollution you breathe in.",
    "ปริมาณรถและเวลาที่อยู่นอกอาคารมีผลต่อปริมาณมลพิษที่คุณสูดเข้าไป",
  ],
};
const duration: Localized = [
  "At the same pollution level, spending less time in polluted air reduces your exposure.",
  "เมื่อระดับมลพิษเท่ากัน การอยู่ในบริเวณนั้นให้สั้นลงช่วยลดการสัมผัสมลพิษ",
];
const risk: Record<Condition, Localized> = {
  asthma: [
    "People with asthma can be more sensitive to air pollution.",
    "ผู้ที่เป็นหอบหืดอาจไวต่อมลพิษทางอากาศมากขึ้น",
  ],
  lung: [
    "People with COPD can be more sensitive to air pollution.",
    "ผู้ที่มีโรคปอดอุดกั้นเรื้อรังอาจไวต่อมลพิษทางอากาศมากขึ้น",
  ],
  heart: [
    "Air pollution can pose greater risks for people with cardiovascular disease.",
    "มลพิษทางอากาศอาจส่งผลต่อผู้ที่มีโรคหัวใจและหลอดเลือดมากขึ้น",
  ],
  older: ["Older adults can be more sensitive to air pollution.", "ผู้สูงอายุอาจไวต่อมลพิษทางอากาศมากขึ้น"],
  pregnant: [
    "Reducing exposure to pollution is especially important during pregnancy.",
    "การลดการสัมผัสมลพิษสำคัญเป็นพิเศษในช่วงตั้งครรภ์",
  ],
};

interface Choice {
  reason: "activity" | "duration";
  adjustment: "headline" | "step";
}

const select = cachedProvider<Choice>(30 * 60_000, 16);

async function grokChoice(key: string, level: number, activity: Activity): Promise<Choice> {
  // Every request describes both cohorts, independent of the actual profile.
  const alternatives = [plan(level, activity, []), plan(level, activity, ["older"])].map(
    ({ headline, step }) => ({ headline, step }),
  );
  const response = await providerJson(
    "https://api.x.ai/v1/responses",
    { Authorization: `Bearer ${key}` },
    {
      model: process.env.XAI_MODEL?.trim() || "grok-4.7",
      store: false,
      max_output_tokens: 512,
      instructions:
        "Compose a preventive education card from the supplied approved phrases. Choose the most relevant reason and the clearest daily adjustment applicable to both example groups. Prefer concrete activity changes to symptom reminders. Select labels only, never diagnose or prescribe.",
      input: JSON.stringify({
        activity: activities[activity],
        thaiAqiBand: bands[level].name,
        reasons: { activity: reasons[activity][0], duration: duration[0] },
        adjustments: alternatives,
      }),
      text: {
        format: {
          type: "json_schema",
          name: "air_advice",
          strict: true,
          schema: {
            type: "object",
            properties: {
              reason: { type: "string", enum: ["activity", "duration"] },
              adjustment: { type: "string", enum: ["headline", "step"] },
            },
            additionalProperties: false,
            required: ["reason", "adjustment"],
          },
        },
      },
    },
  );
  if (!isObject(response) || response.status !== "completed" || !Array.isArray(response.output)) {
    throw new Error("Generation incomplete");
  }
  for (const item of response.output) {
    if (!isObject(item) || item.type !== "message" || !Array.isArray(item.content)) continue;
    for (const part of item.content) {
      if (!isObject(part) || part.type !== "output_text" || typeof part.text !== "string") continue;
      const value: unknown = JSON.parse(part.text);
      if (!isObject(value) || Object.keys(value).length !== 2) continue;
      const { reason, adjustment } = value;
      if (
        (reason === "activity" || reason === "duration") &&
        (adjustment === "headline" || adjustment === "step")
      )
        return { reason, adjustment };
    }
  }
  throw new Error("Unexpected selection");
}

export async function POST(request: Request): Promise<Response> {
  const input = await readAdvice(request);
  if (input instanceof Response) return input;
  const { level, activity, profile, thai } = input;
  const exaKey = process.env.EXA_API_KEY?.trim();
  const grokKey = process.env.XAI_API_KEY?.trim();
  const [results, choice] = await Promise.all([
    exaKey ? search("guidelines", () => findPages(exaKey)).catch(() => null) : null,
    grokKey
      ? select(`${level}:${activity}`, () => grokChoice(grokKey, level, activity)).catch(() => null)
      : null,
  ]);
  const lang = thai ? 1 : 0;
  const reason = choice?.reason === "duration" ? duration : reasons[activity];
  const intro =
    profile.length > 1
      ? thai
        ? "ปัจจัยสุขภาพหลายอย่างที่เลือกอาจทำให้คุณไวต่อมลพิษมากขึ้น"
        : "Several factors in your profile can increase sensitivity to pollution."
      : profile.length
        ? risk[profile[0]][lang]
        : "";
  const adjustment = plan(level, activity, profile)[choice?.adjustment ?? "headline"];
  const references = new Set([
    ...(results ?? []).slice(0, 2),
    sources[0],
    sources[activity === "run" ? 1 : 2],
  ]);
  return Response.json(
    {
      explanation: [intro, reason[lang]].filter(Boolean).join(" "),
      adjustment: thai ? thaiPlan(adjustment) : adjustment,
      sources: [...references].map(({ title, url }) => ({ title: title[lang], url })),
      grok: Boolean(choice),
      exa: Boolean(results),
    },
    { headers: privateHeaders },
  );
}
