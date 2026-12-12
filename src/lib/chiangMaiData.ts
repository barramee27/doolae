export interface ChiangMaiStation {
  id: string;
  aqicnSlug: string;
  lat: number;
  lng: number;
  stationType: "GROUND" | "MOBILE";
  nameEn: string;
  nameTh: string;
  areaEn: string;
  areaTh: string;
  districtCode: string;
  noteEn?: string;
  noteTh?: string;
  fallbackPm25: number;
  fallbackAqi: number;
}

export interface ChiangMaiDistrict {
  code: string;
  nameEn: string;
  nameTh: string;
  centroidLat: number;
  centroidLng: number;
  stationIds: string[];
  hotspots2024: number;
}

export interface AqiBand {
  level: 0 | 1 | 2 | 3 | 4;
  maxAqi: number | null;
  range: string;
  hue: string;
  ink: string;
  labelEn: string;
  labelTh: string;
}

/**
 * Thai AQI 5-tier scale used across the HugCoeur Chiang Mai dust map and gauge.
 */
export const THAI_AQI_BANDS: readonly AqiBand[] = [
  {
    level: 0,
    maxAqi: 25,
    range: "0–25",
    hue: "#58b0d5",
    ink: "#155b80",
    labelEn: "Very good",
    labelTh: "ดีมาก",
  },
  {
    level: 1,
    maxAqi: 50,
    range: "26–50",
    hue: "#39a775",
    ink: "#13664d",
    labelEn: "Good",
    labelTh: "ดี",
  },
  {
    level: 2,
    maxAqi: 100,
    range: "51–100",
    hue: "#dfb027",
    ink: "#725309",
    labelEn: "Moderate",
    labelTh: "ปานกลาง",
  },
  {
    level: 3,
    maxAqi: 200,
    range: "101–200",
    hue: "#e9893e",
    ink: "#994109",
    labelEn: "Health effects possible",
    labelTh: "เริ่มมีผลกระทบ",
  },
  {
    level: 4,
    maxAqi: null,
    range: "201+",
    hue: "#d55d5f",
    ink: "#a52d31",
    labelEn: "Unhealthy",
    labelTh: "มีผลกระทบต่อสุขภาพ",
  },
];

export const NO_DATA_HUE = "#cbd5e1";

export function getThaiAqiBand(
  aqi: number | null | undefined,
  isThai: boolean,
): { level: number; hue: string; ink: string; label: string } {
  if (aqi === null || aqi === undefined || !Number.isFinite(aqi)) {
    return {
      level: -1,
      hue: NO_DATA_HUE,
      ink: "#526680",
      label: isThai ? "ไม่มีข้อมูล" : "No data",
    };
  }
  const found =
    THAI_AQI_BANDS.find((b) => b.maxAqi === null || aqi <= b.maxAqi) ??
    THAI_AQI_BANDS[THAI_AQI_BANDS.length - 1];
  return {
    level: found.level,
    hue: found.hue,
    ink: found.ink,
    label: isThai ? found.labelTh : found.labelEn,
  };
}

/**
 * Maps a US AQI reading (from AQICN) into the 0..4 visual band index used by
 * the HugCoeur hero sky illustration and 5-segment gauge.
 */
export function getUsAqiVisualBand(
  aqi: number | null | undefined,
  isThai: boolean,
): { level: number; hue: string; ink: string; label: string } {
  if (aqi === null || aqi === undefined || !Number.isFinite(aqi)) {
    return {
      level: -1,
      hue: NO_DATA_HUE,
      ink: "#526680",
      label: isThai ? "กำลังโหลด" : "Loading",
    };
  }
  if (aqi <= 25) {
    return {
      level: 0,
      hue: "#58b0d5",
      ink: "#155b80",
      label: isThai ? "ดีมาก" : "Very good",
    };
  }
  if (aqi <= 50) {
    return {
      level: 1,
      hue: "#39a775",
      ink: "#13664d",
      label: isThai ? "ดี" : "Good",
    };
  }
  if (aqi <= 100) {
    return {
      level: 2,
      hue: "#dfb027",
      ink: "#725309",
      label: isThai ? "ปานกลาง" : "Moderate",
    };
  }
  if (aqi <= 150) {
    return {
      level: 3,
      hue: "#e9893e",
      ink: "#994109",
      label: isThai ? "เริ่มมีผลต่อกลุ่มเสี่ยง" : "Sensitive groups",
    };
  }
  return {
    level: 4,
    hue: "#d55d5f",
    ink: "#a52d31",
    label: isThai ? "มีผลกระทบต่อสุขภาพ" : "Unhealthy",
  };
}

/**
 * Converts US PM2.5 AQI (or raw PM2.5 µg/m³) into approximate 24h PM2.5 µg/m³
 * for column height scaling on the 3D Chiang Mai dust map.
 */
