/**
 * Deterministic snapshot serialization for dirty-state detection across Studio editors.
 * Normalizes object key order and undefined properties so semantically identical states
 * never trigger false unsaved-change indicators.
 */

function normalizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.replace(/\r\n/g, "\n");
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    return value.map((item) => normalizeValue(item));
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const normalized: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const entry = record[key];
      if (entry === undefined) continue;
      normalized[key] = normalizeValue(entry);
    }
    return normalized;
  }
  return String(value);
}

export function serializeStudioSnapshot(value: unknown): string {
  return JSON.stringify(normalizeValue(value));
}

export function isStudioSnapshotDirty(
  baselineSnapshot: string | null,
  currentValue: unknown,
): boolean {
  if (baselineSnapshot === null) return false;
  return serializeStudioSnapshot(currentValue) !== baselineSnapshot;
}
