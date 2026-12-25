"use client";

import React from "react";

type TimeUnit = "menit" | "jam" | "hari" | "minggu" | "bulan" | "tahun";

export function DynamicElapsedTime({ startDateIso }: { startDateIso: string }) {
  const startTimeMs = React.useMemo(
    () => new Date(startDateIso).getTime(),
    [startDateIso],
  );
  const [elapsedMilliseconds, setElapsedMilliseconds] = React.useState(0);
  const [loading, setLoading] = React.useState(true);

  const { elapsedValue, currentUnit } = React.useMemo(() => {
    const safeElapsed = Math.max(0, elapsedMilliseconds);
    const minutes = safeElapsed / (1000 * 60);
    const hours = safeElapsed / (1000 * 60 * 60);
    const days = safeElapsed / (1000 * 60 * 60 * 24);
    const weeks = safeElapsed / (1000 * 60 * 60 * 24 * 7);
    const months = safeElapsed / (1000 * 60 * 60 * 24 * 30.44);
    const years = safeElapsed / (1000 * 60 * 60 * 24 * 365.25);

    let unit: TimeUnit;
    let value: number;
    let fractionDigits = 8;

    if (minutes < 60) {
      if (!loading) fractionDigits = 3;
      unit = "menit";
      value = minutes;
    } else if (days < 1) {
      if (!loading) fractionDigits = 5;
      unit = "jam";
      value = hours;
    } else if (days < 7) {
      if (!loading) fractionDigits = 6;
      unit = "hari";
      value = days;
    } else if (days < 30) {
      if (!loading) fractionDigits = 7;
      unit = "minggu";
      value = weeks;
    } else if (days < 365) {
      if (!loading) fractionDigits = 8;
      unit = "bulan";
      value = months;
    } else {
      if (!loading) fractionDigits = 9;
      unit = "tahun";
      value = years;
    }

    return {
      elapsedValue: value.toFixed(fractionDigits),
      currentUnit: unit,
    };
  }, [elapsedMilliseconds, loading]);

  React.useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const update = () => {
      setElapsedMilliseconds(Date.now() - startTimeMs);
    };
    update();

    const timeoutId = setTimeout(() => {
      setLoading(false);
    }, prefersReduced ? 0 : 400);

    const intervalId = setInterval(update, prefersReduced ? 1000 : 80);

    return () => {
      clearTimeout(timeoutId);
      clearInterval(intervalId);
    };
  }, [startTimeMs]);

  return (
    <span
      className={
        "transition-[filter] duration-700 ease-linear" +
        (loading ? " blur-[2.5px]" : "")
      }
    >
      <span className="text-[13.5px] tracking-tight ngopi-mono font-semibold text-(--ngopi-ink)/70 tabular-nums">
        {elapsedValue}
      </span>{" "}
      {currentUnit}
    </span>
  );
}
