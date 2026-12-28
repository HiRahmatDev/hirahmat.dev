import type {
  ArticleCategory,
  ArticleFilterCategory,
  Project,
} from "@/app/lib/content/types";
import type { Locale } from "./config";

export interface CtaDictionary {
  desktopTrigger: string;
  mobileTrigger: string;
  banner: {
    title: string;
    body: string;
  };
  popover: {
    whatsappTitle: string;
    whatsappSub: string;
    copyTitle: string;
    copyDone: string;
    emailTitle: string;
    emailSub: string;
    linkedinSub: string;
    fallbackTitle: string;
    fallbackHint: string;
    selectEmail: string;
    closeLabel: string;
  };
  toasts: {
    copiedTitle: string;
    copyFailedTitle: string;
    copyFailedDesc: string;
    emailOpened: string;
  };
}

export interface SiteDictionary {
  nav: {
    projectJournal: string;
    blog: string;
    labs: string;
    resume: string;
    contact: string;
    switchLanguage: string;
  };
  hero: {
    greetingMiddle: string;
    subtitle: string;
    viewResume: string;
    portraitAlt: string;
    portraitAltStatic: string;
  };
  selectedProjects: {
    headingLead: string;
    headingHighlight: string;
    desc: string;
    detailCta: string;
    liveCta: string;
    viewMore: string;
    scrollLeft: string;
    scrollRight: string;
    dialog: {
      closeLabel: string;
      closeButton: string;
      roleLabel: string;
      impactLabel: string;
      stackLabel: string;
      kindLabels: Record<Project["kind"], string>;
      statusLabels: Record<Project["status"], string>;
    };
  };
  about: {
    headingLead: string;
    headingHighlight: string;
    headingSuffix: string;
    lead: string;
    metaRoleLabel: string;
    metaRoleValue: string;
    metaFocusLabel: string;
    metaFocusValue: string;
    metaLocationLabel: string;
    metaLocationValue: string;
    downloadCv: string;
    intro: string;
    videoContestLinkLabel: string;
    nodes: {
      n01Title: string;
      n02Title: string;
      n03Title: string;
      n04Title: string;
    };
  };
  selectedBlog: {
    heading: string;
    desc: string;
    viewMore: string;
    openArticlePrefix: string;
    noImage: string;
    scrollLeft: string;
    scrollRight: string;
  };
  articles: {
    heading: string;
    desc: string;
    languageTag: string | null;
    languageNote: string | null;
    empty: string;
    categories: Record<ArticleFilterCategory, string>;
    backToArticles: string;
    updatedLabel: string;
    tocHeading: string;
    copyToClipboard: string;
    openArticlePrefix: string;
    noImage: string;
    gallery: {
      openImage: string;
      openImageSingle: string;
      dialogLabel: string;
      counter: string;
      close: string;
      previous: string;
      next: string;
      zoomIn: string;
      zoomOut: string;
      resetZoom: string;
      zoomLevel: string;
      thumbnails: string;
      showImage: string;
      untitled: string;
    };
  };
  labs: {
    heading: string;
    desc: string;
    tryLive: string;
    murajaahDesc: string;
  };
  footer: {
    copyright: string;
  };
  notFound: {
    title: string;
    desc: string;
    cta: string;
  };
  cta: CtaDictionary;
}