export function estimatePm25FromUsAqi(aqi: number): number {
  if (aqi <= 50) return Number(((aqi / 50) * 12).toFixed(1));
  if (aqi <= 100) return Number((12.1 + ((aqi - 51) / 49) * 23.3).toFixed(1));
  if (aqi <= 150) return Number((35.5 + ((aqi - 101) / 49) * 19.9).toFixed(1));
  if (aqi <= 200) return Number((55.5 + ((aqi - 151) / 49) * 94.9).toFixed(1));
  return Number((150.5 + ((aqi - 201) / 99) * 100).toFixed(1));
}

export const CHIANG_MAI_STATIONS: readonly ChiangMaiStation[] = [
  {
    id: "35t",
    aqicnSlug: "@6817",
    lat: 18.840732,
    lng: 98.96978,
    stationType: "GROUND",
    nameEn: "Chiang Mai City Hall",
    nameTh: "ศูนย์ราชการจังหวัดเชียงใหม่",
    areaEn: "Chang Phueak · Mueang",
    areaTh: "ช้างเผือก · เมืองเชียงใหม่",
    districtCode: "5001",
    fallbackPm25: 25.2,
    fallbackAqi: 54,
  },
  {
    id: "36t",
    aqicnSlug: "@1822",
    lat: 18.7909333,
    lng: 98.99,
    stationType: "GROUND",
    nameEn: "Yupparaj Wittayalai School",
    nameTh: "โรงเรียนยุพราชวิทยาลัย",
    areaEn: "Si Phum · Old City",
    areaTh: "ศรีภูมิ · เมืองเชียงใหม่",
    districtCode: "5001",
    fallbackPm25: 23.1,
    fallbackAqi: 45,
  },
  {
    id: "o24",
    aqicnSlug: "chiang-mai",
    lat: 18.804928,
    lng: 98.900677,
    stationType: "MOBILE",
    nameEn: "Phuping Palace (Doi Suthep)",
    nameTh: "พระตำหนักภูพิงคราชนิเวศน์",
    areaEn: "Suthep · Mountain slope",
    areaTh: "สุเทพ · ดอยสุเทพ",
    districtCode: "5001",
    noteEn: "On Doi Suthep above the valley floor — typically cleanest of the six.",
    noteTh: "อยู่บนดอยสุเทพเหนือพื้นแอ่งเมือง มักมีค่าฝุ่นต่ำที่สุดใน 6 สถานี",
    fallbackPm25: 11.2,
    fallbackAqi: 19,
  },
  {
    id: "o31",
    aqicnSlug: "chiang-mai",
    lat: 19.593889,
    lng: 98.961667,
    stationType: "MOBILE",
    nameEn: "Mueang Na Municipality Office",
    nameTh: "สำนักงานเทศบาลตำบลเมืองนะ",
    areaEn: "Mueang Na · Chiang Dao",
    areaTh: "เมืองนะ · เชียงดาว",
    districtCode: "5004",
    fallbackPm25: 21.3,
    fallbackAqi: 41,
  },
  {
    id: "o59",
    aqicnSlug: "chiang-mai",
    lat: 18.172495,
    lng: 98.61069,
    stationType: "MOBILE",
    nameEn: "PEA Hot District Branch",
    nameTh: "การไฟฟ้าส่วนภูมิภาค สาขา อำเภอฮอด",
    areaEn: "Hang Dong · Hot",
    areaTh: "หางดง · ฮอด",
    districtCode: "5016",
    fallbackPm25: 26.0,
    fallbackAqi: 54,
  },
  {
    id: "o75",
    aqicnSlug: "chiang-mai",
    lat: 18.498031,
    lng: 98.379939,
    stationType: "MOBILE",
    nameEn: "Thepparat Wetchanukul Hospital",
    nameTh: "โรงพยาบาลเทพรัตนเวชชานุกูล (แม่แจ่ม)",
    areaEn: "Chang Khoeng · Mae Chaem",
    areaTh: "ช่างเคิ่ง · แม่แจ่ม",
    districtCode: "5003",
    fallbackPm25: 16.3,
    fallbackAqi: 28,
  },
];

