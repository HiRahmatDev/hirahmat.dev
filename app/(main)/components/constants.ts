import type { Locale } from "@/app/lib/i18n/config";

const EMAIL_FROM = "hirahmat.dev@gmail.com";
const EMAIL_SUBJECT = encodeURIComponent("Hi Rahmat!");

const EMAIL_BODIES: Record<Locale, string> = {
  en: encodeURIComponent(
    "Hi Rahmat,\n\nI came across your portfolio at HiRahmat.Dev.\nWould you be open to a quick chat?",
  ),
  id: encodeURIComponent(
    "Halo Rahmat,\n\nSaya tertarik dengan portfoliomu di HiRahmat.Dev.\nBoleh ngobrol sebentar?",
  ),
};

export function getEmailHref(locale: Locale = "en"): string {
  return `mailto:${EMAIL_FROM}?subject=${EMAIL_SUBJECT}&body=${EMAIL_BODIES[locale]}`;
}

export const EMAIL_HREF = getEmailHref("en");