export const DICTIONARIES: Record<Locale, SiteDictionary> = {
  en: {
    nav: {
      projectJournal: "Project Journal",
      blog: "Blog",
      labs: "Labs",
      resume: "Resume",
      contact: "Contact",
      switchLanguage: "Switch language",
    },
    hero: {
      greetingMiddle: ", I'm ",
      subtitle:
        "I craft clean, interactive web applications as an AI Orchestrator.",
      viewResume: "View Resume",
      portraitAlt: "Portrait of Rahmat Hidayatullah | hirahmat.dev",
      portraitAltStatic: "Portrait of Rahmat Hidayatullah | hirahmat.dev",
    },
    selectedProjects: {
      headingLead: "Selected ",
      headingHighlight: "Projects",
      desc: "Selected projects built with attention to detail, interaction, and design.",
      detailCta: "Project Details",
      liveCta: "Try Live",
      viewMore: "View More",
      scrollLeft: "Scroll projects left",
      scrollRight: "Scroll projects right",
      dialog: {
        closeLabel: "Close project details",
        closeButton: "Close",
        roleLabel: "Role",
        impactLabel: "Outcome",
        stackLabel: "Stack",
        kindLabels: {
          personal: "Personal",
          work: "Work",
        },
        statusLabels: {
          live: "Live",
          active: "Active",
          maintenance: "Maintenance",
          archived: "Archived",
        },
      },
    },
    about: {
      headingLead: "About ",
      headingHighlight: "Me",
      headingSuffix: "",
      lead: "I build web interfaces at NERA and design multi-agent AI workflows so products ship cleanly.",
      metaRoleLabel: "Current role",
      metaRoleValue: "NERA · 2019–Present",
      metaFocusLabel: "Focus",
      metaFocusValue: "Focus · Frontend & AI Orchestration",
      metaLocationLabel: "Location",
      metaLocationValue: "Tasikmalaya, Indonesia",
      downloadCv: "Download CV",
      intro:
        "I got into software out of curiosity about how computers and languages work. That curiosity led me through six years of frontend engineering and into building multi-agent AI workflows.",
      videoContestLinkLabel: "video ad contest",
      nodes: {
        n01Title: "Curiosity",
        n02Title: "Language & Visuals",
        n03Title: "Web Products",
        n04Title: "AI Orchestration",
      },
    },
    selectedBlog: {
      heading: "Blog",
      desc: "Reflective notes and things I learn outside project work.",
      viewMore: "View More",
      openArticlePrefix: "Open article:",
      noImage: "No image",
      scrollLeft: "Scroll articles left",
      scrollRight: "Scroll articles right",
    },
    articles: {
      heading: "Articles",
      desc: "Notes on web engineering, tooling, and lessons from building products.",
      languageTag: "Indonesian",
      languageNote: "Written in Indonesian",
      empty: "No articles found for this category.",
      categories: {
        All: "All",
        "Jurnal Proyek": "Project Journal",
        Blog: "Blog",
      },
      backToArticles: "Articles",
      updatedLabel: "Updated",
      tocHeading: "On this page:",
      copyToClipboard: "Copy to clipboard",
      openArticlePrefix: "Open article:",
      noImage: "No image",
      gallery: {
        openImage: "View image {index} of {total}: {alt}",
        openImageSingle: "View image: {alt}",
        dialogLabel: "Article images",
        counter: "Image {index} of {total}",
        close: "Close",
        previous: "Previous image",
        next: "Next image",
        zoomIn: "Zoom in",
        zoomOut: "Zoom out",
        resetZoom: "Reset zoom",
        zoomLevel: "Zoom level",
        thumbnails: "Image thumbnails",
        showImage: "Show image {index}",
        untitled: "Image {index}",
      },
    },
    labs: {
      heading: "Labs",
      desc: "A collection of small interactive experiments.",
      tryLive: "Try it live",
      murajaahDesc:
        "Inspired by the book Muraja'ah at-Taisir (30 Days to Memorize the Qur'an).",
    },
    footer: {
      copyright:
        "© 2025-2026 Rahmat Hidayatullah — designed and built with 💚 in Singaparna, Tasikmalaya.",
    },
    notFound: {
      title: "Page Not Found",
      desc: "The page you're looking for doesn't exist or may have moved.",
      cta: "Back to Home",
    },
    cta: {
      desktopTrigger: "Discuss a Project",
      mobileTrigger: "Get in Touch",
      banner: {
        title: "Have an idea or project in mind?",
        body: "Working on a web product or AI workflow? Reach out via WhatsApp, email, or LinkedIn.",
      },
      popover: {
        whatsappTitle: "WhatsApp",
        whatsappSub: "Fastest reply",
        copyTitle: "Copy email",
        copyDone: "Copied",
        emailTitle: "Send email",
        emailSub: "Open default mail app",
        linkedinSub: "Profile & direct message",
        fallbackTitle: "This browser doesn't support automatic copying.",
        fallbackHint:
          "Select the email below, then press Ctrl+C / ⌘C to copy.",
        selectEmail: "Select email",
        closeLabel: "Close",
      },
      toasts: {
        copiedTitle: "Email copied",
        copyFailedTitle: "Could not copy email automatically",
        copyFailedDesc: "Use the manual copy box shown on screen.",
        emailOpened: "Opening mail app",
      },
    },
  },
  id: {
    nav: {
      projectJournal: "Jurnal Proyek",
      blog: "Blog",
      labs: "Labs",
      resume: "Resume",
      contact: "Kontak",
      switchLanguage: "Ganti bahasa",
    },
    hero: {
      greetingMiddle: ", saya ",
      subtitle:
        "Saya merancang aplikasi web yang rapi dan interaktif sebagai AI Orchestrator.",
      viewResume: "Lihat Resume",
      portraitAlt:
        "Foto Rahmat Hidayatullah dengan background transparan | hirahmat.dev",
      portraitAltStatic:
        "Foto Rahmat Hidayatullah dengan background semi transparan | hirahmat.dev",
    },
    selectedProjects: {
      headingLead: "Proyek ",
      headingHighlight: "Pilihan",
      desc: "Proyek pilihan dengan detail, interaksi, dan desain menarik.",
      detailCta: "Detail Proyek",
      liveCta: "Coba demo",
      viewMore: "Lihat Lainnya",
      scrollLeft: "Geser proyek ke kiri",
      scrollRight: "Geser proyek ke kanan",
      dialog: {
        closeLabel: "Tutup detail proyek",
        closeButton: "Tutup",
        roleLabel: "Peran",
        impactLabel: "Dampak",
        stackLabel: "Teknologi",
        kindLabels: {
          personal: "Personal",
          work: "Pekerjaan",
        },
        statusLabels: {
          live: "Tayang",
          active: "Aktif",
          maintenance: "Maintenance",
          archived: "Arsip",
        },
      },
    },
    about: {
      headingLead: "Siapa ",
      headingHighlight: "Saya",
      headingSuffix: "?",
      lead: "Saya membangun antarmuka web di NERA dan merancang alur kerja AI multiagen agar produk siap dirilis dengan rapi.",
      metaRoleLabel: "Peran saat ini",
      metaRoleValue: "NERA · 2019–Sekarang",
      metaFocusLabel: "Fokus",
      metaFocusValue: "Fokus · Frontend & Orkestrasi AI",
      metaLocationLabel: "Lokasi",
      metaLocationValue: "Tasikmalaya, ID",
      downloadCv: "Unduh CV",
      intro:
        "Saya mulai tertarik pada software karena ingin tahu cara kerja komputer dan bahasa. Rasa penasaran itu membawa saya menekuni bidang frontend selama enam tahun dan merancang alur kerja AI multiagen.",
      videoContestLinkLabel: "lomba iklan video",
      nodes: {
        n01Title: "Rasa Penasaran",
        n02Title: "Bahasa & Visual",
        n03Title: "Produk Web",
        n04Title: "Era Orkestrasi AI",
      },
    },
    selectedBlog: {
      heading: "Blog",
      desc: "Catatan reflektif dan hal-hal yang saya pelajari di luar proyek.",
      viewMore: "Lihat Lainnya",
      openArticlePrefix: "Buka artikel:",
      noImage: "Tidak ada gambar",
      scrollLeft: "Geser artikel ke kiri",
      scrollRight: "Geser artikel ke kanan",
    },
    articles: {
      heading: "Artikel",
      desc: "Berbagai tulisan tentang pengembangan web, teknologi, dan pembelajaran.",
      languageTag: null,
      languageNote: null,
      empty: "Tidak ada artikel ditemukan untuk kategori ini.",
      categories: {
        All: "Semua",
        "Jurnal Proyek": "Jurnal Proyek",
        Blog: "Blog",
      },
      backToArticles: "Artikel",
      updatedLabel: "Diperbarui",
      tocHeading: "Telusuri Isi:",
      copyToClipboard: "Salin ke papan klip",
      openArticlePrefix: "Buka artikel:",
      noImage: "Tidak ada gambar",
      gallery: {
        openImage: "Lihat gambar {index} dari {total}: {alt}",
        openImageSingle: "Lihat gambar: {alt}",
        dialogLabel: "Gambar artikel",
        counter: "Gambar {index} dari {total}",
        close: "Tutup",
        previous: "Gambar sebelumnya",
        next: "Gambar berikutnya",
        zoomIn: "Perbesar",
        zoomOut: "Perkecil",
        resetZoom: "Setel ulang zoom",
        zoomLevel: "Tingkat zoom",
        thumbnails: "Miniatur gambar",
        showImage: "Tampilkan gambar {index}",
        untitled: "Gambar {index}",
      },
    },
    labs: {
      heading: "Labs",
      desc: "Kumpulan eksperimen kecil-kecilan.",
      tryLive: "Coba langsung",
      murajaahDesc:
        "Terinspirasi dari buku Muraja'ah at-Taisir (30 Hari Hafal Al-Qur'an).",
    },
    footer: {
      copyright:
        "© 2025-2026 Rahmat Hidayatullah — didesain dan dikembangkan dengan 💚 di Singaparna, Tasikmalaya.",
    },
    notFound: {
      title: "Halaman Tidak Ditemukan",
      desc: "Sepertinya halaman yang kamu cari tidak tersedia atau sudah dipindahkan.",
      cta: "Kembali ke Halaman Awal",
    },
    cta: {
      desktopTrigger: "Diskusikan Proyek",
      mobileTrigger: "Hubungi Saya",
      banner: {
        title: "Punya ide atau proyek menarik?",
        body: "Punya proyek web atau alur kerja AI? Hubungi lewat WhatsApp, email, atau LinkedIn.",
      },
      popover: {
        whatsappTitle: "WhatsApp",
        whatsappSub: "Respons tercepat",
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
    },
  },
};

export function getDictionary(locale: Locale): SiteDictionary {
  return DICTIONARIES[locale];
}

export function getCategoryLabel(
  category: ArticleCategory | ArticleFilterCategory | string | undefined,
  locale: Locale,
): string {
  if (!category) return "-";
  const map = DICTIONARIES[locale].articles.categories;
  if (category in map) {
    return map[category as ArticleFilterCategory];
  }
  return category;
}
