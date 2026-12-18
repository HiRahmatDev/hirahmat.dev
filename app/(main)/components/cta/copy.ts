import type { Locale } from "@/app/lib/i18n/config";
import { DICTIONARIES, type CtaDictionary } from "@/app/lib/i18n/dictionary";

export const CONTACT_EMAIL = "hirahmat.dev@gmail.com";
export const WHATSAPP_ROUTE_PATH = "/api/contact/whatsapp";

// Real links sourced directly from content/resume.json
export const CONTACT_LINKS = {
  linkedin: {
    label: "LinkedIn",
    handle: "rahmathidayatullah",
    url: "https://www.linkedin.com/in/rahmathidayatullah/",
  },
} as const;

export function getCtaCopy(locale: Locale = "en"): CtaDictionary {
  return DICTIONARIES[locale].cta;
}

export const CTA_COPY = DICTIONARIES.en.cta;
