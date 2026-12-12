import { lazy, Suspense, useEffect, useState } from "react";
import type { ConvexReactClient } from "convex/react";
import {
  House,
  Map as MapIcon,
  BookOpen,
  Settings as SettingsIcon,
  ChevronDown,
  RefreshCw,
  Type,
  MapPin,
} from "lucide-react";
import { usePrefs } from "./usePrefs";
import { useAir, recommendationLevel } from "./airState";
import { modeLabel, stamp } from "./labels";
import { Mark } from "./Landmarks";
import Team from "./Team";
import Profile from "./Profile";
import Advice from "./Advice";
import Hero, { Nearby } from "./Hero";
import { Basin, Emergency, StationDetails } from "./Details";
import Settings from "./Settings";
import Learn from "./Learn";
import { Devices, FamilyCard, Rewards, type FamilyView } from "./Family";
import { dayICT, earn, type Mission, type Earned } from "./rewards";
import Alerts, { clearFamilyAlerts } from "./alerts/Alerts";
import "./app.css";
const Walk = lazy(() => import("./walk/Walk"));
const Shop = lazy(() => import("./shop/Shop"));

const WalkVR = lazy(() => import("./vr/WalkVR"));
const Doi = lazy(() => import("./doi/Doi"));
const ChiangMap = lazy(() => import("./map/ChiangMap"));
const tabs = [
  ["home", House, "Home", "หน้าหลัก"],
  ["map", MapIcon, "Map (3D)", "แผนที่ 3D"],
  ["learn", BookOpen, "Learn", "เรียนรู้"],
  ["settings", SettingsIcon, "Settings", "ตั้งค่า"],
] as const;
type Tab = (typeof tabs)[number][0];
const active = (): Tab | "team" | "vr" =>
  location.hash === "#vr" || location.hash === "#vr-th"
    ? "vr"
    : location.hash === "#air-map"
      ? "map"
      : location.hash === "#team"
        ? "team"
        : (tabs.find((t) => t[0] === location.hash.slice(1))?.[0] ?? "home");

