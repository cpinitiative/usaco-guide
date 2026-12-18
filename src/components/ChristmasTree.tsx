import classNames from 'classnames';

type Point = [number, number];

function pointOnQuad(p0: Point, p1: Point, p2: Point, t: number): Point {
  const u = 1 - t;
  return [
    u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
    u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
  ];
}

function quadPath(p0: Point, p1: Point, p2: Point): string {
  return `M${p0[0]} ${p0[1]}Q${p1[0]} ${p1[1]} ${p2[0]} ${p2[1]}`;
}

interface LightSpec {
  cx: number;
  cy: number;
  r: number;
  color: string;
  delay: string;
  duration: string;
}

const COLORS = [
  '#ef4444', // red
  '#facc15', // gold
  '#38bdf8', // sky blue
  '#f472b6', // pink
  '#34d399', // emerald
  '#fef08a', // warm white
];

// Draped string light segments connecting left -> center -> right trees
const STRING_SEGMENTS: Array<{
  p0: Point;
  p1: Point;
  p2: Point;
  ts: number[];
}> = [
  // Upper garland draped from left tree across to center tree
  {
    p0: [16, 18.5],
    p1: [30, 22.8],
    p2: [44, 13.5],
    ts: [0, 0.22, 0.48, 0.74, 1],
  },
  // Upper garland draped from center tree across to right tree
  {
    p0: [44, 13.5],
    p1: [58, 22],
    p2: [72, 16.5],
    ts: [0.26, 0.52, 0.78, 1],
  },
  // Lower garland draped from left tree across gap to center tree
  {
    p0: [7.5, 29.5],
    p1: [20, 33.2],
    p2: [33, 26.8],
    ts: [0.12, 0.38, 0.64, 0.9],
  },
  // Lower garland across the center tree
  {
    p0: [33, 26.8],
    p1: [44, 30.8],
    p2: [55, 26.8],
    ts: [0.25, 0.5, 0.75],
  },
  // Lower garland draped from center tree across gap to right tree
  {
    p0: [55, 26.8],
    p1: [68, 33.2],
    p2: [80.5, 29.2],
    ts: [0.1, 0.36, 0.62, 0.88],
  },
  // Small top drape on the center tree
  {
    p0: [36.5, 19.5],
    p1: [44, 22.4],
    p2: [51.5, 19.5],
    ts: [0.2, 0.5, 0.8],
  },
];

const GARLAND_LIGHTS: LightSpec[] = STRING_SEGMENTS.flatMap((seg, segIdx) =>
  seg.ts.map((t, idx) => {
    const [cx, cy] = pointOnQuad(seg.p0, seg.p1, seg.p2, t);
    const colorIdx = (segIdx * 3 + idx) % COLORS.length;
    return {
      cx,
      cy,
      r: 1.15,
      color: COLORS[colorIdx],
      delay: `${(((segIdx * 2 + idx) * 0.27) % 1.8).toFixed(2)}s`,
      duration: `${(1.35 + ((segIdx + idx) % 4) * 0.18).toFixed(2)}s`,
    };
  })
);

