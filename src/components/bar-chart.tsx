"use client";
import { useState } from "react";

type Point = { label: string; value: number; tip?: string };

/**
 * Single-series column chart (inline SVG). One series → no legend; the card title names it.
 * Thin columns with 4px rounded tops anchored to the baseline, recessive gridlines,
 * hover/focus tooltip per column with a hit target taller than the mark.
 */
export function BarChart({ data, height = 160, unit = "", ariaLabel }: { data: Point[]; height?: number; unit?: string; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const niceMax = Math.ceil(max / 4) * 4 || 4;
  const W = 100, padTop = 8, padBottom = 18;
  const plotH = height - padTop - padBottom;
  const slot = W / Math.max(1, data.length);
  const barW = Math.max(0.8, Math.min(slot - 0.6, slot * 0.62));
  const labelEvery = Math.ceil(data.length / 8);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} role="img" aria-label={ariaLabel}>
        {[0, 0.5, 1].map((t) => (
          <line key={t} x1={0} x2={W} y1={padTop + plotH * (1 - t)} y2={padTop + plotH * (1 - t)} stroke="#2A3138" strokeWidth={0.4} vectorEffect="non-scaling-stroke" />
        ))}
        {data.map((d, i) => {
          const h = (d.value / niceMax) * plotH;
          const x = i * slot + (slot - barW) / 2;
          const y = padTop + plotH - h;
          const r = Math.min(1.2, barW / 2);
          return (
            <g key={i}>
              {h > 0 && (
                <path
                  d={`M${x},${padTop + plotH} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${padTop + plotH} Z`}
                  fill="#C6FF45"
                  fillOpacity={hover === null || hover === i ? 1 : 0.45}
                />
              )}
              <rect
                x={i * slot} y={0} width={slot} height={height} fill="transparent" tabIndex={0}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                onTouchStart={() => setHover(i)}
                aria-label={`${d.label}: ${d.value}${unit}`}
              />
            </g>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex text-[10px] text-muted">
        {data.map((d, i) => (
          <span key={i} className="flex-1 text-center tabular-nums">{i % labelEvery === 0 ? d.label : ""}</span>
        ))}
      </div>
      <span className="pointer-events-none absolute right-0 top-0 text-[10px] tabular-nums text-muted">{niceMax}</span>
      {hover !== null && data[hover] && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-line-2 bg-bg px-2.5 py-1.5 text-xs shadow-xl"
          style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}
        >
          <p className="text-muted">{data[hover].tip ?? data[hover].label}</p>
          <p className="font-bold tabular-nums text-text">{data[hover].value}{unit}</p>
        </div>
      )}
    </div>
  );
}
