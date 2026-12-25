import { isLocalFsMode } from "./config";

export const DEFAULT_BRAIN_API_BASE_URL = "https://brain.hirahmat.dev";
export const BRAIN_FETCH_TIMEOUT_MS = 8_000;
export const MAX_BRAIN_TITLE_CHARS = 200;
export const MAX_BRAIN_CONTENT_CHARS = 100_000;
export const MAX_BRAIN_TAGS = 20;
export const MAX_BRAIN_TAG_CHARS = 48;
export const MAX_BRAIN_REQUEST_BYTES = 256 * 1024;

const BRAIN_KEY_RE = /^[a-z0-9][a-z0-9._-]{0,119}$/;

export interface BrainMemorySummary {
  key: string;
  title: string;
  tags: string[];
  version: number;
  updated_by: string;
  updated_at: string;
}

export interface BrainMemoryRecord extends BrainMemorySummary {
  content_md: string;
}

export interface ValidatedBrainUpdatePayload {
  title: string;
  content_md: string;
  tags: string[];
  expected_version?: number;
}

export type BrainListResult =
  | {
      ok: true;
      configured: true;
      count: number;
      memories: BrainMemorySummary[];
    }
  | { ok: false; configured: false; status: 503; error: string }
  | { ok: false; configured: true; status: number; error: string };

export type BrainGetResult =
  | { ok: true; configured: true; memory: BrainMemoryRecord }
  | { ok: false; configured: false; status: 503; error: string }
  | { ok: false; configured: true; status: number; error: string };

export type BrainPutResult =
  | {
      ok: true;
      configured: true;
      created: boolean;
      memory: BrainMemoryRecord;
    }
  | {
      ok: false;
      configured: true;
      conflict: true;
      status: 409;
      error: string;
      current: BrainMemoryRecord | null;
    }
  | { ok: false; configured: false; status: 503; error: string }
  | { ok: false; configured: true; status: number; error: string };

export interface BrainClient {
  listMemories(tag?: string): Promise<BrainListResult>;
  getMemory(key: string): Promise<BrainGetResult>;
  updateMemory(
    key: string,
    payload: ValidatedBrainUpdatePayload,
  ): Promise<BrainPutResult>;
}

export type BrainEnv = Record<string, string | undefined>;

export function isValidBrainMemoryKey(key: unknown): key is string {
  if (typeof key !== "string") return false;
  if (key.includes("..")) return false;
  return BRAIN_KEY_RE.test(key);
}

export function normalizeBrainTag(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/\s+/g, "-").toLowerCase();
  if (!cleaned || cleaned.length > MAX_BRAIN_TAG_CHARS) return null;
  if (/[\x00-\x1f\x7f/\\]/.test(cleaned)) return null;
  return cleaned;
}

export function validateBrainTagQuery(
  raw: string | null | undefined,
): { ok: true; tag?: string } | { ok: false; error: string } {
  if (raw === null || raw === undefined || raw.trim() === "") {
    return { ok: true };
  }
  const normalized = normalizeBrainTag(raw);
  if (!normalized) {
    return { ok: false, error: "Filter tag tidak valid." };
  }
  return { ok: true, tag: normalized };
}

