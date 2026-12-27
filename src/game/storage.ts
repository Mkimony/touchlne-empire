import { cloneTactic, getEffectiveSlots, getShapeSummary } from '../engine/roles.ts';
import type { FormationId, TeamTactic } from '../engine/types.ts';
import { normalizeCareer } from './careerEngine.ts';
import type { CareerState } from './types.ts';

const CAREER_KEY = 'touchline-empire:career-v1';
const SAVE_SLOT_PREFIX = 'touchline-empire:save-slot-v1:';
const SAVE_SLOT_META_PREFIX = 'touchline-empire:save-meta-v1:';
const SAVED_TACTICS_KEY = 'touchline-empire:saved-tactics-v1';

export const MAX_SAVE_SLOTS = 3;

export interface SaveSlotMeta {
  slot: number;
  label: string;
  savedAt: string;
  clubId: string;
  clubName: string;
  clubShortName: string;
  primaryColor: string;
  secondaryColor: string;
  managerName: string;
  season: number;
  week: number;
  totalWeeks: number;
  cash: number;
}

export interface SavedTactic {
  id: string;
  name: string;
  savedAt: string;
  formation: FormationId;
  shape: string;
  tactic: TeamTactic;
}

export function loadCareer(): CareerState | null {
  try {
    const raw = localStorage.getItem(CAREER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CareerState;
    if (!parsed || !parsed.userClubId || !parsed.clubs || !parsed.fixtures) return null;
    return normalizeCareer(parsed);
  } catch {
    return null;
  }
}

export function saveCareer(state: CareerState): void {
  try {
    localStorage.setItem(CAREER_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearCareer(): void {
  try {
    localStorage.removeItem(CAREER_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function listSaveSlots(): Array<SaveSlotMeta | null> {
  const slots: Array<SaveSlotMeta | null> = [];
  for (let s = 1; s <= MAX_SAVE_SLOTS; s++) {
    try {
      const raw = localStorage.getItem(`${SAVE_SLOT_META_PREFIX}${s}`);
      if (!raw) {
        slots.push(null);
        continue;
      }
      const parsed = JSON.parse(raw) as SaveSlotMeta;
      slots.push(parsed && parsed.clubId ? parsed : null);
    } catch {
      slots.push(null);
    }
  }
  return slots;
}

export function saveCareerToSlot(
  slot: number,
  state: CareerState,
  customLabel?: string
): SaveSlotMeta | null {
  if (slot < 1 || slot > MAX_SAVE_SLOTS) return null;
  const club = state.clubs[state.userClubId];
  if (!club) return null;

  const nowIso = new Date().toISOString();
  const meta: SaveSlotMeta = {
    slot,
    label: (customLabel ?? '').trim() || `${club.name} — S${state.season} W${Math.min(state.currentWeek, state.totalWeeks)}`,
    savedAt: nowIso,
    clubId: club.id,
    clubName: club.name,
    clubShortName: club.shortName,
    primaryColor: club.primaryColor,
    secondaryColor: club.secondaryColor,
    managerName: state.managerName,
    season: state.season,
    week: Math.min(state.currentWeek, state.totalWeeks),
    totalWeeks: state.totalWeeks,
    cash: club.cash,
  };

  try {
    const stamped: CareerState = { ...state, lastUpdatedAt: nowIso };
    localStorage.setItem(`${SAVE_SLOT_PREFIX}${slot}`, JSON.stringify(stamped));
    localStorage.setItem(`${SAVE_SLOT_META_PREFIX}${slot}`, JSON.stringify(meta));
    // Also keep auto-save in sync
    localStorage.setItem(CAREER_KEY, JSON.stringify(stamped));
    return meta;
  } catch {
    return null;
  }
}

export function loadCareerFromSlot(slot: number): CareerState | null {
  if (slot < 1 || slot > MAX_SAVE_SLOTS) return null;
  try {
    const raw = localStorage.getItem(`${SAVE_SLOT_PREFIX}${slot}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CareerState;
    if (!parsed || !parsed.userClubId || !parsed.clubs || !parsed.fixtures) return null;
    const normalized = normalizeCareer(parsed);
    saveCareer(normalized);
    return normalized;
  } catch {
    return null;
  }
}

export function deleteSaveSlot(slot: number): void {
  if (slot < 1 || slot > MAX_SAVE_SLOTS) return;
  try {
    localStorage.removeItem(`${SAVE_SLOT_PREFIX}${slot}`);
    localStorage.removeItem(`${SAVE_SLOT_META_PREFIX}${slot}`);
  } catch {
    // Ignore storage errors
  }
}

export function listSavedTactics(): SavedTactic[] {
  try {
    const raw = localStorage.getItem(SAVED_TACTICS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedTactic[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && item.id && item.name && item.tactic);
  } catch {
    return [];
  }
}

export function saveTacticToLibrary(name: string, tactic: TeamTactic): SavedTactic[] {
  const cleanName = name.trim();
  if (!cleanName) return listSavedTactics();
  const cloned = cloneTactic(tactic);
  const shape = getShapeSummary(getEffectiveSlots(cloned));
  const entry: SavedTactic = {
    id: `tac-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: cleanName,
    savedAt: new Date().toISOString(),
    formation: cloned.formation,
    shape,
    tactic: cloned,
  };
  const existing = listSavedTactics().filter(
    (t) => t.name.toLowerCase() !== cleanName.toLowerCase()
  );
  const next = [entry, ...existing].slice(0, 20);
  try {
    localStorage.setItem(SAVED_TACTICS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteSavedTactic(id: string): SavedTactic[] {
  const next = listSavedTactics().filter((t) => t.id !== id);
  try {
    localStorage.setItem(SAVED_TACTICS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
