"use client";

import { useId, useMemo, useState } from "react";

import type { AnalyticsDayPoint } from "@/app/lib/analytics/types";

const NUMBER_FMT = new Intl.NumberFormat("id-ID");
const SHORT_DATE_FMT = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const FULL_DATE_FMT = new Intl.DateTimeFormat("id-ID", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatDayShort(day: string): string {
  const dt = new Date(`${day}T00:00:00.000Z`);
  return Number.isNaN(dt.getTime()) ? day : SHORT_DATE_FMT.format(dt);
}

function formatDayFull(day: string): string {
  const dt = new Date(`${day}T00:00:00.000Z`);
  return Number.isNaN(dt.getTime()) ? day : FULL_DATE_FMT.format(dt);
}

function computeNiceMax(maxVal: number): number {
  if (maxVal <= 4) return 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const normalized = maxVal / magnitude;
  if (normalized <= 1.2) return Math.ceil(1.2 * magnitude);
  if (normalized <= 2) return 2 * magnitude;
  if (normalized <= 4) return 4 * magnitude;
  if (normalized <= 5) return 5 * magnitude;
  if (normalized <= 8) return 8 * magnitude;
  return 10 * magnitude;
}

export function TrafficChart({ series }: { series: AnalyticsDayPoint[] }) {
  const gradientId = useId();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const plotW = 1000;
  const plotH = 200;

  const { maxY, ticks, points, xLabels } = useMemo(() => {
    const rawMax = series.reduce(
      (acc, item) => Math.max(acc, item.pageviews, item.visitors),
      0,
    );
    const niceMax = computeNiceMax(rawMax);
    const tickValues = [niceMax, Math.round(niceMax / 2), 0];
    const count = Math.max(1, series.length);
    const slotW = plotW / count;

    const mapped = series.map((item, idx) => {
      const cx = count === 1 ? plotW / 2 : slotW * (idx + 0.5);
      const pvHeight = (item.pageviews / niceMax) * plotH;
      const pvY = plotH - pvHeight;
      const visY = plotH - (item.visitors / niceMax) * plotH;
      const barW = Math.max(
        4,
        Math.min(34, slotW * (count <= 10 ? 0.42 : count <= 35 ? 0.56 : 0.68)),
      );
      return {
        ...item,
        idx,
        cx,
        cxPct: (cx / plotW) * 100,
        visYPct: (visY / plotH) * 100,
        slotLeft: slotW * idx,
        slotW,
        barX: cx - barW / 2,
        barW,
        pvY,
        pvHeight,
        visY,
      };
    });

    const labelIndices = new Set<number>();
    if (mapped.length > 0) {
      labelIndices.add(0);
      labelIndices.add(mapped.length - 1);
      const desired = mapped.length <= 7 ? mapped.length : 5;
      if (desired > 2) {
        for (let i = 1; i < desired - 1; i += 1) {
          labelIndices.add(
            Math.round((i * (mapped.length - 1)) / (desired - 1)),
          );
        }
      }
    }

    const labels = Array.from(labelIndices)
      .sort((a, b) => a - b)
      .map((idx) => ({
        idx,
        text: formatDayShort(mapped[idx].day),
      }));

    return {
      maxY: niceMax,
      ticks: tickValues,
      points: mapped,
      xLabels: labels,
    };
  }, [series]);

  const visitorLinePath = useMemo(() => {
    if (points.length === 0) return "";
    return points
      .map(
        (p, i) => `${i === 0 ? "M" : "L"}${p.cx.toFixed(1)},${p.visY.toFixed(1)}`,
      )
      .join(" ");
  }, [points]);

  const visitorAreaPath = useMemo(() => {
    if (points.length === 0) return "";
    const first = points[0];
    const last = points[points.length - 1];
    return `${visitorLinePath} L${last.cx.toFixed(1)},${plotH} L${first.cx.toFixed(1)},${plotH} Z`;
  }, [points, visitorLinePath]);

  const focusedPoint =
    activeIndex !== null && points[activeIndex] ? points[activeIndex] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 min-h-6">
        <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-600">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="size-2 rounded-full bg-accent shrink-0"
              aria-hidden="true"
            />
            <span>Pengunjung unik</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2 rounded-xs bg-zinc-200 border border-zinc-300 shrink-0"
              aria-hidden="true"
            />
            <span>Tampilan halaman</span>
          </span>
        </div>

        <div
          aria-live="polite"
          className="text-xs font-mono tabular-nums text-zinc-600"
        >
          {focusedPoint ? (
            <span>
              <strong className="font-semibold text-zinc-900">
                {formatDayFull(focusedPoint.day)}
              </strong>
              {" · "}
              <span className="text-text-accent font-semibold">
                {NUMBER_FMT.format(focusedPoint.visitors)}
              </span>{" "}
              pengunjung
              {" · "}
              <span className="text-zinc-900 font-semibold">
                {NUMBER_FMT.format(focusedPoint.pageviews)}
              </span>{" "}
              tampilan
            </span>
          ) : (
            <span className="text-zinc-400">
              Arahkan kursor atau pilih hari untuk melihat detail
            </span>
          )}
        </div>
      </div>

      {/* Crisp HTML axes + non-distorting SVG plot for legibility at 390px and 1440px */}
      <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-2.5 gap-y-2 items-stretch">
        {/* Y-axis labels */}
        <div
          aria-hidden="true"
          className="flex flex-col justify-between text-right text-xs font-mono tabular-nums text-zinc-400 py-0.5 select-none"
        >
          {ticks.map((tick) => (
            <span key={tick} className="leading-none">
              {NUMBER_FMT.format(tick)}
            </span>
          ))}
        </div>

        {/* Plot canvas */}
        <div
          className="relative h-44 sm:h-56 w-full"
          onMouseLeave={() => setActiveIndex(null)}
        >
          <svg
            viewBox={`0 0 ${plotW} ${plotH}`}
            preserveAspectRatio="none"
            role="img"
            aria-label="Grafik pengunjung unik dan tampilan halaman harian"
            className="w-full h-full block select-none overflow-visible"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#028141" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#028141" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal hairline gridlines */}
            {ticks.map((tick) => {
              const y = plotH - (tick / maxY) * plotH;
              return (
                <line
                  key={tick}
                  x1={0}
                  y1={y}
                  x2={plotW}
                  y2={y}
                  stroke={tick === 0 ? "#d4d4d8" : "#f4f4f5"}
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}

            {/* Pageviews bars */}
            {points.map((p) => {
              const isActive = activeIndex === p.idx;
              return (
                <rect
                  key={`bar-${p.day}`}
                  x={p.barX}
                  y={p.pvY}
                  width={p.barW}
                  height={Math.max(0, p.pvHeight)}
                  fill={isActive ? "#d4d4d8" : "#e4e4e7"}
                  className="transition-colors duration-150"
                />
              );
            })}

            {/* Unique visitors subtle area + crisp 2px emerald line */}
            {visitorAreaPath ? (
              <path d={visitorAreaPath} fill={`url(#${gradientId})`} />
            ) : null}
            {visitorLinePath ? (
              <path
                d={visitorLinePath}
                fill="none"
                stroke="#028141"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ) : null}

            {/* Active vertical guide */}
            {focusedPoint ? (
              <line
                x1={focusedPoint.cx}
                y1={0}
                x2={focusedPoint.cx}
                y2={plotH}
                stroke="#028141"
                strokeOpacity="0.35"
                strokeDasharray="3 3"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            ) : null}
          </svg>

          {/* True-circle highlight dot rendered in HTML so it never stretches */}
          {focusedPoint ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-white"
              style={{
                left: `${focusedPoint.cxPct}%`,
                top: `${focusedPoint.visYPct}%`,
              }}
            />
          ) : points.length <= 14 ? (
            points.map((p) => (
              <span
                key={`dot-${p.day}`}
                aria-hidden="true"
                className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-white"
                style={{
                  left: `${p.cxPct}%`,
                  top: `${p.visYPct}%`,
                }}
              />
            ))
          ) : null}

          {/* Accessible interactive day hit columns */}
          <div
            className="absolute inset-0 grid"
            style={{
              gridTemplateColumns: `repeat(${Math.max(1, points.length)}, minmax(0, 1fr))`,
            }}
          >
            {points.map((p) => (
              <button
                key={`hit-${p.day}`}
                type="button"
                aria-label={`${formatDayFull(p.day)}: ${p.visitors} pengunjung unik, ${p.pageviews} tampilan halaman`}
                className="h-full w-full bg-transparent cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-zinc-900 rounded-xs"
                onMouseEnter={() => setActiveIndex(p.idx)}
                onFocus={() => setActiveIndex(p.idx)}
                onBlur={() => setActiveIndex(null)}
                onClick={() =>
                  setActiveIndex((cur) => (cur === p.idx ? null : p.idx))
                }
              />
            ))}
          </div>
        </div>

        {/* Empty bottom-left corner + X-axis labels */}
        <div aria-hidden="true" />
        <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-zinc-400 select-none">
          {xLabels.map((label, idx) => (
            <span
              key={`x-${label.idx}`}
              className={
                idx > 0 && idx < xLabels.length - 1
                  ? "hidden sm:inline"
                  : undefined
              }
            >
              {label.text}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