export function validateBrainUpdatePayload(
  raw: unknown,
):
  | { ok: true; data: ValidatedBrainUpdatePayload }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Payload memori tidak valid." };
  }

  const obj = raw as Record<string, unknown>;

  if (typeof obj.title !== "string") {
    return { ok: false, error: "Judul memori wajib diisi." };
  }
  const title = obj.title.trim();
  if (title.length < 1 || title.length > MAX_BRAIN_TITLE_CHARS) {
    return {
      ok: false,
      error: `Judul memori harus antara 1 sampai ${MAX_BRAIN_TITLE_CHARS} karakter.`,
    };
  }

  if (typeof obj.content_md !== "string") {
    return { ok: false, error: "Konten Markdown wajib berupa teks." };
  }
  const content_md = obj.content_md.replace(/\r\n/g, "\n");
  if (content_md.length > MAX_BRAIN_CONTENT_CHARS) {
    return {
      ok: false,
      error: `Konten Markdown melebihi batas ${MAX_BRAIN_CONTENT_CHARS.toLocaleString("id-ID")} karakter.`,
    };
  }

  let tags: string[] = [];
  if (obj.tags !== undefined) {
    if (!Array.isArray(obj.tags)) {
      return { ok: false, error: "Tags harus berupa daftar teks." };
    }
    if (obj.tags.length > MAX_BRAIN_TAGS) {
      return {
        ok: false,
        error: `Maksimal ${MAX_BRAIN_TAGS} tag per memori.`,
      };
    }
    const deduped: string[] = [];
    const seen = new Set<string>();
    for (const item of obj.tags) {
      if (typeof item !== "string") {
        return { ok: false, error: "Setiap tag harus berupa teks." };
      }
      if (!item.trim()) continue;
      const normalized = normalizeBrainTag(item);
      if (!normalized) {
        return {
          ok: false,
          error: `Tag tidak valid (maksimal ${MAX_BRAIN_TAG_CHARS} karakter).`,
        };
      }
      if (!seen.has(normalized)) {
        seen.add(normalized);
        deduped.push(normalized);
      }
    }
    if (deduped.length > MAX_BRAIN_TAGS) {
      return {
        ok: false,
        error: `Maksimal ${MAX_BRAIN_TAGS} tag per memori.`,
      };
    }
    tags = deduped;
  }

  let expected_version: number | undefined;
  if (obj.expected_version !== undefined && obj.expected_version !== null) {
    if (
      typeof obj.expected_version !== "number" ||
      !Number.isSafeInteger(obj.expected_version) ||
      obj.expected_version < 0
    ) {
      return {
        ok: false,
        error: "expected_version harus berupa bilangan bulat non-negatif.",
      };
    }
    expected_version = obj.expected_version;
  }

  return {
    ok: true,
    data: {
      title,
      content_md,
      tags,
      ...(expected_version !== undefined ? { expected_version } : {}),
    },
  };
}

function sanitizeSummary(raw: unknown): BrainMemorySummary | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.key !== "string" || !isValidBrainMemoryKey(obj.key)) {
    return null;
  }
  const title = typeof obj.title === "string" ? obj.title : obj.key;
  const tags = Array.isArray(obj.tags)
    ? obj.tags.filter((t): t is string => typeof t === "string")
    : [];
  const version =
    typeof obj.version === "number" && Number.isSafeInteger(obj.version)
      ? obj.version
      : 0;
  const updated_by =
    typeof obj.updated_by === "string" && obj.updated_by.trim()
      ? obj.updated_by.trim()
      : "unknown";
  const updated_at = typeof obj.updated_at === "string" ? obj.updated_at : "";

  return {
    key: obj.key,
    title,
    tags,
    version,
    updated_by,
    updated_at,
  };
}

function sanitizeRecord(raw: unknown): BrainMemoryRecord | null {
  const summary = sanitizeSummary(raw);
  if (!summary) return null;
  const obj = raw as Record<string, unknown>;
  const content_md = typeof obj.content_md === "string" ? obj.content_md : "";
  return {
    ...summary,
    content_md,
  };
}

export function getBrainApiConfig(env: BrainEnv = process.env): {
  baseUrl: string | null;
  token: string | null;
} {
  const rawBase = env.BRAIN_API_BASE_URL?.trim() || DEFAULT_BRAIN_API_BASE_URL;
  let baseUrl: string | null = null;
  try {
    const parsed = new URL(rawBase);
    const isLoopback =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" && isLoopback)
    ) {
      baseUrl = parsed.origin;
    }
  } catch {
    baseUrl = null;
  }
  const token = env.STUDIO_BRAIN_API_TOKEN?.trim() || null;
  return { baseUrl, token };
}

const UNCONFIGURED_MESSAGE =
  "Koneksi HiRahmat Brain belum aktif di lingkungan ini.";

