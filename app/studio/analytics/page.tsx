"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Database,
  ExternalLink,
  FileText,
  Globe,
  Laptop,
  MessageCircle,
  MessageSquare,
  Printer,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet,
} from "lucide-react";

import type {
  AnalyticsDashboardReport,
  AnalyticsDeviceType,
  AnalyticsEventName,
  AnalyticsRangeDays,
} from "@/app/lib/analytics/types";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStudio } from "../components/StudioContext";
import { StudioShell } from "../components/StudioShell";
import { TrafficChart } from "./components/TrafficChart";

const NUMBER_FMT = new Intl.NumberFormat("id-ID");
const DECIMAL_FMT = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

const CONVERSION_META: Record<
  AnalyticsEventName,
  { label: string; hint: string; icon: typeof MessageCircle }
> = {
  whatsapp_click: {
    label: "WhatsApp",
    hint: "Klik redirect WhatsApp",
    icon: MessageCircle,
  },
  contact_open: {
    label: "Menu kontak",
    hint: "Popover kontak dibuka",
    icon: MessageSquare,
  },
  resume_view: {
    label: "Lihat resume",
    hint: "Kunjungan /resume",
    icon: FileText,
  },
  resume_print: {
    label: "Cetak CV",
    hint: "Tombol cetak / PDF",
    icon: Printer,
  },
  linkedin_click: {
    label: "LinkedIn",
    hint: "Klik profil LinkedIn",
    icon: ExternalLink,
  },
  article_read: {
    label: "Artikel terbaca",
    hint: "Gulir >= 60% & >= 15 dtk",
    icon: BookOpen,
  },
  outbound_click: {
    label: "Tautan keluar",
    hint: "Klik eksternal lainnya",
    icon: ExternalLink,
  },
};

const DEVICE_META: Record<
  AnalyticsDeviceType,
  { label: string; icon: typeof Laptop }
> = {
  desktop: { label: "Desktop", icon: Laptop },
  mobile: { label: "Seluler", icon: Smartphone },
  tablet: { label: "Tablet", icon: Tablet },
};

function resolveCountryLabel(code: string): string {
  if (!code || code === "Unknown") return "Tidak diketahui";
  try {
    const names = new Intl.DisplayNames(["id"], { type: "region" });
    return names.of(code) || code;
  } catch {
    return code;
  }
}

function driverBadgeLabel(driver: AnalyticsDashboardReport["driver"]): string {
  if (driver === "d1") return "Cloudflare D1";
  if (driver === "local-jsonl") return "Penyimpanan lokal";
  return "Belum terhubung";
}

