export const conditions = {
  asthma: "Asthma",
  lung: "COPD",
  heart: "Cardiovascular disease",
  older: "Older adult",
  pregnant: "Pregnancy",
};
export type Condition = keyof typeof conditions;
export const activities = {
  run: "Running",
  trip: "Travel",
  work: "Outdoor work",
};
export type Activity = keyof typeof activities;
export const bands = [
  {
    max: 25,
    name: "Very good",
    range: "0–25",
    ink: "#155b80",
    hue: "#58b0d5",
    color: "Blue",
  },
  {
    max: 50,
    name: "Good",
    range: "26–50",
    ink: "#13664d",
    hue: "#39a775",
    color: "Green",
  },
  {
    max: 100,
    name: "Moderate",
    range: "51–100",
    ink: "#725309",
    hue: "#dfb027",
    color: "Yellow",
  },
  {
    max: 200,
    name: "Health effects possible",
    range: "101–200",
    ink: "#994109",
    hue: "#e9893e",
    color: "Orange",
  },
  {
    max: Infinity,
    name: "Unhealthy",
    range: "201+",
    ink: "#a52d31",
    hue: "#d55d5f",
    color: "Red",
  },
];
export function band(aqi: number | null): number {
  if (aqi === null || !Number.isInteger(aqi) || aqi < 0) return -1;
  return bands.findIndex((row) => aqi <= row.max);
}
export function isOutdated(date: string, time: string, now = Date.now()): boolean {
  const elapsed = now - Date.parse(`${date}T${time}:00+07:00`);
  return !Number.isFinite(elapsed) || elapsed > 2 * 60 * 60 * 1000 || elapsed < 0;
}
export function plan(level: number, activity: Activity, profile: Condition[]) {
  const sensitive = profile.length > 0;
  const run = activity === "run";
  const work = activity === "work";
  const care = profile.some((p) => p === "asthma" || p === "lung" || p === "heart");
  let headline: string;
  let step: string;
  if (level < 0 || level > 4)
    return {
      headline: "Reading unavailable",
      step: "Check Air4Thai for the latest reading before heading out.",
      note: "Seek medical advice if you notice unusual symptoms.",
    };
  if (level === 4) {
    headline = "Avoid outdoor activities";
    step =
      "Stay indoors where the air is clean. If you must go out, wear a well-fitting mask that filters PM2.5.";
  } else if (level === 3) {
    headline = sensitive
      ? run
        ? "Move your run indoors"
        : work
          ? "Avoid heavy work outdoors"
          : "Postpone nonessential trips"
      : run
        ? "Shorten your outdoor run"
        : work
          ? "Limit heavy work outdoors"
          : "Spend less time outdoors";
    step = run
      ? sensitive
        ? "Exercise where the indoor air is clean. If you need to go out, wear a well-fitting PM2.5 mask."
        : "Avoid hard runs outdoors. If possible, choose a place with clean indoor air."
      : "If you need to go out, wear a well-fitting mask that filters PM2.5. Take breaks where the air is clean.";
  } else if (level === 2) {
    headline = run
      ? "Keep hard outdoor runs short"
      : work
        ? "Limit heavy work outdoors"
        : "Take it easy on the way";
    step = sensitive
      ? "Wear a mask that filters PM2.5 when you go outside. Avoid strenuous activity."
      : "Stay away from heavy traffic and take breaks where the air is clean.";
  } else {
    headline =
      level === 1 && sensitive
        ? run
          ? "Run indoors if dust affects you"
          : work
            ? "Watch for symptoms at work"
            : "Watch for symptoms as you travel"
        : run
          ? "Run as usual if you feel well"
          : work
            ? "Work outdoors as usual"
            : "Travel as usual";
    step = sensitive
      ? "If you start wheezing or coughing often, stop and seek medical care right away."
      : "Avoid busy roads and check the air again before leaving.";
  }
  const note = profile.includes("asthma")
    ? "Keep your prescribed inhaler nearby and follow your asthma action plan. Seek help for unusual symptoms."
    : care
      ? "Carry prescribed medication and follow your care plan. Seek medical help for unusual symptoms."
      : sensitive
        ? "Limit dust exposure and watch for symptoms. Seek medical care promptly if you feel unwell."
        : level >= 2
          ? "If you start coughing or your eyes sting, take a break where the air is clean."
          : "Set a health profile to see tips for your situation.";
  return { headline, step, note };
}
export interface Lesson {
  title: string;
  intro: string;
  question: string;
  answers: [string, string];
  correct: number;
  why: string;
  tip: string;
}
export function lessonFor(profile: Condition[], level: number, activity: Activity): Lesson {
  const asthma = profile.includes("asthma");
  if (asthma || profile.includes("lung"))
    return {
      title: asthma ? "Asthma on hazy days" : "Protect your lungs on hazy days",
      intro:
        "When the Thai AQI is orange, people with lung conditions should avoid strenuous outdoor activity and follow their care plan.",
      question: "The Thai AQI is orange. What should you do about your run?",
      answers: ["Run faster outside to finish sooner", "Exercise indoors where the air is clean"],
      correct: 1,
      why: "You breathe harder when you run. Moving to cleaner air or postponing your run can reduce your exposure to pollution.",
      tip: "Running faster makes you breathe harder. Which location has cleaner air?",
    };
  if (profile.includes("heart"))
    return {
      title: "Air pollution and your heart",
      intro:
        "If you have heart disease, limit dust exposure and follow your care plan. Seek medical care promptly if you feel unwell.",
      question: "The Thai AQI is orange. What should you do about heavy lifting outdoors?",
      answers: [
        "Postpone the work or move it to a place with clean air",
        "Keep lifting without a break",
      ],
      correct: 0,
      why: "Avoiding heavy work outdoors reduces the amount of pollution you breathe in.",
      tip: "Which option reduces both physical strain and time in polluted air?",
    };
  if (profile.length > 0 || level >= 3 || activity === "work")
    return {
      title: "Keep dust out of your home",
      intro:
        "When outdoor pollution is high, close gaps where dust enters. Avoid stirring up dust indoors. Use an air purifier if you have one.",
      question: "How can you keep indoor air cleaner on a hazy day?",
      answers: [
        "Open all the windows and sweep the floor",
        "Seal gaps and wipe the floor with a damp cloth",
      ],
      correct: 1,
      why: "Sealing gaps helps keep dust out. A damp cloth picks up dust without stirring it into the air.",
      tip: "Think about where dust gets in and what stirs it up.",
    };
  return {
    title: "Read the air quality report",
    intro:
      "The Thai AQI shows overall air quality. PM2.5 measures the concentration of fine particles in micrograms per cubic meter (µg/m³).",
    question: "What does a Thai AQI of 49 mean?",
    answers: ["Air quality is good", "PM2.5 is 49 µg/m³"],
    correct: 0,
    why: "A Thai AQI of 26–50 means good air quality. Look for the separate PM2.5 reading to see the particle concentration.",
    tip: "Check the label and units. The AQI is a number without units.",
  };
}