export const CHIANG_MAI_DISTRICTS: readonly ChiangMaiDistrict[] = [
  { code: "5001", nameEn: "Mueang Chiang Mai", nameTh: "เมืองเชียงใหม่", centroidLat: 18.79, centroidLng: 98.98, stationIds: ["35t", "36t"], hotspots2024: 0 },
  { code: "5002", nameEn: "Chom Thong", nameTh: "จอมทอง", centroidLat: 18.3715, centroidLng: 98.6037, stationIds: [], hotspots2024: 1 },
  { code: "5003", nameEn: "Mae Chaem", nameTh: "แม่แจ่ม", centroidLat: 18.6082, centroidLng: 98.3062, stationIds: ["o75"], hotspots2024: 10 },
  { code: "5004", nameEn: "Chiang Dao", nameTh: "เชียงดาว", centroidLat: 19.505, centroidLng: 98.9097, stationIds: ["o31"], hotspots2024: 16 },
  { code: "5005", nameEn: "Doi Saket", nameTh: "ดอยสะเก็ด", centroidLat: 18.9393, centroidLng: 99.2165, stationIds: [], hotspots2024: 0 },
  { code: "5006", nameEn: "Mae Taeng", nameTh: "แม่แตง", centroidLat: 19.1804, centroidLng: 98.851, stationIds: [], hotspots2024: 8 },
  { code: "5007", nameEn: "Mae Rim", nameTh: "แม่ริม", centroidLat: 18.9412, centroidLng: 98.8785, stationIds: [], hotspots2024: 2 },
  { code: "5008", nameEn: "Samoeng", nameTh: "สะเมิง", centroidLat: 18.9094, centroidLng: 98.6361, stationIds: [], hotspots2024: 5 },
  { code: "5009", nameEn: "Fang", nameTh: "ฝาง", centroidLat: 19.91, centroidLng: 99.21, stationIds: [], hotspots2024: 4 },
  { code: "5010", nameEn: "Mae Ai", nameTh: "แม่อาย", centroidLat: 20.03, centroidLng: 99.31, stationIds: [], hotspots2024: 2 },
  { code: "5011", nameEn: "Phrao", nameTh: "พร้าว", centroidLat: 19.37, centroidLng: 99.2, stationIds: [], hotspots2024: 6 },
  { code: "5012", nameEn: "San Pa Tong", nameTh: "สันป่าตอง", centroidLat: 18.63, centroidLng: 98.89, stationIds: [], hotspots2024: 0 },
  { code: "5013", nameEn: "San Kamphaeng", nameTh: "สันกำแพง", centroidLat: 18.75, centroidLng: 99.13, stationIds: [], hotspots2024: 0 },
  { code: "5014", nameEn: "San Sai", nameTh: "สันทราย", centroidLat: 18.92, centroidLng: 99.04, stationIds: [], hotspots2024: 0 },
  { code: "5015", nameEn: "Hang Dong", nameTh: "หางดง", centroidLat: 18.69, centroidLng: 98.89, stationIds: [], hotspots2024: 0 },
  { code: "5016", nameEn: "Hot", nameTh: "ฮอด", centroidLat: 18.14, centroidLng: 98.5, stationIds: ["o59"], hotspots2024: 11 },
  { code: "5017", nameEn: "Doi Tao", nameTh: "ดอยเต่า", centroidLat: 17.92, centroidLng: 98.69, stationIds: [], hotspots2024: 3 },
  { code: "5018", nameEn: "Omkoi", nameTh: "อมก๋อย", centroidLat: 17.65, centroidLng: 98.35, stationIds: [], hotspots2024: 10 },
  { code: "5019", nameEn: "Saraphi", nameTh: "สารภี", centroidLat: 18.71, centroidLng: 99.03, stationIds: [], hotspots2024: 0 },
  { code: "5020", nameEn: "Wiang Haeng", nameTh: "เวียงแหง", centroidLat: 19.5888, centroidLng: 98.6627, stationIds: [], hotspots2024: 7 },
  { code: "5021", nameEn: "Chai Prakan", nameTh: "ไชยปราการ", centroidLat: 19.72, centroidLng: 99.14, stationIds: [], hotspots2024: 3 },
  { code: "5022", nameEn: "Mae Wang", nameTh: "แม่วาง", centroidLat: 18.6659, centroidLng: 98.6548, stationIds: [], hotspots2024: 2 },
  { code: "5023", nameEn: "Mae On", nameTh: "แม่ออน", centroidLat: 18.7439, centroidLng: 99.2984, stationIds: [], hotspots2024: 1 },
  { code: "5024", nameEn: "Doi Lo", nameTh: "ดอยหล่อ", centroidLat: 18.5325, centroidLng: 98.7537, stationIds: [], hotspots2024: 0 },
  { code: "5025", nameEn: "Galyani Vadhana", nameTh: "กัลยาณิวัฒนา", centroidLat: 19.0118, centroidLng: 98.3183, stationIds: [], hotspots2024: 4 },
];

export const HISTORICAL_HOTSPOT_DISTRICTS = CHIANG_MAI_DISTRICTS.filter(
  (d) => d.hotspots2024 >= 10,
);

export interface StationReadingValue {
  aqi: number | null;
  pm25: number | null;
  source: "live" | "baseline";
}

export function getDistrictAqi(
  districtCode: string,
  values: Map<string, StationReadingValue>,
): number | null {
  const district = CHIANG_MAI_DISTRICTS.find((d) => d.code === districtCode);
  if (!district || district.stationIds.length === 0) return null;
  const nums = district.stationIds
    .map((id) => values.get(id)?.aqi)
    .filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  if (nums.length === 0) return null;
  return Math.round(nums.reduce((sum, n) => sum + n, 0) / nums.length);
}