function MetricRow({
  label,
  sublabel,
  primary,
  secondary,
  ratio,
  monoLabel = false,
}: {
  label: string;
  sublabel?: string;
  primary: string;
  secondary?: string;
  ratio: number;
  monoLabel?: boolean;
}) {
  const widthPct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  return (
    <li className="relative py-2.5 px-3 rounded-xl overflow-hidden">
      <span
        aria-hidden="true"
        className="absolute inset-y-0.5 left-0 rounded-lg bg-emerald-600/[0.07] pointer-events-none"
        style={{ width: `${widthPct}%` }}
      />
      <div className="relative flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p
            className={
              monoLabel
                ? "text-sm font-mono font-medium text-zinc-900 truncate"
                : "text-sm font-medium text-zinc-900 truncate"
            }
          >
            {label}
          </p>
          {sublabel ? (
            <p className="text-xs font-mono text-zinc-500 truncate mt-0.5">
              {sublabel}
            </p>
          ) : null}
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <p className="text-sm font-semibold font-mono text-zinc-900">
            {primary}
          </p>
          {secondary ? (
            <p className="text-xs font-mono text-zinc-500">{secondary}</p>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export default function StudioAnalyticsPage() {
  const { user } = useStudio();
  const [range, setRange] = useState<AnalyticsRangeDays>(30);
  const [report, setReport] = useState<AnalyticsDashboardReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async (targetRange: AnalyticsRangeDays) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/studio/analytics?range=${targetRange}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const json = (await res.json()) as AnalyticsDashboardReport & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Gagal memuat data statistik");
      }
      setReport(json);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data statistik",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- trigger async analytics fetch on user/range change
      void loadAnalytics(range);
    }
  }, [loadAnalytics, range, user]);

  const maxPageViews = useMemo(
    () => Math.max(1, ...(report?.topPages.map((p) => p.pageviews) ?? [1])),
    [report],
  );
  const maxArticleViews = useMemo(
    () =>
      Math.max(
        1,
        ...(report?.topArticles.map((a) => Math.max(a.pageviews, a.reads)) ?? [
          1,
        ]),
      ),
    [report],
  );
  const maxRefVisits = useMemo(
    () => Math.max(1, ...(report?.referrers.map((r) => r.visits) ?? [1])),
    [report],
  );
  const maxCountryVisits = useMemo(
    () => Math.max(1, ...(report?.countries.map((c) => c.visits) ?? [1])),
    [report],
  );
  const totalDeviceVisits = useMemo(
    () =>
      report?.devices.reduce((acc, item) => acc + item.visits, 0) ?? 0,
    [report],
  );

  const hasAnyTraffic =
    (report?.totals.pageviews ?? 0) > 0 || (report?.totals.events ?? 0) > 0;

  return (
    <StudioShell>
      <div className="space-y-5 sm:space-y-6">
        {/* Header & Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
                Statistik
              </h1>
              {report ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono bg-zinc-100 text-zinc-600 border border-zinc-200 select-none">
                  <Database className="size-3" aria-hidden="true" />
                  <span>{driverBadgeLabel(report.driver)}</span>
                </span>
              ) : null}
            </div>
            <p className="text-sm text-zinc-600">
              Analitik pihak pertama tanpa cookie untuk{" "}
              <span className="font-mono text-xs">hirahmat.dev</span> dan{" "}
              <span className="font-mono text-xs">/lab</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Tabs
              value={String(range)}
              onValueChange={(value) => {
                if (value === "7" || value === "30" || value === "90") {
                  setRange(Number(value) as AnalyticsRangeDays);
                }
              }}
            >
              <TabsList aria-label="Rentang waktu statistik">
                <TabsTrigger value="7">7 hari</TabsTrigger>
                <TabsTrigger value="30">30 hari</TabsTrigger>
                <TabsTrigger value="90">90 hari</TabsTrigger>
              </TabsList>
            </Tabs>

            <Button
              variant="outline"
              onClick={() => void loadAnalytics(range)}
              aria-label="Muat ulang statistik"
            >
              <RefreshCw
                className={`size-4 ${loading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Muat ulang</span>
            </Button>
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700"
          >
            {error}
          </div>
        ) : null}

        {loading && !report ? (
          <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-sm text-zinc-500">
            Memuat statistik kunjungan…
          </div>
        ) : report && !report.configured ? (
          <section className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-900">
              <Database className="size-4 text-text-accent" aria-hidden="true" />
              <span>Penyimpanan analitik belum terhubung</span>
            </div>
            <p className="text-sm text-zinc-600 max-w-[64ch]">
              Pelacak pihak pertama dan halaman Statistik sudah siap, namun
              basis data Cloudflare D1 belum terhubung pada lingkungan produksi
              ini. Situs publik tetap berjalan normal tanpa gangguan.
            </p>
            <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-4 space-y-1.5 text-xs text-zinc-600">
              <p className="font-medium text-zinc-800">
                Variabel lingkungan server yang diperlukan (akun pribadi):
              </p>
              <p className="font-mono text-zinc-700">
                ANALYTICS_D1_ACCOUNT_ID · ANALYTICS_D1_DATABASE_ID ·
                ANALYTICS_D1_API_TOKEN
              </p>
              <p className="text-zinc-500">
                Skema tabel tersedia di{" "}
                <span className="font-mono">db/analytics-schema.sql</span>.
              </p>
            </div>
          </section>
        ) : report ? (
          <>
            {/* KPI Summary Row */}
            <section
              aria-label="Ringkasan metrik"
              className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
            >
              <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-1.5">
                <p className="text-xs font-medium text-zinc-500">
                  Pengunjung unik
                </p>
                <p className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 tabular-nums">
                  {NUMBER_FMT.format(report.totals.visitors)}
                </p>
                <p className="text-xs text-zinc-500">
                  Akumulasi harian ({report.rangeDays} hari)
                </p>
              </div>

              <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-1.5">
                <p className="text-xs font-medium text-zinc-500">
                  Tampilan halaman
                </p>
                <p className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 tabular-nums">
                  {NUMBER_FMT.format(report.totals.pageviews)}
                </p>
                <p className="text-xs text-zinc-500">
                  Publik &amp; /lab (tanpa bot)
                </p>
              </div>

              <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-1.5">
                <p className="text-xs font-medium text-zinc-500">
                  Halaman / pengunjung
                </p>
                <p className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 tabular-nums">
                  {DECIMAL_FMT.format(report.totals.viewsPerVisitor)}
                </p>
                <p className="text-xs text-zinc-500">
                  Rata-rata kedalaman sesi
                </p>
              </div>

              <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-1.5">
                <p className="text-xs font-medium text-zinc-500">
                  Total interaksi
                </p>
                <p className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 tabular-nums">
                  {NUMBER_FMT.format(report.totals.events)}
                </p>
                <p className="text-xs text-zinc-500 tabular-nums">
                  {NUMBER_FMT.format(report.totals.articleReads)} artikel terbaca
                </p>
              </div>
            </section>

            {/* Time-series Chart Card */}
            <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-900">
                  Tren kunjungan {report.rangeDays} hari terakhir
                </h2>
                <span className="text-xs font-mono text-zinc-400">
                  Zona waktu UTC
                </span>
              </div>

              {hasAnyTraffic ? (
                <TrafficChart series={report.series} />
              ) : (
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-sm font-medium text-zinc-700">
                    Belum ada kunjungan tercatat
                  </p>
                  <p className="text-xs text-zinc-500 max-w-[48ch] mx-auto">
                    Kunjungan baru dari browser publik akan muncul di sini.
                    Permintaan dari bot atau browser dengan DNT/GPC aktif tidak
                    dicatat.
                  </p>
                </div>
              )}
            </section>

            {/* Conversion & Custom Events Block */}
            <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900">
                    Konversi &amp; interaksi utama
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Aksi bernilai tinggi dari halaman portofolio, resume, dan
                    artikel.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                {report.conversions.map((item) => {
                  const meta = CONVERSION_META[item.name];
                  const Icon = meta.icon;
                  return (
                    <div
                      key={item.name}
                      className="rounded-xl bg-zinc-50 border border-zinc-200/80 p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-800 truncate">
                            {meta.label}
                          </p>
                          <p className="text-xs text-zinc-500 truncate mt-0.5">
                            {meta.hint}
                          </p>
                        </div>
                        <Icon
                          className="size-4 text-zinc-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-zinc-200/70 tabular-nums">
                        <span className="text-lg font-bold font-mono text-zinc-900">
                          {NUMBER_FMT.format(item.count)}
                        </span>
                        <span className="text-xs font-mono text-zinc-500">
                          {NUMBER_FMT.format(item.visitors)} unik
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Top Pages & Top Articles */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
              <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold text-zinc-900">
                    Halaman teratas
                  </h2>
                  <span className="text-xs font-mono text-zinc-400">
                    tampilan / unik
                  </span>
                </div>

                {report.topPages.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    Belum ada data halaman.
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {report.topPages.map((page) => (
                      <MetricRow
                        key={page.path}
                        label={page.path}
                        monoLabel
                        primary={NUMBER_FMT.format(page.pageviews)}
                        secondary={`${NUMBER_FMT.format(page.visitors)} unik`}
                        ratio={page.pageviews / maxPageViews}
                      />
                    ))}
                  </ul>
                )}
              </section>

              <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold text-zinc-900">
                    Artikel teratas
                  </h2>
                  <span className="text-xs font-mono text-zinc-400">
                    tampilan / terbaca
                  </span>
                </div>

                {report.topArticles.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    Belum ada kunjungan artikel.
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {report.topArticles.map((art) => (
                      <MetricRow
                        key={art.slug}
                        label={art.title}
                        sublabel={art.path}
                        primary={NUMBER_FMT.format(art.pageviews)}
                        secondary={`${NUMBER_FMT.format(art.reads)} terbaca`}
                        ratio={Math.max(art.pageviews, art.reads) / maxArticleViews}
                      />
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Referrers + Countries & Devices */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
              <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold text-zinc-900">
                    Sumber kunjungan
                  </h2>
                  <span className="text-xs font-mono text-zinc-400">
                    kunjungan / unik
                  </span>
                </div>

                {report.referrers.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    Belum ada data perujuk.
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {report.referrers.map((ref) => (
                      <MetricRow
                        key={ref.source}
                        label={ref.source}
                        primary={NUMBER_FMT.format(ref.visits)}
                        secondary={`${NUMBER_FMT.format(ref.visitors)} unik`}
                        ratio={ref.visits / maxRefVisits}
                      />
                    ))}
                  </ul>
                )}
              </section>

              <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-5">
                {/* Countries */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-zinc-900 inline-flex items-center gap-1.5">
                      <Globe
                        className="size-3.5 text-zinc-400"
                        aria-hidden="true"
                      />
                      <span>Negara</span>
                    </h2>
                    <span className="text-xs font-mono text-zinc-400">
                      kunjungan / unik
                    </span>
                  </div>

                  {report.countries.length === 0 ? (
                    <p className="py-4 text-center text-xs text-zinc-500">
                      Belum ada data negara.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {report.countries.slice(0, 6).map((country) => (
                        <MetricRow
                          key={country.code}
                          label={resolveCountryLabel(country.code)}
                          sublabel={
                            country.code === "Unknown" ? undefined : country.code
                          }
                          primary={NUMBER_FMT.format(country.visits)}
                          secondary={`${NUMBER_FMT.format(country.visitors)} unik`}
                          ratio={country.visits / maxCountryVisits}
                        />
                      ))}
                    </ul>
                  )}
                </div>

                {/* Coarse Devices */}
                <div className="pt-4 border-t border-zinc-100 space-y-3">
                  <h2 className="text-sm font-semibold text-zinc-900">
                    Perangkat
                  </h2>
                  <div className="grid grid-cols-3 gap-2.5">
                    {report.devices.map((item) => {
                      const meta = DEVICE_META[item.device];
                      const Icon = meta.icon;
                      const pct =
                        totalDeviceVisits > 0
                          ? Math.round((item.visits / totalDeviceVisits) * 100)
                          : 0;
                      return (
                        <div
                          key={item.device}
                          className="rounded-xl bg-zinc-50 border border-zinc-200/80 p-3 space-y-1.5"
                        >
                          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-600">
                            <Icon
                              className="size-3.5 text-zinc-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">{meta.label}</span>
                          </div>
                          <p className="text-base font-bold font-mono text-zinc-900 tabular-nums">
                            {pct}%
                          </p>
                          <p className="text-xs font-mono text-zinc-500 tabular-nums">
                            {NUMBER_FMT.format(item.visits)} kunjungan
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            </div>

            {/* Privacy & Retention Footnote */}
            <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck
                  className="size-3.5 text-text-accent shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Tanpa cookie, tanpa localStorage, IP &amp; User-Agent tidak
                  disimpan, DNT &amp; Sec-GPC dihormati.
                </span>
              </span>
              <span className="font-mono text-xs text-zinc-400">
                Retensi mentah {report.retentionDays} hari + ringkasan harian
              </span>
            </footer>
          </>
        ) : null}
      </div>
    </StudioShell>
  );
}