// Extra accent bulbs on the trees themselves
const TREE_ACCENT_LIGHTS: LightSpec[] = [
  // Left tree
  {
    cx: 13.8,
    cy: 23.6,
    r: 1.0,
    color: '#facc15',
    delay: '0.2s',
    duration: '1.6s',
  },
  {
    cx: 18.8,
    cy: 24.4,
    r: 1.0,
    color: '#ef4444',
    delay: '0.9s',
    duration: '1.5s',
  },
  {
    cx: 11.5,
    cy: 32.2,
    r: 1.05,
    color: '#38bdf8',
    delay: '1.2s',
    duration: '1.8s',
  },
  {
    cx: 20.5,
    cy: 32.5,
    r: 1.05,
    color: '#f472b6',
    delay: '0.5s',
    duration: '1.7s',
  },
  // Center tree
  {
    cx: 41.2,
    cy: 10.6,
    r: 1.0,
    color: '#ef4444',
    delay: '0.4s',
    duration: '1.5s',
  },
  {
    cx: 47.0,
    cy: 11.4,
    r: 1.0,
    color: '#38bdf8',
    delay: '1.1s',
    duration: '1.7s',
  },
  {
    cx: 36.2,
    cy: 32.2,
    r: 1.1,
    color: '#fef08a',
    delay: '0.1s',
    duration: '1.6s',
  },
  {
    cx: 44.0,
    cy: 33.1,
    r: 1.1,
    color: '#ef4444',
    delay: '0.7s',
    duration: '1.5s',
  },
  {
    cx: 51.6,
    cy: 32.2,
    r: 1.1,
    color: '#34d399',
    delay: '1.4s',
    duration: '1.8s',
  },
  // Right tree
  {
    cx: 69.2,
    cy: 21.8,
    r: 1.0,
    color: '#f472b6',
    delay: '0.6s',
    duration: '1.6s',
  },
  {
    cx: 74.8,
    cy: 22.6,
    r: 1.0,
    color: '#facc15',
    delay: '1.3s',
    duration: '1.5s',
  },
  {
    cx: 67.0,
    cy: 32.2,
    r: 1.05,
    color: '#34d399',
    delay: '0.3s',
    duration: '1.7s',
  },
  {
    cx: 77.2,
    cy: 32.5,
    r: 1.05,
    color: '#38bdf8',
    delay: '1.0s',
    duration: '1.8s',
  },
];

const ALL_LIGHTS = [...GARLAND_LIGHTS, ...TREE_ACCENT_LIGHTS];

function starPath(cx: number, cy: number, outerR: number, innerR: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push(
      `${i === 0 ? 'M' : 'L'}${(cx + Math.cos(angle) * r).toFixed(2)} ${(
        cy +
        Math.sin(angle) * r
      ).toFixed(2)}`
    );
  }
  return `${pts.join(' ')} Z`;
}

