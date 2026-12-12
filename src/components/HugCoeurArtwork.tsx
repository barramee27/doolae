import { useId } from "react";
import { THAI_AQI_BANDS } from "../lib/chiangMaiData";

/**
 * Heart-and-hands Doolae brand emblem matching the HugCoeur Chiang Mai design.
 */
export function DoolaeLogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M7 24C-3 11 10 1 20 10L23 13C33 1 47 13 36 26L22 39 12 30" />
      <path d="M3 18H19C26 18 23 26 17 26H8M27 26C34 26 35 18 31 17" />
    </svg>
  );
}

/**
 * Illustrated Ang Kaew Reservoir & Wat Phra That Doi Suthep hero backdrop.
 * Dynamically shifts its sky warmth according to the current AQI band (0..4).
 */
export function AngKaewDoiSuthepScene({ level }: { level: number }) {
  const uid = useId().replace(/:/g, "");
  const ref = (name: string) => `#${uid}${name}`;
  const url = (name: string) => `url(${ref(name)})`;
  const skyTint =
    ["#b1e2f8", "#b4ede4", "#f2dd94", "#f5b57b", "#eda39c"][level] ?? "#d4dfeb";

  return (
    <svg
      className="da-lake"
      preserveAspectRatio="xMaxYMax slice"
      viewBox="0 0 800 400"
      role="img"
      aria-label="Ang Kaew Reservoir and Wat Phra That Doi Suthep · อ่างแก้ว มช. และดอยสุเทพ"
    >
      <defs>
        <linearGradient id={`${uid}bg`} x1="0" y1=".2" x2=".94" y2=".59">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor={skyTint} stopOpacity=".83" />
        </linearGradient>
        <linearGradient id={`${uid}water`} x1=".3" y1="0" x2=".34" y2="1">
          <stop stopColor="#aaebe0" />
          <stop offset="1" stopColor="#56b5bb" />
        </linearGradient>
        <linearGradient id={`${uid}gold`}>
          <stop stopColor="#ffcd47" />
          <stop offset=".5" stopColor="#ffeda0" />
          <stop offset=".54" stopColor="#efaa29" />
          <stop offset="1" stopColor="#c57a0d" />
        </linearGradient>
        <g id={`${uid}temple`}>
          <path
            d="M0-111 2-89 4-86 3-83 5-80 4-77 7-73 6-71 8-68 7-66 9-61 7-59 10-57 9-53 12-49Q11-35 24-31L23-27H-23L-24-31Q-11-35-12-49L-9-53-10-57-7-59-9-61-7-66-8-68-6-71-7-73-4-77-5-80-3-83-4-86-2-89Z M-22-25H22V-21L26-18H-26L-22-21ZM-24-16H24V-13L31-9H-31L-24-13ZM-29-7H29L34 0H-34Z"
            fill={url("gold")}
          />
          <path
            d="M-11-49H11M-15-38H15M-21-29H21"
            stroke="#d99523"
            strokeWidth="2"
          />
        </g>
        <g id={`${uid}tree`}>
          <path
            fill="currentColor"
            d="M-3 0V-19Q-24-14-16-34Q-24-46-10-48Q-4-71 7-53Q20-54 15-40Q30-25 3-20V0Z"
          />
        </g>
        <g id={`${uid}grove`}>
          <use href={ref("tree")} />
          <use href={ref("tree")} transform="translate(19 -3) scale(.7)" />
          <use href={ref("tree")} transform="translate(38 4) scale(1.05)" />
          <use href={ref("tree")} transform="translate(60 6) scale(.82)" />
          <use href={ref("tree")} transform="translate(79 -4) scale(1.4)" />
        </g>
        <g id={`${uid}hall`}>
          <path d="M-20 0V-21H20V0" fill="#fff1ca" />
          <path
            d="M-31-27Q-10-29 0-50Q10-29 31-27L22-21H-22Z"
            fill="#ae5536"
            stroke="#e7a23a"
            strokeWidth="3"
          />
          <path
            d="M0-54V-44M-30-30V-38M30-30V-38M-14 0V-18M14 0V-18"
            stroke="#e1a645"
            strokeWidth="3"
          />
        </g>
      </defs>

      <rect width="800" height="400" fill={url("bg")} />
      <circle cx="636" cy="142" r="69" fill="#fff5ce" opacity=".86" />
      <g fill="#fff" opacity=".75">
        <path d="M362 154q7-13 24-11q13-26 43-8q19-4 27 11q28-2 30 8Z M680 62q4-9 16-6q13-17 28-5q23-6 35 11ZM480 97q4-8 17-6q18-26 40-6q11-3 21 12Z" />
      </g>
      <path
        d="M464 57q11-3 17 6q4-10 14-10m35 11q5-3 11 3q4-6 10-6m-109 9q4 0 8 4q3-6 10-6"
        fill="none"
        stroke="#598982"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M0 308L113 290L196 270L296 247L381 210Q412 203 435 209Q482 212 510 188L559 162L688 194L739 158L800 121V370H0Z"
        fill="#a1d5ca"
      />
      <path
        d="M98 314L219 296L303 263L360 255L445 218L494 218L563 189L639 176L694 207L800 169V364H98Z"
        fill="#75bdb0"
      />
      <use href={ref("temple")} transform="translate(623 197) scale(1.13)" />
      <use href={ref("temple")} transform="translate(560 208) scale(.52)" />
      <use href={ref("temple")} transform="translate(699 210) scale(.55)" />
      <use href={ref("hall")} transform="translate(663 201) scale(.87)" />
      <use href={ref("hall")} transform="translate(591 204) scale(.63)" />
      <path
        fill="#3e9880"
        d="M189 320L357 283L466 262L509 232L561 205L610 188L649 196L701 207L800 178V348H150Z"
      />
      <g color="#3e9880">
        <use
          href={ref("grove")}
          transform="translate(523 239) scale(.54) rotate(-13)"
        />
        <use
          href={ref("grove")}
          transform="translate(706 233) scale(.5) rotate(-10)"
        />
      </g>
      <path
        d="M0 281Q97 261 173 278T335 302Q465 282 568 252T800 212V354H0Z"
        fill="#258371"
      />
      <path
        fill="#186859"
        d="M0 310Q124 302 225 305L328 319L503 295L630 300Q738 267 800 267V356H0Z"
      />
      <g color="#186859">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
          <use
            key={i}
            href={ref("grove")}
            transform={`translate(${i * 88} ${i < 6 ? 323 - i * 1.8 : 345 - i * 5}) scale(${i % 3 === 0 ? 0.54 : 0.38})`}
          />
        ))}
      </g>
      <path
        fill={url("water")}
        d="M0 310L147 309L221 323L363 319L523 309L800 305V400H0Z"
      />
      <path
        d="M74 339H284M349 348H427M470 330H578M421 377H539M288 368H361M567 322H668M583 329H645M593 335H636M579 342H652M608 350H634M129 387H307M195 359H262M639 368H706M278 396H513"
        stroke="#daf7de"
        strokeWidth="3.5"
        strokeLinecap="round"
        opacity=".82"
      />
      <g color="#125e54">
        <use href={ref("grove")} transform="translate(7 347) scale(1.08)" />
        <use href={ref("grove")} transform="translate(703 342) scale(1.6)" />
      </g>
      <path
        d="M0 325L94 329L150 351L268 360L121 366L0 399ZM800 301Q739 331 691 335L738 343L654 375L800 382Z"
        fill="#205f4f"
      />
      <g color="#144d44">
        <use href={ref("grove")} transform="translate(-22 406) scale(1.84)" />
        <use href={ref("grove")} transform="translate(715 438) scale(2.32)" />
      </g>
      <path
        d="M0 363L63 366L175 390L305 400H0ZM800 341L748 365L607 400H800Z"
        fill="#144d44"
      />
    </svg>
  );
}

