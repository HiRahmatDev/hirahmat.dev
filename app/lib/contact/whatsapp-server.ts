export type WhatsAppEnv = Record<string, string | undefined>;

export const MAX_WHATSAPP_TEXT_LENGTH = 1000;
export const DEFAULT_WHATSAPP_GREETING =
  "Hai Rahmat, saya menemukan portofolio di hirahmat.dev dan ingin mengobrol.";
export const DEFAULT_WHATSAPP_GREETING_EN =
  "Hi Rahmat, I found your portfolio at hirahmat.dev and would love to chat.";

const RAW_PHONE_CHARS_RE = /^\+?[\d\s-]+$/;
const E164_DIGITS_RE = /^\d{8,15}$/;

export function getWhatsAppPhoneNumber(
  env: WhatsAppEnv = process.env,
): string | null {
  const raw = env.WHATSAPP_PHONE_NUMBER?.trim();
  if (!raw || !RAW_PHONE_CHARS_RE.test(raw)) return null;
  const digits = raw.replace(/\D/g, "");
  return E164_DIGITS_RE.test(digits) ? digits : null;
}

export function sanitizeWhatsAppText(rawText: string | null | undefined): string {
  if (!rawText) return "";
  return rawText.trim().slice(0, MAX_WHATSAPP_TEXT_LENGTH);
}

export function buildWhatsAppRedirectUrl(
  rawText: string | null | undefined,
  lang?: string | null,
  env: WhatsAppEnv = process.env,
): string | null {
  const phoneNumber = getWhatsAppPhoneNumber(env);
  if (!phoneNumber) return null;

  const sanitized = sanitizeWhatsAppText(rawText);
  const defaultGreeting =
    lang?.toLowerCase() === "en"
      ? DEFAULT_WHATSAPP_GREETING_EN
      : DEFAULT_WHATSAPP_GREETING;
  const message = sanitized || defaultGreeting;
  return `https://wa.me/${phoneNumber}?text=${encodeURIComponent(message)}`;
}