export default function ChristmasTree({
  className,
}: {
  className?: string;
}): JSX.Element {
  return (
    <svg
      className={classNames('inline-block overflow-visible', className)}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 88 40"
      aria-hidden="true"
    >
      {/* Subtle snowy ground under the grove */}
      <ellipse
        cx="44"
        cy="37.4"
        rx="40"
        ry="2.2"
        className="fill-blue-100/90 dark:fill-slate-200/20"
      />

      {/* Left tree (small) */}
      <g>
        <rect
          x="13.8"
          y="33.2"
          width="4.4"
          height="4.4"
          rx="0.8"
          className="fill-[#7c4a1d] dark:fill-[#9a5d26]"
        />
        <path
          d="M16 20.5L5.8 33.8C5.4 34.3 5.8 35 6.4 35H25.6C26.2 35 26.6 34.3 26.2 33.8L16 20.5Z"
          className="fill-[#14532d] dark:fill-[#15803d]"
        />
        <path
          d="M16 15.8L8.2 27.6C7.8 28.2 8.2 28.9 8.9 28.9H23.1C23.8 28.9 24.2 28.2 23.8 27.6L16 15.8Z"
          className="fill-[#166534] dark:fill-[#16a34a]"
        />
        <path
          d="M16 11.2L10.8 21.4C10.5 22 10.9 22.7 11.6 22.7H20.4C21.1 22.7 21.5 22 21.2 21.4L16 11.2Z"
          className="fill-[#15803d] dark:fill-[#22c55e]"
        />
      </g>

      {/* Right tree (medium) */}
      <g>
        <rect
          x="69.6"
          y="33"
          width="4.8"
          height="4.8"
          rx="0.8"
          className="fill-[#7c4a1d] dark:fill-[#9a5d26]"
        />
        <path
          d="M72 19L60.8 33.8C60.4 34.4 60.8 35.1 61.5 35.1H82.5C83.2 35.1 83.6 34.4 83.2 33.8L72 19Z"
          className="fill-[#14532d] dark:fill-[#15803d]"
        />
        <path
          d="M72 14L63.5 26.8C63.1 27.4 63.5 28.1 64.2 28.1H79.8C80.5 28.1 80.9 27.4 80.5 26.8L72 14Z"
          className="fill-[#166534] dark:fill-[#16a34a]"
        />
        <path
          d="M72 9.2L66.3 20.2C66 20.8 66.4 21.5 67.1 21.5H76.9C77.6 21.5 78 20.8 77.7 20.2L72 9.2Z"
          className="fill-[#15803d] dark:fill-[#22c55e]"
        />
      </g>

      {/* Center tree (tall hero) */}
      <g>
        <rect
          x="41.2"
          y="33.4"
          width="5.6"
          height="5.2"
          rx="0.9"
          className="fill-[#7c4a1d] dark:fill-[#9a5d26]"
        />
        <path
          d="M44 16L30.2 34.2C29.8 34.8 30.2 35.6 30.9 35.6H57.1C57.8 35.6 58.2 34.8 57.8 34.2L44 16Z"
          className="fill-[#14532d] dark:fill-[#15803d]"
        />
        <path
          d="M44 10.2L33.4 26.2C33 26.8 33.4 27.6 34.2 27.6H53.8C54.6 27.6 55 26.8 54.6 26.2L44 10.2Z"
          className="fill-[#166534] dark:fill-[#16a34a]"
        />
        <path
          d="M44 5.2L36.8 18.8C36.4 19.5 36.9 20.3 37.7 20.3H50.3C51.1 20.3 51.6 19.5 51.2 18.8L44 5.2Z"
          className="fill-[#15803d] dark:fill-[#22c55e]"
        />
      </g>

      {/* Draped string light wires across all three trees */}
      <g fill="none" strokeWidth="0.65" strokeLinecap="round">
        {STRING_SEGMENTS.map((seg, i) => (
          <path
            key={i}
            d={quadPath(seg.p0, seg.p1, seg.p2)}
            className="stroke-gray-600/45 dark:stroke-white/40"
          />
        ))}
      </g>

      {/* Twinkling fairy lights across wires and trees */}
      {ALL_LIGHTS.map((light, i) => (
        <g
          key={i}
          className="christmas-light"
          style={{
            animationDelay: light.delay,
            animationDuration: light.duration,
          }}
        >
          <circle
            cx={light.cx}
            cy={light.cy}
            r={light.r * 1.95}
            fill={light.color}
            opacity={0.34}
          />
          <circle cx={light.cx} cy={light.cy} r={light.r} fill={light.color} />
          <circle
            cx={light.cx - light.r * 0.3}
            cy={light.cy - light.r * 0.3}
            r={light.r * 0.34}
            fill="#ffffff"
            opacity={0.78}
          />
        </g>
      ))}

      {/* Glowing stars atop all three trees */}
      <path
        className="christmas-star"
        style={{ animationDelay: '0.6s' }}
        d={starPath(16, 10.6, 2.8, 1.25)}
        fill="#facc15"
        stroke="#fef08a"
        strokeWidth="0.35"
        strokeLinejoin="round"
      />
      <path
        className="christmas-star"
        style={{ animationDelay: '0s' }}
        d={starPath(44, 4.4, 3.6, 1.6)}
        fill="#facc15"
        stroke="#fef08a"
        strokeWidth="0.4"
        strokeLinejoin="round"
      />
      <path
        className="christmas-star"
        style={{ animationDelay: '1.1s' }}
        d={starPath(72, 8.6, 3.1, 1.38)}
        fill="#facc15"
        stroke="#fef08a"
        strokeWidth="0.35"
        strokeLinejoin="round"
      />
    </svg>
  );
}