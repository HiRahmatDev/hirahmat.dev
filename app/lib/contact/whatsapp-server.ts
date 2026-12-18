const WHATSAPP_PHONE_NUMBER = "6281316123639";
export const MAX_WHATSAPP_TEXT_LENGTH = 1000;
export const DEFAULT_WHATSAPP_GREETING =
  "Hai Rahmat, saya menemukan portofolio di hirahmat.dev dan ingin mengobrol.";
export const DEFAULT_WHATSAPP_GREETING_EN =
  "Hi Rahmat, I found your portfolio at hirahmat.dev and would love to chat.";

export function sanitizeWhatsAppText(rawText: string | null | undefined): string {
  if (!rawText) return "";
  return rawText.trim().slice(0, MAX_WHATSAPP_TEXT_LENGTH);
}

export function buildWhatsAppRedirectUrl(
  rawText: string | null | undefined,
  lang?: string | null,
): string {
  const sanitized = sanitizeWhatsAppText(rawText);
  const defaultGreeting =
    lang?.toLowerCase() === "en"
      ? DEFAULT_WHATSAPP_GREETING_EN
      : DEFAULT_WHATSAPP_GREETING;
  const message = sanitized || defaultGreeting;
  return `https://wa.me/${WHATSAPP_PHONE_NUMBER}?text=${encodeURIComponent(message)}`;
}
