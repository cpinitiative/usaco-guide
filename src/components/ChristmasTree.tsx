import classNames from 'classnames';
import { useEffect, useState } from 'react';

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

// Cozy warm fairy-light palette with subtle classic vintage accents
const BULB_PALETTE = [
  '#fef3c7', // warm white
  '#fcd34d', // soft gold
  '#e11d48', // cranberry red
  '#fef3c7', // warm white
  '#fbbf24', // amber
  '#93c5fd', // soft ice blue
];

// Slightly irregular, natural-hanging string light segments across the three trees
const STRING_SEGMENTS: Array<{
  p0: Point;
  p1: Point;
  p2: Point;
  ts: number[];
}> = [
  // Left spruce across to center fir
  {
    p0: [12.8, 19.6],
    p1: [25.2, 23.8],
    p2: [36.8, 14.6],
    ts: [0.06, 0.28, 0.52, 0.76, 0.96],
  },
  // Center fir across to right pine
  {
    p0: [36.8, 14.6],
    p1: [49.4, 22.6],
    p2: [61.6, 17.8],
    ts: [0.22, 0.48, 0.74, 0.96],
  },
  // Lower swoop: left spruce -> center fir
  {
    p0: [6.4, 29.8],
    p1: [16.8, 33.4],
    p2: [27.2, 27.6],
    ts: [0.14, 0.42, 0.7],
  },
  // Lower drape across front of center fir
  {
    p0: [27.2, 27.6],
    p1: [37.4, 31.4],
    p2: [47.4, 27.2],
    ts: [0.2, 0.48, 0.76],
  },
  // Lower swoop: center fir -> right pine
  {
    p0: [47.4, 27.2],
    p1: [58.6, 32.8],
    p2: [69.2, 29.4],
    ts: [0.14, 0.44, 0.74],
  },
];

const GARLAND_LIGHTS: LightSpec[] = STRING_SEGMENTS.flatMap((seg, segIdx) =>
  seg.ts.map((t, idx) => {
    const [cx, cy] = pointOnQuad(seg.p0, seg.p1, seg.p2, t);
    return {
      cx,
      cy,
      r: 0.94,
      color: BULB_PALETTE[(segIdx * 2 + idx) % BULB_PALETTE.length],
      delay: `${(((segIdx * 3 + idx) * 0.27) % 1.6).toFixed(2)}s`,
      duration: `${(1.25 + ((segIdx + idx) % 4) * 0.22).toFixed(2)}s`,
    };
  })
);

// Hand-placed warm tiny bulbs tucked into the boughs
const TREE_LIGHTS: LightSpec[] = [
  // Left spruce
  {
    cx: 11.6,
    cy: 24.4,
    r: 0.72,
    color: '#fcd34d',
    delay: '0.3s',
    duration: '2.4s',
  },
  {
    cx: 16.4,
    cy: 26.0,
    r: 0.7,
    color: '#e11d48',
    delay: '1.4s',
    duration: '2.8s',
  },
  {
    cx: 9.8,
    cy: 31.8,
    r: 0.72,
    color: '#fef3c7',
    delay: '0.9s',
    duration: '2.2s',
  },
  // Center fir
  {
    cx: 35.4,
    cy: 11.2,
    r: 0.7,
    color: '#fef3c7',
    delay: '0.6s',
    duration: '2.3s',
  },
  {
    cx: 39.8,
    cy: 12.6,
    r: 0.72,
    color: '#e11d48',
    delay: '1.7s',
    duration: '2.7s',
  },
  {
    cx: 33.4,
    cy: 21.0,
    r: 0.72,
    color: '#fbbf24',
    delay: '0.2s',
    duration: '2.5s',
  },
  {
    cx: 41.8,
    cy: 21.8,
    r: 0.7,
    color: '#93c5fd',
    delay: '1.1s',
    duration: '2.9s',
  },
  {
    cx: 31.6,
    cy: 32.2,
    r: 0.75,
    color: '#fef3c7',
    delay: '0.5s',
    duration: '2.6s',
  },
  {
    cx: 38.4,
    cy: 33.2,
    r: 0.72,
    color: '#e11d48',
    delay: '1.9s',
    duration: '2.4s',
  },
  {
    cx: 44.2,
    cy: 31.6,
    r: 0.72,
    color: '#fcd34d',
    delay: '0.8s',
    duration: '2.2s',
  },
  // Right pine
  {
    cx: 59.8,
    cy: 22.8,
    r: 0.72,
    color: '#fef3c7',
    delay: '0.4s',
    duration: '2.5s',
  },
  {
    cx: 64.2,
    cy: 24.4,
    r: 0.7,
    color: '#fbbf24',
    delay: '1.5s',
    duration: '2.3s',
  },
  {
    cx: 57.4,
    cy: 32.0,
    r: 0.72,
    color: '#e11d48',
    delay: '1.0s',
    duration: '2.7s',
  },
];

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