export function createWorkerBrainClient(options?: {
  env?: BrainEnv;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): BrainClient {
  const env = options?.env ?? process.env;
  const fetchFn = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? BRAIN_FETCH_TIMEOUT_MS;
  const { baseUrl, token } = getBrainApiConfig(env);

  const authHeaders = (): Record<string, string> => ({
    Authorization: `Bearer ${token ?? ""}`,
    Accept: "application/json",
  });

  return {
    async listMemories(tag?: string): Promise<BrainListResult> {
      if (!token || !baseUrl) {
        return {
          ok: false,
          configured: false,
          status: 503,
          error: UNCONFIGURED_MESSAGE,
        };
      }

      const query = tag ? `?tag=${encodeURIComponent(tag)}` : "";
      const url = `${baseUrl}/internal/memories${query}`;

      try {
        const res = await fetchFn(url, {
          method: "GET",
          headers: authHeaders(),
          cache: "no-store",
          redirect: "manual",
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (res.status === 401 || res.status === 403) {
          return {
            ok: false,
            configured: true,
            status: 502,
            error: "Autentikasi ke layanan Brain gagal.",
          };
        }
        if (res.status === 400) {
          return {
            ok: false,
            configured: true,
            status: 400,
            error: "Parameter pencarian memori tidak valid.",
          };
        }
        if (!res.ok) {
          return {
            ok: false,
            configured: true,
            status: 502,
            error: "Gagal memuat daftar memori dari HiRahmat Brain.",
          };
        }

        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          count?: number;
          memories?: unknown[];
        } | null;

        if (!json || !Array.isArray(json.memories)) {
          return {
            ok: false,
            configured: true,
            status: 502,
            error: "Respons daftar memori dari Brain tidak valid.",
          };
        }

        const memories = json.memories
          .map(sanitizeSummary)
          .filter((m): m is BrainMemorySummary => m !== null);

        return {
          ok: true,
          configured: true,
          count: memories.length,
          memories,
        };
      } catch {
        return {
          ok: false,
          configured: true,
          status: 502,
          error:
            "Layanan HiRahmat Brain sedang tidak dapat dijangkau. Coba lagi sebentar.",
        };
      }
    },

    async getMemory(key: string): Promise<BrainGetResult> {
      if (!isValidBrainMemoryKey(key)) {
        return {
          ok: false,
          configured: true,
          status: 400,
          error: "Key memori tidak valid.",
        };
      }

      if (!token || !baseUrl) {
        return {
          ok: false,
          configured: false,
          status: 503,
          error: UNCONFIGURED_MESSAGE,
        };
      }

      const url = `${baseUrl}/internal/memories/${encodeURIComponent(key)}`;

      try {
        const res = await fetchFn(url, {
          method: "GET",
          headers: authHeaders(),
          cache: "no-store",
          redirect: "manual",
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (res.status === 404) {
          return {
            ok: false,
            configured: true,
            status: 404,
            error: "Memori tidak ditemukan.",
          };
        }
        if (res.status === 400) {
          return {
            ok: false,
            configured: true,
            status: 400,
            error: "Key memori tidak valid.",
          };
        }
        if (res.status === 401 || res.status === 403) {
          return {
            ok: false,
            configured: true,
            status: 502,
            error: "Autentikasi ke layanan Brain gagal.",
          };
        }
        if (!res.ok) {
          return {
            ok: false,
            configured: true,
            status: 502,
            error: "Gagal memuat detail memori dari HiRahmat Brain.",
          };
        }

        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          memory?: unknown;
        } | null;

        const memory = sanitizeRecord(json?.memory);
        if (!memory) {
          return {
            ok: false,
            configured: true,
            status: 502,
            error: "Respons detail memori dari Brain tidak valid.",
          };
        }

        return { ok: true, configured: true, memory };
      } catch {
        return {
          ok: false,
          configured: true,
          status: 502,
          error:
            "Layanan HiRahmat Brain sedang tidak dapat dijangkau. Coba lagi sebentar.",
        };
      }
    },

    async updateMemory(
      key: string,
      payload: ValidatedBrainUpdatePayload,
    ): Promise<BrainPutResult> {
      if (!isValidBrainMemoryKey(key)) {
        return {
          ok: false,
          configured: true,
          status: 400,
          error: "Key memori tidak valid.",
        };
      }

      if (!token || !baseUrl) {
        return {
          ok: false,
          configured: false,
          status: 503,
          error: UNCONFIGURED_MESSAGE,
        };
      }

      const url = `${baseUrl}/internal/memories/${encodeURIComponent(key)}`;

      try {
        const res = await fetchFn(url, {
          method: "PUT",
          headers: {
            ...authHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          cache: "no-store",
          redirect: "manual",
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (res.status === 409) {
          const json = (await res.json().catch(() => null)) as {
            current?: unknown;
          } | null;
          return {
            ok: false,
            configured: true,
            conflict: true,
            status: 409,
            error:
              "Memori sudah diperbarui oleh sesi lain sebelum perubahan Anda disimpan.",
            current: sanitizeRecord(json?.current),
          };
        }
        if (res.status === 400) {
          return {
            ok: false,
            configured: true,
            status: 400,
            error: "Data memori yang dikirim tidak valid.",
          };
        }
        if (res.status === 401 || res.status === 403) {
          return {
            ok: false,
            configured: true,
            status: 502,
            error: "Autentikasi ke layanan Brain gagal.",
          };
        }
        if (!res.ok) {
          return {
            ok: false,
            configured: true,
            status: 502,
            error: "Gagal menyimpan memori ke HiRahmat Brain.",
          };
        }

        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          created?: boolean;
          memory?: unknown;
        } | null;

        const memory = sanitizeRecord(json?.memory);
        if (!memory) {
          return {
            ok: false,
            configured: true,
            status: 502,
            error: "Respons penyimpanan memori dari Brain tidak valid.",
          };
        }

        return {
          ok: true,
          configured: true,
          created: Boolean(json?.created),
          memory,
        };
      } catch {
        return {
          ok: false,
          configured: true,
          status: 502,
          error:
            "Layanan HiRahmat Brain sedang tidak dapat dijangkau. Coba lagi sebentar.",
        };
      }
    },
  };
}

/**
 * In-memory Brain client for unit tests and explicit local-fs Studio UI demos
 * (`STUDIO_LOCAL_FS=true` + `STUDIO_BRAIN_LOCAL_MOCK=true`, non-production only).
 * Enforces the same optimistic locking & `updated_by: "manual"` semantics as the Worker.
 */
export function createInMemoryBrainClient(
  initialRecords: BrainMemoryRecord[],
): BrainClient {
  const store = new Map<string, BrainMemoryRecord>();
  for (const rec of initialRecords) {
    store.set(rec.key, { ...rec, tags: [...rec.tags] });
  }

  return {
    async listMemories(tag?: string): Promise<BrainListResult> {
      const normalizedTag = tag ? normalizeBrainTag(tag) : null;
      const all = Array.from(store.values())
        .filter((rec) =>
          normalizedTag
            ? rec.tags.some((t) => t.toLowerCase() === normalizedTag)
            : true,
        )
        .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
        .map(({ content_md: _unused, ...summary }) => {
          void _unused;
          return { ...summary, tags: [...summary.tags] };
        });

      return {
        ok: true,
        configured: true,
        count: all.length,
        memories: all,
      };
    },

    async getMemory(key: string): Promise<BrainGetResult> {
      if (!isValidBrainMemoryKey(key)) {
        return {
          ok: false,
          configured: true,
          status: 400,
          error: "Key memori tidak valid.",
        };
      }
      const found = store.get(key);
      if (!found) {
        return {
          ok: false,
          configured: true,
          status: 404,
          error: "Memori tidak ditemukan.",
        };
      }
      return {
        ok: true,
        configured: true,
        memory: { ...found, tags: [...found.tags] },
      };
    },

    async updateMemory(
      key: string,
      payload: ValidatedBrainUpdatePayload,
    ): Promise<BrainPutResult> {
      if (!isValidBrainMemoryKey(key)) {
        return {
          ok: false,
          configured: true,
          status: 400,
          error: "Key memori tidak valid.",
        };
      }

      const existing = store.get(key) ?? null;
      if (
        payload.expected_version !== undefined &&
        (existing ? existing.version !== payload.expected_version : payload.expected_version !== 0)
      ) {
        return {
          ok: false,
          configured: true,
          conflict: true,
          status: 409,
          error:
            "Memori sudah diperbarui oleh sesi lain sebelum perubahan Anda disimpan.",
          current: existing ? { ...existing, tags: [...existing.tags] } : null,
        };
      }

      const next: BrainMemoryRecord = {
        key,
        title: payload.title,
        tags: [...payload.tags],
        content_md: payload.content_md,
        version: existing ? existing.version + 1 : 1,
        updated_by: "manual",
        updated_at: new Date().toISOString(),
      };
      store.set(key, next);

      return {
        ok: true,
        configured: true,
        created: !existing,
        memory: { ...next, tags: [...next.tags] },
      };
    },
  };
}

const LOCAL_MOCK_SEED: BrainMemoryRecord[] = [
  {
    key: "writing_style",
    title: "Editorial Voice & Writing Style",
    tags: ["editorial", "voice", "hirahmat-dev"],
    version: 4,
    updated_by: "gemini",
    updated_at: "2026-12-24T14:20:00.000Z",
    content_md: [
      "## Prinsip Suara Tulisan",
      "",
      "Suara tulisan `hirahmat.dev` tenang, langsung ke inti, dan berpijak pada sistem nyata yang benar-benar dibangun—tanpa jargon AI berlebihan.",
      "",
      "### Bahasa Indonesia",
      "",
      "- Gunakan kalimat yang mengalir natural seperti mengobrol dengan sesama engineer, bukan terjemahan kaku.",
      "- Hindari pola klise seperti *“bukan X, melainkan Y”* atau daftar tiga serangkai yang dipaksakan.",
      "- Tunjukkan trade-off nyata di balik keputusan teknis.",
      "",
      "> Craft terlihat dari apa yang sengaja disederhanakan, bukan dari seberapa banyak fitur yang ditumpuk.",
    ].join("\n"),
  },
  {
    key: "content_strategy",
    title: "Content Strategy & Editorial Pillars",
    tags: ["editorial", "strategy", "articles"],
    version: 3,
    updated_by: "agy",
    updated_at: "2026-12-23T09:15:00.000Z",
    content_md: [
      "## Pilar Konten Utama",
      "",
      "1. **Jurnal Proyek:** Catatan di balik layar sistem yang dikirim—arsitektur, kendala produksi, dan hasil terukur.",
      "2. **AI Orchestration:** Workflow multi-agen yang praktis dan dapat direproduksi oleh developer lain.",
      "3. **Frontend Craft:** Mikro-interaksi, aksesibilitas, dan disiplin layout yang menjaga pengalaman tetap tenang.",
    ].join("\n"),
  },
  {
    key: "profile_context",
    title: "Rahmat — Builder Context",
    tags: ["profile", "context"],
    version: 2,
    updated_by: "manual",
    updated_at: "2026-12-20T11:05:00.000Z",
    content_md: [
      "Frontend Engineer & AI Orchestrator.",
      "",
      "- Fokus utama: antarmuka web yang tenang, cepat, dan mudah dipelihara.",
      "- Batas privasi kerja: detail proyek pribadi boleh dibuka utuh; pekerjaan perusahaan/klien selalu dijaga di level peran & dampak umum.",
    ].join("\n"),
  },
];

let cachedLocalMockClient: BrainClient | null = null;

export function getDefaultBrainClient(env: BrainEnv = process.env): BrainClient {
  const { token } = getBrainApiConfig(env);
  if (!token && isLocalFsMode(env) && env.STUDIO_BRAIN_LOCAL_MOCK === "true") {
    if (!cachedLocalMockClient) {
      cachedLocalMockClient = createInMemoryBrainClient(LOCAL_MOCK_SEED);
    }
    return cachedLocalMockClient;
  }
  return createWorkerBrainClient({ env });
}
