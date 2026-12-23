import { ENGINE_VERSION, MatchRecord } from './types.ts';

const STORAGE_KEY = 'touchline_empire_m1_records_v1';
const MAX_RECORDS = 25;

export function loadMatchRecords(): MatchRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((r) => r && r.id && r.summary && r.recipe) as MatchRecord[];
  } catch {
    return [];
  }
}

export function saveMatchRecord(record: MatchRecord): MatchRecord[] {
  const existing = loadMatchRecords();
  const next = [record, ...existing.filter((r) => r.id !== record.id)].slice(0, MAX_RECORDS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Gracefully keep fewer records if storage quota is tight
    const trimmed = next.slice(0, 8);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      return next;
    }
    return trimmed;
  }
  return next;
}

export function deleteMatchRecord(id: string): MatchRecord[] {
  const next = loadMatchRecords().filter((r) => r.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error on delete
  }
  return next;
}

export function clearMatchRecords(): MatchRecord[] {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  return [];
}

export function isEngineVersionCompatible(version: string): boolean {
  return version === ENGINE_VERSION;
}

export function exportRecordAsJson(record: MatchRecord): void {
  const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `match-${record.recipe.matchSeed}-${record.summary.scoreHome}-${record.summary.scoreAway}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