export function isChristmasSeason(date: Date = new Date()): boolean {
  const month = date.getMonth(); // 0-indexed: 11 is December
  const day = date.getDate();
  return month === 11 && day >= 18 && day <= 31;
}

export default function ChristmasTree({
  className,
}: {
  className?: string;
}): JSX.Element | null {
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(isChristmasSeason());
  }, []);

  if (!show) {
    return null;
  }

  return (
    <svg
      className={classNames('inline-block overflow-visible', className)}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 116 40"
      aria-hidden="true"
    >
      {/* Uneven, hand-drawn snowy bank grounding the scene */}
      <path
        d="M3 37.2Q16 35.1 32 36.4Q48 35.2 66 36.5Q83 35.4 98 36.6Q108 35.8 114 37.4Q104 39.1 84 38.7Q60 39.5 34 38.8Q14 39.3 3 37.2Z"
        className="fill-slate-200/80 dark:fill-slate-300/20"
      />
      {/* Subtle contact shadows under trees, gifts, and reindeer */}
      <ellipse
        cx="13.5"
        cy="36.8"
        rx="7.5"
        ry="1.0"
        className="fill-slate-400/25 dark:fill-black/35"
      />
      <ellipse
        cx="37.4"
        cy="37.1"
        rx="11"
        ry="1.1"
        className="fill-slate-400/25 dark:fill-black/35"
      />
      <ellipse
        cx="61.8"
        cy="36.9"
        rx="8.2"
        ry="1.0"
        className="fill-slate-400/25 dark:fill-black/35"
      />
      <ellipse
        cx="80.2"
        cy="37.1"
        rx="7.4"
        ry="1.0"
        className="fill-slate-400/25 dark:fill-black/35"
      />
      <ellipse
        cx="103.8"
        cy="37.2"
        rx="8.2"
        ry="1.0"
        className="fill-slate-400/25 dark:fill-black/35"
      />

      {/* Left tree: slender, slightly irregular spruce */}
      <g>
        <path
          d="M12.2 32.8L12.0 36.6Q13.5 37.1 15.1 36.6L14.7 32.8Z"
          className="fill-[#5c3a21] dark:fill-[#6f4729]"
        />
        {/* Shaded back boughs */}
        <path
          d="M13.5 11.4C11.9 14.8 10.6 17.6 9.3 20.1C10.5 20.8 11.0 20.2 11.8 20.4C10.1 23.0 8.5 25.0 7.0 27.1C8.3 27.8 9.0 27.2 9.8 27.4C7.9 30.0 6.2 32.1 4.6 33.8C6.6 34.9 8.6 34.3 10.8 34.9C12.8 35.4 15.2 34.8 17.4 35.1C19.6 35.4 21.4 34.8 22.8 33.6C21.1 31.6 19.6 29.8 17.8 27.3C18.6 27.1 19.5 27.4 20.3 26.7C18.6 24.4 17.2 22.6 15.5 20.2C16.3 20.0 17.2 20.2 17.9 19.6C16.3 16.9 15.0 14.4 13.5 11.4Z"
          className="fill-[#254434] dark:fill-[#22543d]"
        />
        {/* Sunlit right-side foliage depth */}
        <path
          d="M13.5 11.4C14.7 14.4 15.9 17.0 17.9 19.6C17.2 20.2 16.3 20.0 15.5 20.2C17.2 22.6 18.6 24.4 20.3 26.7C19.5 27.4 18.6 27.1 17.8 27.3C19.6 29.8 21.1 31.6 22.8 33.6C21.4 34.8 19.6 35.4 17.4 35.1C15.8 34.9 14.6 35.0 13.6 34.9Z"
          className="fill-[#2f5a44] dark:fill-[#2f7250]"
        />
        {/* Subtle snow tufts on branch tips */}
        <path
          d="M9.6 20.0Q10.8 19.2 12.0 20.1M7.4 27.0Q8.6 26.1 9.8 27.1M5.5 33.5Q7.1 32.6 8.8 33.6M16.2 19.9Q17.1 19.2 17.8 19.6M18.3 26.9Q19.3 26.1 20.1 26.7"
          fill="none"
          strokeWidth="0.95"
          strokeLinecap="round"
          className="stroke-white/85 dark:stroke-slate-100/70"
        />
      </g>

      {/* Right tree: slightly taller, organic pine */}
      <g>
        <path
          d="M60.2 32.6L59.9 36.7Q61.8 37.2 63.6 36.7L63.2 32.6Z"
          className="fill-[#5c3a21] dark:fill-[#6f4729]"
        />
        <path
          d="M61.6 9.6C60.0 13.1 58.6 16.0 56.9 18.8C58.2 19.5 59.0 19.0 59.9 19.2C58.0 22.0 56.2 24.4 54.4 26.8C55.9 27.6 56.6 27.0 57.6 27.3C55.6 30.0 53.6 32.0 52.0 33.9C54.2 35.1 56.6 34.4 58.8 35.0C61.4 35.7 64.2 34.7 66.8 35.1C68.9 35.4 70.6 34.7 71.8 33.5C69.8 31.3 68.1 29.4 66.2 27.0C67.1 26.8 68.0 27.2 68.8 26.5C67.0 24.0 65.5 21.8 63.6 19.1C64.5 18.9 65.4 19.1 66.2 18.4C64.5 15.6 63.1 12.8 61.6 9.6Z"
          className="fill-[#213e2f] dark:fill-[#1f4d37]"
        />
        <path
          d="M61.6 9.6C62.8 12.8 64.3 15.6 66.2 18.4C65.4 19.1 64.5 18.9 63.6 19.1C65.5 21.8 67.0 24.0 68.8 26.5C68.0 27.2 67.1 26.8 66.2 27.0C68.1 29.4 69.8 31.3 71.8 33.5C70.6 34.7 68.9 35.4 66.8 35.1C64.8 34.8 63.1 35.2 61.8 35.1Z"
          className="fill-[#2b543f] dark:fill-[#2b694a]"
        />
        <path
          d="M57.2 18.6Q58.4 17.8 59.7 18.8M54.8 26.6Q56.1 25.8 57.5 26.8M52.8 33.6Q54.6 32.7 56.4 33.6M64.2 18.7Q65.2 18.0 66.1 18.4M66.8 26.7Q67.8 25.9 68.6 26.5"
          fill="none"
          strokeWidth="0.95"
          strokeLinecap="round"
          className="stroke-white/85 dark:stroke-slate-100/70"
        />
      </g>

      {/* Center hero tree: lush 4-tier Douglas fir with asymmetrical drooping boughs */}
      <g>
        <path
          d="M35.2 32.8L34.8 37.0Q37.4 37.6 39.8 37.0L39.4 32.8Z"
          className="fill-[#54341d] dark:fill-[#6f4729]"
        />
        {/* Full organic fir silhouette */}
        <path
          d="M37.2 5.4C35.3 9.2 33.8 11.8 32.0 14.4C33.3 15.1 34.1 14.6 34.8 14.8C32.8 17.5 31.1 19.6 29.3 21.8C30.8 22.5 31.5 21.9 32.4 22.2C30.1 25.0 28.4 26.9 26.8 28.8C28.3 29.6 29.2 28.9 30.2 29.2C28.1 31.7 26.2 33.4 24.8 34.6C27.2 36.1 29.8 35.1 32.4 35.9C35.2 36.6 37.8 35.6 40.6 36.0C43.2 36.4 45.8 35.8 48.2 35.2C49.4 34.9 50.1 34.3 50.4 33.8C48.4 32.0 46.8 30.4 44.8 28.4C45.9 28.2 46.9 28.4 47.6 27.6C45.6 25.3 44.0 23.6 42.2 21.6C43.2 21.4 44.1 21.7 44.9 20.9C42.9 18.4 41.3 16.5 39.8 14.3C40.7 14.1 41.6 14.3 42.3 13.7C40.4 10.9 38.8 8.3 37.2 5.4Z"
          className="fill-[#1e3a2b] dark:fill-[#1d4c35]"
        />
        {/* Sunlit right half for natural volumetric depth */}
        <path
          d="M37.2 5.4C38.6 8.3 40.4 10.9 42.3 13.7C41.6 14.3 40.7 14.1 39.8 14.3C41.3 16.5 42.9 18.4 44.9 20.9C44.1 21.7 43.2 21.4 42.2 21.6C44.0 23.6 45.6 25.3 47.6 27.6C46.9 28.4 45.9 28.2 44.8 28.4C46.8 30.4 48.4 32.0 50.4 33.8C50.1 34.3 49.4 34.9 48.2 35.2C45.8 35.8 43.2 36.4 40.6 36.0C39.2 35.8 38.1 35.8 37.2 36.0Z"
          className="fill-[#2d5a42] dark:fill-[#2f7350]"
        />
        {/* Soft curved inner bough shadows */}
        <path
          d="M32.6 14.6Q37.4 16.4 41.8 14.0M29.8 22.0Q37.2 24.4 44.4 21.2M27.4 29.0Q37.2 31.8 47.0 27.8"
          fill="none"
          strokeWidth="0.65"
          strokeLinecap="round"
          className="stroke-[#162b20]/60 dark:stroke-[#102d1e]/60"
        />
        {/* Light snow dusted on bough tips */}
        <path
          d="M32.4 14.3Q33.5 13.5 34.6 14.4M29.7 21.6Q31.0 20.7 32.2 21.7M27.2 28.6Q28.6 27.7 30.0 28.7M25.4 34.4Q27.2 33.4 29.2 34.4M40.3 14.0Q41.2 13.2 42.1 13.7M42.8 21.2Q43.9 20.4 44.8 20.9M45.4 28.1Q46.4 27.3 47.5 27.6M48.1 34.6Q49.2 33.7 50.1 33.9"
          fill="none"
          strokeWidth="1.0"
          strokeLinecap="round"
          className="stroke-white/90 dark:stroke-slate-100/75"
        />
      </g>

      {/* Thin, natural-looking dark string light wires swaying gently */}
      <g className="light-strand">
        <g fill="none" strokeWidth="0.55" strokeLinecap="round">
          {STRING_SEGMENTS.map((seg, i) => (
            <path
              key={i}
              d={quadPath(seg.p0, seg.p1, seg.p2)}
              className="stroke-[#334155]/60 dark:stroke-slate-200/45"
            />
          ))}
        </g>

        {/* Warm twinkling and jiggling garland lights */}
        {GARLAND_LIGHTS.map((light, i) => (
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
              r={light.r * 2.15}
              fill={light.color}
              opacity={0.34}
            />
            <circle
              cx={light.cx}
              cy={light.cy}
              r={light.r}
              fill={light.color}
            />
          </g>
        ))}
      </g>

      {/* Hand-placed twinkling lights tucked into the boughs */}
      {TREE_LIGHTS.map((light, i) => (
        <g
          key={`tree-${i}`}
          className="christmas-light"
          style={{
            animationDelay: light.delay,
            animationDuration: light.duration,
          }}
        >
          <circle
            cx={light.cx}
            cy={light.cy}
            r={light.r * 2.25}
            fill={light.color}
            opacity={0.34}
          />
          <circle
            cx={light.cx}
            cy={light.cy}
            r={light.r * 1.15}
            fill={light.color}
          />
        </g>
      ))}

      {/* Classic warm brass/gold tree toppers */}
      <path
        className="christmas-star"
        style={{ animationDelay: '0.8s' }}
        d={starPath(13.5, 10.6, 2.2, 0.92)}
        fill="#f59e0b"
        stroke="#fef3c7"
        strokeWidth="0.25"
        strokeLinejoin="round"
      />
      <path
        className="christmas-star"
        style={{ animationDelay: '0s' }}
        d={starPath(37.2, 4.6, 2.9, 1.22)}
        fill="#fbbf24"
        stroke="#fef3c7"
        strokeWidth="0.3"
        strokeLinejoin="round"
      />
      <path
        className="christmas-star"
        style={{ animationDelay: '1.6s' }}
        d={starPath(61.6, 8.8, 2.4, 1.0)}
        fill="#f59e0b"
        stroke="#fef3c7"
        strokeWidth="0.25"
        strokeLinejoin="round"
      />

      {/* Stack of wrapped presents (muted classic holiday palette, slightly skewed stack) */}
      <g>
        {/* Bottom gift: deep cranberry red with kraft/gold twine */}
        <rect
          x="73.6"
          y="29.4"
          width="13.2"
          height="7.6"
          rx="0.5"
          className="fill-[#9f1d2f] dark:fill-[#be123c]"
        />
        {/* Subtle right-side shading */}
        <rect
          x="83.4"
          y="29.4"
          width="3.4"
          height="7.6"
          rx="0.4"
          className="fill-black/15"
        />
        <rect
          x="73.0"
          y="27.8"
          width="14.4"
          height="2.1"
          rx="0.4"
          className="fill-[#881326] dark:fill-[#9f1239]"
        />
        <rect x="79.2" y="27.8" width="1.9" height="9.2" fill="#e6c37a" />
        <rect x="73.6" y="32.4" width="13.2" height="1.5" fill="#e6c37a" />

        {/* Middle gift: deep slate-navy with cream ribbon */}
        <rect
          x="76.0"
          y="22.8"
          width="9.4"
          height="5.2"
          rx="0.5"
          className="fill-[#2b4560] dark:fill-[#3b5b7c]"
        />
        <rect
          x="83.0"
          y="22.8"
          width="2.4"
          height="5.2"
          rx="0.4"
          className="fill-black/15"
        />
        <rect
          x="75.4"
          y="21.5"
          width="10.6"
          height="1.7"
          rx="0.35"
          className="fill-[#21364c] dark:fill-[#2f4b68]"
        />
        <rect x="79.9" y="21.5" width="1.4" height="6.5" fill="#f1ece1" />

        {/* Top gift: slightly tilted kraft paper parcel with cranberry bow */}
        <g transform="rotate(-6 80.5 19.2)">
          <rect
            x="77.2"
            y="17.2"
            width="6.6"
            height="4.4"
            rx="0.4"
            className="fill-[#c8a97e] dark:fill-[#d6b88e]"
          />
          <rect
            x="76.7"
            y="16.2"
            width="7.6"
            height="1.5"
            rx="0.3"
            className="fill-[#b59365] dark:fill-[#c4a478]"
          />
          <rect x="79.9" y="16.2" width="1.2" height="5.4" fill="#a82035" />
          {/* Hand-tied bow loops */}
          <path d="M80.5 16.2C79.0 14.3 77.7 15.2 78.7 16.2Z" fill="#a82035" />
          <path d="M80.5 16.2C82.0 14.3 83.3 15.2 82.3 16.2Z" fill="#a82035" />
          <circle cx="80.5" cy="16.1" r="0.65" fill="#881326" />
        </g>
      </g>

      {/* Storybook-style illustrated reindeer facing the presents */}
      <g>
        {/* Back legs */}
        <path
          d="M98.8 29.8C98.4 32.0 98.0 34.4 97.6 36.2L97.1 36.8"
          fill="none"
          strokeWidth="1.45"
          strokeLinecap="round"
          className="stroke-[#5e3b22] dark:stroke-[#7c5030]"
        />
        <path
          d="M108.4 29.6C109.0 31.8 109.6 34.0 109.8 36.2L110.2 36.8"
          fill="none"
          strokeWidth="1.45"
          strokeLinecap="round"
          className="stroke-[#5e3b22] dark:stroke-[#7c5030]"
        />

        {/* Animated front hoof tapping playfully */}
        <g className="reindeer-leg-front">
          <path
            d="M100.2 30.4C100.1 32.6 100.0 34.8 99.9 36.8"
            fill="none"
            strokeWidth="1.55"
            strokeLinecap="round"
            className="stroke-[#7c4e2b] dark:stroke-[#96623a]"
          />
          <path
            d="M99.3 36.8H100.5"
            fill="none"
            strokeWidth="1.3"
            strokeLinecap="round"
            className="stroke-[#3d2514] dark:stroke-[#2b1a0e]"
          />
        </g>

        {/* Front hind leg */}
        <path
          d="M106.8 30.0C107.2 32.2 107.6 34.4 107.8 36.8"
          fill="none"
          strokeWidth="1.55"
          strokeLinecap="round"
          className="stroke-[#7c4e2b] dark:stroke-[#96623a]"
        />
        {/* Grounded dark hooves */}
        <path
          d="M96.8 36.7H97.9M107.2 36.8H108.4M109.6 36.7H110.6"
          fill="none"
          strokeWidth="1.3"
          strokeLinecap="round"
          className="stroke-[#3d2514] dark:stroke-[#2b1a0e]"
        />

        {/* Upper body, scarf, tail, and head gently breathing together */}
        <g className="reindeer-breathe">
          {/* Wagging fluffy tail */}
          <g className="reindeer-tail">
            <path
              d="M110.8 25.2C112.2 24.4 113.2 24.8 112.8 25.9C112.4 26.6 111.4 26.8 110.8 26.2Z"
              className="fill-[#f3e8d8]"
            />
          </g>

          {/* Soft body + neck + rump silhouette */}
          <path
            d="M96.2 26.8C96.1 24.0 95.8 20.8 96.4 18.8C97.8 18.6 99.4 19.2 99.8 20.2C100.0 21.8 100.4 23.4 102.4 23.6C105.0 23.8 108.4 22.8 110.6 24.6C111.8 25.6 111.9 27.6 111.0 29.2C109.8 31.2 106.4 31.8 102.6 31.4C99.0 31.0 96.4 29.4 96.2 26.8Z"
            className="fill-[#8b5a34] dark:fill-[#a46e44]"
          />
          {/* Subtle top-back warmth highlight */}
          <path
            d="M101.6 24.4C104.6 24.3 108.2 23.4 110.0 25.0"
            fill="none"
            strokeWidth="0.9"
            strokeLinecap="round"
            className="stroke-[#a97449]/65 dark:stroke-[#c48f62]/60"
          />
          {/* Cream belly & chest tuft */}
          <path
            d="M97.4 25.6C98.8 25.4 100.4 26.2 100.8 28.0C101.0 29.0 100.6 29.8 99.8 30.2C97.8 29.6 96.8 28.0 97.4 25.6Z"
            className="fill-[#e6ceb3] dark:fill-[#ebd6be]"
          />

          {/* Cozy muted-red knit scarf with fluttering tail */}
          <path
            d="M95.8 24.1Q98.2 25.4 100.6 23.9"
            fill="none"
            stroke="#b91c1c"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <g className="reindeer-scarf-tail">
            <path
              d="M99.8 24.4L102.0 27.6L100.6 28.0L99.0 24.8Z"
              fill="#991b1b"
            />
          </g>
          {/* Tiny brass bell */}
          <circle cx="96.6" cy="25.2" r="0.85" fill="#e6b85c" />

          {/* Articulated head nodding curiously */}
          <g className="reindeer-head">
            {/* Back antler */}
            <path
              d="M97.4 16.0C98.1 13.0 99.8 11.2 101.6 9.0M99.0 13.0C98.6 11.4 98.2 10.6 97.6 10.0M99.8 11.7C101.0 11.3 101.8 11.1 102.6 11.1"
              fill="none"
              strokeWidth="0.95"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-[#593c28] dark:stroke-[#b79472]"
            />

            {/* Perky flicking ear */}
            <g className="reindeer-ear">
              <path
                d="M99.4 17.5C100.9 15.8 102.5 15.4 103.0 16.5C103.2 17.3 102.0 18.4 99.8 18.6Z"
                className="fill-[#8b5a34] dark:fill-[#a46e44]"
              />
              <path
                d="M100.4 17.5C101.2 16.7 102.0 16.5 102.2 17.0C102.2 17.4 101.4 17.9 100.5 18.0Z"
                className="fill-[#e6ceb3]"
              />
            </g>

            {/* Front antler */}
            <path
              d="M95.8 16.0C94.9 12.8 93.4 11.2 92.0 9.0M94.4 13.0C95.0 11.6 95.4 10.9 96.0 10.2M93.3 11.7C92.2 11.3 91.4 11.1 90.6 11.0"
              fill="none"
              strokeWidth="0.95"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-[#593c28] dark:stroke-[#cfa982]"
            />

            {/* Head & muzzle shaped as one organic silhouette */}
            <path
              d="M99.4 17.2C99.9 18.6 99.4 20.6 97.6 21.4C95.8 22.1 93.2 21.6 91.4 20.7C90.6 20.2 90.6 19.2 91.6 18.6C92.8 18.0 93.6 17.8 94.6 16.8C95.8 15.6 98.6 15.4 99.4 17.2Z"
              className="fill-[#925f37] dark:fill-[#b0774a]"
            />
            {/* Soft pale muzzle tip */}
            <path
              d="M93.8 18.4C92.6 18.6 91.2 18.8 90.9 19.6C90.9 20.4 92.2 21.1 93.6 21.1C94.2 20.4 94.2 19.2 93.8 18.4Z"
              className="fill-[#e6ceb3] dark:fill-[#ebd6be]"
            />

            {/* Calm dark eye with gentle glint */}
            <circle cx="95.7" cy="18.1" r="0.68" fill="#1c120b" />
            <circle cx="95.48" cy="17.88" r="0.22" fill="#ffffff" />

            {/* Warm glowing red nose */}
            <g className="rudolph-nose">
              <circle
                cx="90.9"
                cy="19.3"
                r="2.0"
                fill="#dc2626"
                opacity="0.28"
              />
              <circle cx="90.9" cy="19.3" r="1.15" fill="#dc2626" />
              <circle
                cx="90.58"
                cy="18.98"
                r="0.32"
                fill="#fef2f2"
                opacity="0.85"
              />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}
