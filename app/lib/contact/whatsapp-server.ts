const WHATSAPP_PHONE_NUMBER = "6281316123639";
export const MAX_WHATSAPP_TEXT_LENGTH = 1000;
export const DEFAULT_WHATSAPP_GREETING =
  "Hai Rahmat, saya menemukan portofolio di hirahmat.dev dan ingin mengobrol.";

export function sanitizeWhatsAppText(rawText: string | null | undefined): string {
  if (!rawText) return "";
  return rawText.trim().slice(0, MAX_WHATSAPP_TEXT_LENGTH);
}

export function buildWhatsAppRedirectUrl(
  rawText: string | null | undefined,
): string {
  const sanitized = sanitizeWhatsAppText(rawText);
  const message = sanitized || DEFAULT_WHATSAPP_GREETING;
  return `https://wa.me/${WHATSAPP_PHONE_NUMBER}?text=${encodeURIComponent(message)}`;
}