/**
 * Tha Phae Gate illustration used inside the HugCoeur advice / AI briefing card header.
 */
export function ThaPhaeGateArt() {
  return (
    <svg aria-hidden="true" className="da-gate" viewBox="0 0 240 96">
      <path
        d="M0 96V75L20 67L40 75L84 44L106 59L149 30L201 74L240 55V96"
        fill="#a4dcd1"
      />
      <g fill="#5ba896">
        <path d="M12 96V55L4 54Q15 50 23 34Q29 50 41 54L33 55V96ZM187 96V46L180 45Q192 35 197 18Q205 38 214 45L208 46V96Z" />
      </g>
      <g fill="#ca7352">
        <path d="M28 96V61H79V33H134V96H117V59H97V96Z M151 96V33H178V61H231V96Z" />
      </g>
      <path
        stroke="#9f553a"
        strokeWidth="5"
        d="M27 63H78M79 33H134M152 33H178M178 63H231"
      />
      <path
        stroke="#efa17a"
        strokeWidth="2.6"
        d="M87 44H105M157 52H173M52 71H68M182 83H199M33 82H52M85 76H94M117 50H130M202 71H219"
      />
      <path
        stroke="#127264"
        strokeWidth="2"
        d="M141 0V43M165 9V31M92 12V31"
      />
      <path fill="#f3b458" d="M141 0l24 6-24 6ZM92 12l18 5-18 5Z" />
    </svg>
  );
}

