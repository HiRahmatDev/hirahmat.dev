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

// Indonesian copy localized via indonesiakan (openai/gpt-6-luna)
export const CTA_COPY = {
  banner: {
    title: "Punya ide atau proyek menarik?",
    body: "Punya proyek web atau alur kerja AI? Hubungi lewat WhatsApp, email, atau LinkedIn.",
  },
  popover: {
    whatsappTitle: "WhatsApp",
    whatsappSub: "Ngobrol langsung di WhatsApp",
    copyTitle: "Salin email",
    copyDone: "Tersalin",
    emailTitle: "Kirim email",
    emailSub: "Buka aplikasi email default",
    linkedinSub: "Profil & pesan langsung",
    fallbackTitle: "Browser ini tidak mendukung penyalinan otomatis.",
    fallbackHint:
      "Pilih email di bawah, lalu tekan Ctrl+C / ⌘C untuk menyalin.",
    selectEmail: "Pilih email",
    closeLabel: "Tutup",
  },
  toasts: {
    copiedTitle: "Email tersalin",
    copyFailedTitle: "Email tidak bisa disalin otomatis",
    copyFailedDesc: "Gunakan kotak salin manual yang muncul di layar.",
    emailOpened: "Membuka aplikasi email",
  },
} as const;