export default function ChiangMai({
  client,
  garminRequested,
}: {
  client: ConvexReactClient | null;
  garminRequested: boolean;
}) {
  const { prefs, update, status, reset } = usePrefs(client);
  const { thai, large } = prefs;
  const { mode, loading, values, choose, target, now } = useAir();
  const [selected, select] = useState("35t");
  const [section, go] = useState<Tab | "team" | "vr">(active);
  const [airMap, chooseAirMap] = useState(location.hash === "#air-map");
  const [sheet, setSheet] = useState<"station" | "basin" | FamilyView | null>(null);
  const level = recommendationLevel(mode, values, selected, now);
  const [earned, setEarned] = useState<Earned>({ day: dayICT(now), completed: [] });
  const completed = earned.day === dayICT(now) ? earned.completed : [];
  const canWalk = mode === "live" && level !== null && level < 3;
  const grant = (mission: Mission) => setEarned((prev) => earn(prev, mission, Date.now()));
  const clear = () => {
    setEarned({ day: dayICT(now), completed: [] });
    clearFamilyAlerts();
    reset();
  };
  const wide = section === "home" || (section === "map" && airMap);
  const close = () => setSheet(null);
  const openMap = () => {
    window.location.hash = "map";
  };
  const see = (id: string) => {
    select(id);
    setSheet("station");
  };
  useEffect(() => {
    const onHash = () => {
      go(active());
      chooseAirMap(location.hash === "#air-map");
      setSheet(null);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    document.documentElement.lang = thai ? "th" : "en";
  }, [thai]);
  if (section === "vr")
    return (
      <Suspense fallback={<p role="status">Doolae · VR</p>}>
        <WalkVR startThai={thai || location.hash === "#vr-th"} />
      </Suspense>
    );
  if (section === "team")
    return (
      <div className="da-root">
        <Team thai={thai} />
      </div>
    );
  return (
    <div className="da-root" data-large={large}>
      <div className="da-page">
        <header className="da-heading flex items-center justify-between">
          <div className="da-identity">
            <a className="da-logo" href="#home">
              <Mark />
              Doolae<span>ดูแล</span>
            </a>
            <span>{thai ? "ผู้ช่วย AI ดูแลคนที่คุณห่วง" : "An AI assistant for your family"}</span>
          </div>
          <div className="da-display">
            <button
              type="button"
              aria-label={thai ? "ขยายตัวอักษร 119%" : "Large text 119%"}
              aria-pressed={large}
              onClick={() => update({ large: !large })}
            >
              <Type size={21} />
              <b>+</b>
            </button>
            <fieldset aria-label={thai ? "ภาษา" : "Language"}>
              <button type="button" aria-pressed={!thai} onClick={() => update({ thai: false })}>
                EN
              </button>
              <button type="button" aria-pressed={thai} onClick={() => update({ thai: true })}>
                TH
              </button>
            </fieldset>
          </div>
        </header>
        <div className="da-strip">
          <div className="da-location">
            <h1>
              <MapPin size={19} />
              Chiang Mai <span>· เชียงใหม่</span>
            </h1>
            <time dateTime={new Date(now).toISOString()}>{stamp(now, thai)}</time>
          </div>
          {wide && (
            <div className="da-tools">
              <label className={`da-mode ${target}`}>
                <i />
                {modeLabel(target, thai)}
                <ChevronDown size={17} />
                <select
                  aria-label={thai ? "โหมดข้อมูล" : "Data mode"}
                  value={target}
                  onChange={(e) => {
                    const m = e.target.value;
                    if (m === "snapshot" || m === "live" || m === "sim") choose(m);
                  }}
                >
                  <option value="live">{modeLabel("live", thai)}</option>
                  <option value="sim">{modeLabel("sim", thai)} · AQI 134 / PM2.5 50.0</option>
                  <option value="snapshot">{modeLabel("snapshot", thai)}</option>
                </select>
              </label>
              {target === "live" && (
                <button
                  type="button"
                  aria-label={thai ? "ดึงข้อมูลใหม่" : "Refresh readings"}
                  disabled={loading}
                  onClick={() => choose("live")}
                >
                  <RefreshCw size={18} />
                </button>
              )}
            </div>
          )}
        </div>
        {garminRequested && !client && (
          <p className="da-alert">
            {thai ? "ต้องตั้งค่า Convex เพื่อเปิดใช้งาน Garmin" : "Garmin requires a configured Convex backend."}
          </p>
        )}
        {wide && target === "live" && mode === "snapshot" && (
          <p role="status" className="da-alert">
            {loading
              ? thai
                ? "กำลังตรวจข้อมูลสด ขณะนี้แสดงข้อมูลย้อนหลัง"
                : "Checking Air4Thai. Showing the archived snapshot for now."
              : thai
                ? "ดึงข้อมูลสดไม่ได้ ขณะนี้ใช้ข้อมูลย้อนหลัง ระบบจะลองอีกครั้งอัตโนมัติ"
                : "Air4Thai unavailable. Using the archived snapshot and retrying automatically."}
          </p>
        )}
        {wide && mode === "live" && level === null && (
          <p className="da-alert" role="status">
            {thai
              ? "สถานีนี้ไม่มีข้อมูลใหม่ใน 2 ชั่วโมงที่ผ่านมา งดแสดงคำแนะนำ"
              : "This station lacks a valid reading from the last two hours. Advice paused."}
          </p>
        )}
        <main>
          {section === "home" && (
            <div className="da-dashboard">
              <div className="da-column">
                <Hero
                  thai={thai}
                  mode={mode}
                  selected={selected}
                  onSelect={select}
                  onMap={openMap}
                  values={values}
                />
                <FamilyCard
                  thai={thai}
                  mode={mode}
                  level={level}
                  completed={completed}
                  show={setSheet}
                />
                <Nearby thai={thai} select={see} values={values} />
              </div>
              <div className="da-column">
                <Profile prefs={prefs} update={update} />
                <Advice key={selected} prefs={prefs} level={level} sim={mode === "sim"} />
              </div>
            </div>
          )}
          {section === "map" && (
            <div className="da-layers">
              <a href="#map" aria-current={!airMap ? "page" : undefined}>
                {thai ? "ชมเมือง 3D" : "3D landmarks"}
              </a>
              <a href="#vr">{thai ? "เดิน VR" : "VR walk"}</a>
              <a href="#air-map" aria-current={airMap ? "page" : undefined}>
                {thai ? "แผนที่ฝุ่นและ 6 สถานี" : "Air quality · 6 stations"}
              </a>
            </div>
          )}
          {section === "map" && !airMap && (
            <Suspense
              fallback={
                <div role="status" className="da-card">
                  {thai ? "กำลังเปิดดอยสุเทพ…" : "Opening Doi Suthep…"}
                </div>
              }
            >
              <Doi thai={thai} />
            </Suspense>
          )}
          {section === "map" && airMap && (
            <Suspense
              fallback={
                <div role="status" className="da-card">
                  {thai ? "กำลังเปิดแผนที่…" : "Loading terrain…"}
                </div>
              }
            >
              <ChiangMap
                thai={thai}
                large={large}
                values={values}
                mode={mode}
                selected={selected}
                onSelect={select}
                onInfo={() => setSheet("basin")}
                onStation={() => setSheet("station")}
              />
            </Suspense>
          )}
          {section === "learn" && <Learn prefs={prefs} update={update} level={level} />}
          {section === "settings" && (
            <Settings
              prefs={prefs}
              update={update}
              reading={values.get(selected)}
              mode={mode}
              status={status}
              connected={!!client}
              reset={clear}
            />
          )}
        </main>
        <footer className="da-footer">
          <a href="#team">
            <b>Team 8 · HUGCOEUR · ทีมฮักเกอร์</b>
          </a>{" "}
          <span>
            {thai ? "อากาศเดียวกัน ต่างคน ต่างความต้องการ" : "Same Air. Different People. Different Needs."}
          </span>
          <p>
            {thai
              ? "ให้ความรู้เพื่อป้องกันเท่านั้น หากหายใจลำบากรุนแรง โทร 1669"
              : "Preventive education only. For severe breathing difficulty, call 1669."}
          </p>
        </footer>
      </div>
      <div className="da-dock">
        <nav aria-label={thai ? "เมนูหลัก" : "Main navigation"}>
          {tabs.map(([tab, Icon, en, th]) => (
            <a href={`#${tab}`} key={tab} aria-current={tab === section ? "page" : undefined}>
              <Icon size={21} />
              {thai ? th : en}
            </a>
          ))}
        </nav>
        <Emergency thai={thai} />
      </div>
      <Alerts
        thai={thai}
        station={selected}
        mode={mode}
        values={values}
        now={now}
        open={sheet === "alerts"}
        close={close}
      />
      {sheet === "devices" && <Devices thai={thai} connected={!!client} close={close} />}
      {sheet === "rewards" && (
        <Rewards
          thai={thai}
          close={close}
          completed={completed}
          show={setSheet}
          grant={grant}
          canWalk={canWalk}
        />
      )}
      <Suspense
        fallback={
          <div className="da-load" role="status">
            {thai ? "กำลังเปิด…" : "Opening…"}
          </div>
        }
      >
        {sheet === "shop" && <Shop thai={thai} close={close} />}
        {sheet === "walk" && (
          <Walk
            thai={thai}
            large={large}
            level={level}
            sim={mode === "sim"}
            onFinish={(preview) => {
              if (preview || canWalk) grant(preview ? "tour" : "walk");
              setSheet("rewards");
            }}
            close={close}
          />
        )}
      </Suspense>
      {sheet === "station" && (
        <StationDetails
          close={close}
          mode={mode}
          values={values}
          prefs={prefs}
          level={level}
          selected={selected}
        />
      )}
      {sheet === "basin" && <Basin close={close} thai={thai} />}
    </div>
  );
}
