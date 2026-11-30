"use client";
import { useId, useMemo } from "react";
const TAU = Math.PI * 2;
function band(
  base: number,
  a: number,
  k: number,
  b: number,
  j: number,
  lines: number,
  steps: number,
  turn: number,
) {
  let d = "";
  for (let i = 0; i < lines; i++) {
    const phase = (i / lines) * TAU;
    for (let s = 0; s <= steps; s++) {
      const t = (s / steps) * TAU,
        r = base + a * Math.sin(k * t + phase) + b * Math.sin(j * t - phase);
      d += `${s ? "L" : "M"}${(r * Math.cos(t + turn)).toFixed(1)} ${(r * Math.sin(t + turn)).toFixed(1)}`;
    }
    d += "Z";
  }
  return d;
}
export function Seal({
  hash,
  size = 168,
  animate = false,
  className = "",
}: {
  hash: string;
  size?: number;
  animate?: boolean;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const paths = useMemo(() => {
    const h = hash.replace(/^0x/, "").padEnd(64, "0").slice(0, 64);
    const b = Array.from(
      { length: 32 },
      (_, i) => parseInt(h.slice(i * 2, i * 2 + 2), 16) || 0,
    );
    const t = (b[31] / 255) * TAU;
    return [
      band(
        70,
        6 + (b[0] % 4),
        14 + (b[1] % 9),
        2 + (b[2] % 3),
        3 + (b[3] % 5),
        18,
        420,
        t,
      ),
      band(
        44,
        9 + (b[4] % 6),
        6 + (b[5] % 6),
        3 + (b[6] % 4),
        2 + (b[7] % 3),
        14,
        300,
        -t,
      ),
      band(17, 5 + (b[8] % 4), 4 + (b[9] % 4), 1.5, 2, 9, 180, t / 2),
    ];
  }, [hash]);
  return (
    <svg
      className={`seal ${animate ? "seal-draw" : ""} ${className}`}
      width={size}
      height={size}
      viewBox="-100 -100 200 200"
      role="img"
      aria-label={`Decorative seal derived from policy hash ${hash}`}
    >
      <defs>
        <path id={`${id}-ring`} d="M 0 -91 A 91 91 0 1 1 -0.01 -91" />
      </defs>
      <circle className="seal-rim" r="97" />
      <circle className="seal-rim" r="85" />
      <text className="seal-text">
        <textPath
          href={`#${id}-ring`}
          textLength={565}
          lengthAdjust="spacing"
        >{`${hash}  ${hash}  ${hash}`}</textPath>
      </text>
      {paths.map((p, i) => (
        <path key={i} className={`seal-line seal-line-${i}`} d={p} />
      ))}
      <circle className="seal-rim" r="4" />
    </svg>
  );
}
