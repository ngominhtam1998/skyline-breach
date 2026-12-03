/**
 * SKYLINE BREACH — Persistent Local Booth Kiosk Leaderboard & Event Staff Export/Import.
 * Pure ES module (works identically in browser localStorage and Node unit tests).
 */

const STORAGE_KEY = "skyline_breach_booth_lb_v1";

export const DEFAULT_BENCHMARK_ENTRIES = [
  { tag: "C9Z", score: 17420, accuracyPct: 91, grade: "S+", bestClutchMs: 42, date: "BENCHMARK" },
  { tag: "JBA", score: 14180, accuracyPct: 86, grade: "S", bestClutchMs: 68, date: "BENCHMARK" },
  { tag: "STR", score: 11250, accuracyPct: 81, grade: "A", bestClutchMs: 95, date: "BENCHMARK" },
  { tag: "K9X", score: 8940, accuracyPct: 77, grade: "A", bestClutchMs: 118, date: "BENCHMARK" },
  { tag: "VCT", score: 6320, accuracyPct: 72, grade: "B", bestClutchMs: 164, date: "BENCHMARK" },
];

export function sanitizeTag(raw) {
  const cleaned = String(raw || "C9F")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 3);
  return cleaned.length > 0 ? cleaned.padEnd(3, "9") : "C9F";
}

export class BoothLeaderboard {
  constructor(storage = null) {
    this.storage = storage;
    this.entries = structuredClone(DEFAULT_BENCHMARK_ENTRIES);
    this.load();
  }

  load() {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        this.entries = parsed;
      }
    } catch {
      this.entries = structuredClone(DEFAULT_BENCHMARK_ENTRIES);
    }
  }

  save() {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.entries));
    } catch {
      // Ignore private browsing / storage quota errors.
    }
  }

  recordRun(tagRaw, summary) {
    const entry = {
      tag: sanitizeTag(tagRaw),
      score: Math.round(Number(summary.score) || 0),
      accuracyPct: Math.round(Number(summary.accuracyPct) || 0),
      grade: summary.rank?.grade || "C",
      bestClutchMs: summary.bestClutchMs ?? null,
      date: new Date().toISOString().slice(0, 16).replace("T", " "),
      isLiveFan: true,
    };
    this.entries.push(entry);
    this.entries.sort((a, b) => b.score - a.score || b.accuracyPct - a.accuracyPct);
    this.entries = this.entries.slice(0, 15);
    const rankPosition = this.entries.indexOf(entry) + 1;
    this.save();
    return { entry, rankPosition };
  }

  top(limit = 5) {
    return this.entries.slice(0, limit);
  }

  exportJson() {
    return JSON.stringify({ schema: "skyline-breach-booth-leaderboard/v1", exportedAt: new Date().toISOString(), entries: this.entries }, null, 2);
  }

  resetBooth(keepBenchmarks = true) {
    this.entries = keepBenchmarks ? structuredClone(DEFAULT_BENCHMARK_ENTRIES) : [];
    this.save();
  }
}
