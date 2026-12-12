export function MaskArt() {
  return (
    <svg viewBox="0 0 144 126" className="da-shop-art" aria-hidden="true" fill="none">
      <rect width="144" height="126" rx="22" fill="#ECF7F5" />
      <ellipse cx="75" cy="102" rx="46" ry="6" fill="#CDE5E1" />
      <g strokeLinecap="round" strokeLinejoin="round" transform="rotate(-9 72 63)">
        <path
          d="M35 39C12 18 1 57 26 76L39 85M109 39C134 20 143 57 118 77L105 85"
          stroke="#86BEB9"
          strokeWidth="4"
        />
        <path
          d="M35 39C12 18 1 57 26 76L39 85M109 39C134 20 143 57 118 77L105 85"
          stroke="white"
          strokeWidth="2.3"
        />
        <path
          d="M29 38Q52 34 67 23Q72 19 77 23Q92 34 115 38L114 83Q91 99 72 101Q52 99 30 83Z"
          fill="#FDFEFE"
          stroke="#7FADA9"
          strokeWidth="1.5"
        />
        <path d="M72 28Q90 40 110 42V79Q92 93 72 96Z" fill="#D9F0ED" />
        <path d="M34 43Q52 40 72 28L71 96Q48 92 34 79Z" fill="#E8F7F6" />
        <path
          d="M72 29V95M34 43Q51 42 71 28Q89 40 110 43M34 80Q55 93 72 96Q92 93 110 80"
          stroke="#90C3BD"
          strokeWidth="1.8"
          strokeDasharray="2 3"
        />
        <path d="M48 35L70 26Q72 25 75 26L96 35" stroke="#62A39E" strokeWidth="3" />
        <path d="M44 67Q59 75 67 75M79 75Q93 72 102 67" stroke="#BBDCD9" strokeWidth="2" />
        <path
          d="M90 61L84 55Q82 51 86 50Q88 49 90 52Q94 47 97 52Q99 55 90 61Z"
          stroke="#2C9288"
          strokeWidth="1.8"
        />
      </g>
    </svg>
  );
}

const pleats = Array.from({ length: 12 }, (_, i) => 26 + 5 * i);

export function FilterArt() {
  return (
    <svg viewBox="0 0 144 126" className="da-shop-art" aria-hidden="true" fill="none">
      <rect width="144" height="126" rx="22" fill="#EEF4FB" />
      <ellipse cx="76" cy="106" rx="47" ry="6" fill="#D4E1EF" />
      <g strokeLinejoin="round">
        <path d="M31 24L96 14L112 24L46 35Z" fill="#728BA5" />
        <path d="M31 24L46 34L46 110L31 98Z" fill="#496581" />
        <path d="M46 34L112 24V100L46 110Z" fill="#304960" />
        <path d="M51 39L107 30V95L51 104Z" fill="#FAFDFE" />
        <g transform="matrix(1 -.155 0 1 27 18)">
          {pleats.map((x) => (
            <path key={x} d={`M${x} 25v64l2.5 -2V25Z`} fill="#C4D8E6" />
          ))}
        </g>
        <path d="M50 39L107 30V95L50 104Z" stroke="#88A2B9" strokeWidth="2" />
        <path d="M52 59L106 51M52 81L106 73" stroke="#ACC6D8" strokeWidth="2.2" />
        <path d="M70 34L86 31V39L70 42Z" fill="#1C9B93" />
        <path d="M36 35V90" stroke="#7292AF" strokeWidth="2" strokeLinecap="round" />
      </g>
    </svg>
  );
}
