// Only fixed vocabulary and bounded distances may cross from a private conversation
// to a cloud prompt. Removing emails with a regex alone would leave names in free text.
const topics: Array<[RegExp, string]> = [
  [/เปรียบเทียบ|เทียบ|compare/i, "compare"],
  [/ค้นหา|หา.*สถานี|search|nearby|find/i, "search stations"],
  [/พยากรณ์|forecast|tomorrow|พรุ่งนี้/i, "forecast"],
  [/เวลา|ช่วงไหน|เช้า|เย็น|time|timing|when|hour/i, "best time"],
  [/วันนี้|ตอนนี้|now|today|current/i, "today"],
  [/อากาศ|ฝุ่น|air|aqi|pm\s*2[.]?5|pollution|haze/i, "air quality and PM2.5"],
  [/กรุงเทพ|bangkok/i, "Bangkok"],
  [/เชียงใหม่|chiang.?mai/i, "Chiang Mai"],
  [/เชียงราย|chiang.?rai/i, "Chiang Rai"],
  [/ลำพูน|lamphun/i, "Lamphun"],
  [/เชียงดาว|chiang.?dao/i, "Chiang Dao"],
  [/แม่ริม|mae.?rim/i, "Mae Rim"],
  [/สุเทพ|suthep/i, "Suthep"],
  [/นิมมาน|nimman/i, "Nimman"],
  [/หางดง|hang.?dong/i, "Hang Dong"],
  [/แม่แจ่ม|mae.?chaem/i, "Mae Chaem"],
  [/ลำปาง|lampang/i, "Lampang"],
  [/ภูเก็ต|phuket/i, "Phuket"],
  [/ขอนแก่น|khon.?kaen/i, "Khon Kaen"],
  [/วิ่ง|\brun(?:ner|ning)?\b/i, "running"],
  [/จักรยาน|cyclist|cycling|bike/i, "cycling"],
  [/เดินทาง|commut|travel/i, "commute"],
  [/ออกกำลัง|exercise|workout|training/i, "exercise"],
  [/กลางแจ้ง|outdoor/i, "outdoors"],
  [/ในบ้าน|ในอาคาร|indoor/i, "indoors"],
  [/พักผ่อน|ฟื้นตัว|garmin|recovery|body battery/i, "Garmin recovery"],
  [/การนอน|นอนหลับ|sleep/i, "sleep"],
  [/ชีพจร|hrv|heart rate|rhr/i, "resting heart rate and HRV"],
  [/ออกซิเจน|spo2|oxygen/i, "SpO2"],
  [/เครื่องฟอก|purifier|hepa/i, "HEPA purifier"],
  [/หน้ากาก|mask/i, "mask"],
  [/n95/i, "N95"],
  [/kf94/i, "KF94"],
  [/อาการ|symptom/i, "symptoms"],
  [/คอแห้ง|dry throat/i, "dry throat"],
  [/ปวดหัว|ปวดศีรษะ|headache/i, "headache"],
  [/ไอ|cough/i, "cough"],
  [/แสบตา|eye irritation/i, "eye irritation"],
  [/เหนื่อยล้า|fatigue/i, "fatigue"],
  [/หายใจลำบาก|หายใจไม่ออก|shortness of breath|breathless|chest pain/i, "urgent breathing symptoms"],
  [/เล็กน้อย|mild/i, "mild"],
  [/รุนแรง|severe/i, "severe"],
  [/ปานกลาง|moderate/i, "moderate"],
  [
    /โรคประจำตัว|หอบหืด|pregnan|asthma|condition|copd|allerg/i,
    "health factors (confirm changes in Health)",
  ],
  [/ไม่ต้อง|อย่า(?!ง)|ไม่ใช่|\b(?:not|no|never|don.t)\b/i, "negated request, do not write"],
];
export function coachTopics(raw: string) {
  const clean = raw.normalize("NFKC").replace(/\S+@\S+|https?:\/\/\S+/gi, " ");
  const tags = topics.filter(([pattern]) => pattern.test(clean)).map(([, tag]) => tag);
  const km = clean.match(/(?:^|[^\d.])([1-9]\d?)\s*(?:km\b|กม)/i);
  if (km) tags.push(`distance ${Number(km[1])} km`);
  if (!tags.some((t) => t.includes("negated"))) {
    if (/บันทึกอาการ|\blog\b/i.test(clean)) tags.push("log symptom check-in");
    if (/อัปเดต|บันทึกโปรไฟล์|\b(?:save|update|set)\b/i.test(clean))
      tags.push("update activity or equipment preferences");
  }
  return tags.join(", ") || "air quality guidance";
}
const factors = new Set([
  "asthma",
  "allergic_rhinitis",
  "sensitive_lungs",
  "copd",
  "cardiovascular",
  "pregnancy",
  "sinusitis",
  "migraine",
]);
const symptoms = new Set([
  "feeling_great",
  "dry_throat",
  "cough",
  "eye_irritation",
  "headache",
  "shortness_of_breath",
  "fatigue",
]);
export function safeFactors(values: string[]) {
  return values.filter((v) => factors.has(v));
}
export function safeSymptoms(values: string[]) {
  return values.filter((v) => symptoms.has(v));
}