/**
 * 5-segment rounded-cap AQI semicircle arc gauge matching the HugCoeur hero card.
 */
export function AqiArcGauge({
  aqi,
  scaleLabel,
  statusLabel,
  hue,
  ink,
}: {
  aqi: number | null;
  scaleLabel: string;
  statusLabel: string;
  hue: string;
  ink: string;
}) {
  // Normalized 0..1 progress along the 5-band arc (0 -> 250+ AQI)
  const ratio =
    aqi === null
      ? 0
      : aqi <= 25
        ? (aqi / 25) * 0.2
        : aqi <= 50
          ? 0.2 + ((aqi - 25) / 25) * 0.2
          : aqi <= 100
            ? 0.4 + ((aqi - 50) / 50) * 0.2
            : aqi <= 150
              ? 0.6 + ((aqi - 100) / 50) * 0.2
              : Math.min(1, 0.8 + ((aqi - 150) / 100) * 0.2);

  // Arc center (110, 110), radius 92, angle from PI (left) to 0 (right)
  const cx = 110;
  const cy = 108;
  const r = 92;
  const startAngle = Math.PI * 1.06;
  const endAngle = -Math.PI * 0.06;
  const markerAngle = startAngle + (endAngle - startAngle) * ratio;
  const mx = cx + r * Math.cos(markerAngle);
  const my = cy - r * Math.sin(markerAngle);

  const arcPath = `M ${cx + r * Math.cos(startAngle)} ${cy - r * Math.sin(startAngle)} A ${r} ${r} 0 0 1 ${cx + r * Math.cos(endAngle)} ${cy - r * Math.sin(endAngle)}`;

  return (
    <div className="da-gauge">
      <svg viewBox="0 0 220 120" aria-hidden="true">
        {THAI_AQI_BANDS.map((band, idx) => (
          <path
            key={band.level}
            d={arcPath}
            fill="none"
            stroke={band.hue}
            strokeWidth="10"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="16 100"
            strokeDashoffset={-(idx * 20 + 2)}
          />
        ))}
        {aqi !== null && (
          <circle
            cx={mx}
            cy={my}
            r="8"
            fill={ink}
            stroke="#ffffff"
            strokeWidth="3"
          />
        )}
      </svg>
      <span>{scaleLabel}</span>
      <strong>{aqi !== null ? aqi : "—"}</strong>
      <b style={{ color: ink }}>
        <i style={{ background: hue }} />
        {statusLabel}
      </b>
    </div>
  );
}
