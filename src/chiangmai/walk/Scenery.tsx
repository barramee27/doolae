import { Reservoir } from "../Landmarks";

function Shore() {
  return (
    <>
      <path d="M0 380Q65 346 155 346L240 356L324 390H0Z" fill="#52956e" />
      <path d="M0 348L183 348L226 359L310 390H0Z" fill="#bd8452" />
      <path d="M0 354H199M0 364H234M0 376H266" stroke="#f8ce92" strokeWidth={3} />
      <path d="M61 351V282H75V351M174 352V303H185V352" fill="#915d35" />
      <path d="M67 292Q118 330 179 315" fill="none" stroke="#ffdfae" strokeWidth="5" />
      <ellipse cx="277" cy="338" rx="28" ry="2.5" fill="#f2ffef" />
      <ellipse cx="282" cy="347" rx="18" ry="2" fill="#f2ffef" />
      <path
        d="M264 333Q251 323 254 312Q258 309 267 322L287 320Q292 316 288 309Q281 294 299 294Q310 295 305 302Q301 305 300 311Q306 334 286 334Z"
        fill="#fffefe"
      />
      <path d="M260 320Q288 314 289 329Q268 332 260 320Z" fill="#c5e4e4" />
      <path d="M305 298L319 302L305 303Z" fill="#dc7e29" />
      <circle cx="300" cy="299" r="1.7" fill="#123c4a" />
    </>
  );
}

function Canopy() {
  return (
    <>
      <path d="M0 390V327Q67 314 198 343T580 363V390" fill="#94be72" />
      <path
        d="M65 353Q129 282 96 168L55 117L66 108L106 148L96 46L124 34L130 163L188 72L203 77L142 185Q123 282 174 352Z"
        fill="#5b4f42"
      />
      <path
        d="M80 344Q118 309 112 207M136 338Q111 264 124 186"
        fill="none"
        stroke="#8b7454"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M0 112V0H307Q330 67 268 62Q272 101 210 99Q201 140 142 117Q114 158 78 143Q12 164 0 112Z"
        fill="#177362"
      />
      <path
        d="M0 72V0H285Q307 22 277 37Q231 38 231 66Q216 93 188 69Q152 119 118 96Q83 112 69 84Q14 106 0 72Z"
        fill="#36986f"
      />
      <path d="M0 30V0H236Q234 39 165 34Q165 63 135 56Q112 90 64 53Q32 69 0 30Z" fill="#76bb77" />
      <path d="M0 361Q114 335 266 361T580 363V390H0Z" fill="#f2ce98" />
      <path d="M177 351Q263 338 358 361Q207 366 177 351Z" fill="#816742" opacity=".28" />
      <path d="M209 353V295M307 354V295M196 353V329M295 354V329" stroke="#204e50" strokeWidth="6" />
      <path d="M192 292H322V303H192ZM192 306H322V316H192ZM193 322H323L312 333H181Z" fill="#b36435" />
      <path d="M181 333H312L323 322H193Z" fill="#dd9459" />
      <path
        d="M388 373l15-7m-56 19l16-8M97 376l19-6M372 344l20-2"
        stroke="#fff6ce"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </>
  );
}

function Hills() {
  return (
    <>
      <path d="M0 358Q71 323 219 366T580 315V390H0Z" fill="#448b61" />
      <path d="M0 357Q112 339 247 369T580 341V390H0Z" fill="#236458" />
      <path d="M0 373Q130 350 265 385L330 390H0Z" fill="#bfdb7e" />
      {[85, 120, 146, 180, 208, 234, 285, 396, 441, 489, 520, 552].map((x, i) => (
        <g
          key={x}
          transform={`translate(${x} ${344 + Math.sin(i * 0.54) * 24}) rotate(${i % 2 ? 15 : -12}) scale(${i % 3 === 0 ? 1.3 : 0.83})`}
        >
          <path
            d="M0 40V-5M0 30Q-17 33-19 14Q0 15 0 30M0 24Q1 7 18 6Q15 23 0 24"
            stroke="#367950"
            fill="#82c969"
            strokeWidth={2}
          />
          <path d="M0 6Q-18 3-10-6Q-5-16 0-6Q6-18 11-6Q19 5 0 6Z" fill={i % 2 ? "#ffd071" : "#fc9c86"} />
          <circle r="4" fill="#ffec86" />
        </g>
      ))}
    </>
  );
}

export function Scenery({ stage, level }: { stage: number; level: number }) {
  return (
    <div aria-hidden="true" className="dw-land" data-stage={stage}>
      <Reservoir level={level} />
      <svg
        className="dw-art"
        aria-hidden="true"
        viewBox="0 0 580 390"
        preserveAspectRatio="xMidYMax slice"
      >
        {stage === 0 ? <Shore /> : stage === 1 ? <Canopy /> : <Hills />}
      </svg>
    </div>
  );
}
