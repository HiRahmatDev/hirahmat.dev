import type { Locale } from "@/app/lib/i18n/config";

export type ResumeLang = Locale;

export interface ResumeLabels {
  backHome: string;
  summary: string;
  experience: string;
  selectedSystems: string;
  capabilities: string;
  education: string;
  printButton: string;
  languageAria: string;
}

export const RESUME_LABELS: Record<ResumeLang, ResumeLabels> = {
  id: {
    backHome: "Beranda",
    summary: "Ringkasan",
    experience: "Pengalaman",
    selectedSystems: "Sistem Pilihan",
    capabilities: "Kapabilitas",
    education: "Pendidikan",
    printButton: "Cetak / Simpan PDF",
    languageAria: "Pilih bahasa resume",
  },
  en: {
    backHome: "Home",
    summary: "Summary",
    experience: "Experience",
    selectedSystems: "Selected Systems",
    capabilities: "Capabilities",
    education: "Education",
    printButton: "Print / Save PDF",
    languageAria: "Select resume language",
  },
};

export function parseResumeLang(
  value: string | string[] | undefined,
  fallback: ResumeLang = "en",
): ResumeLang {
  const raw = Array.isArray(value) ? value[0] : value;
  const normalized = raw?.toLowerCase();
  if (normalized === "en") return "en";
  if (normalized === "id") return "id";
  return fallback;
}

export function formatDisplayUrl(url: string): string {
  return url
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/$/, "");
}
