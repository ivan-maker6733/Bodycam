import { DEFAULT_LOADOUT } from './rules';
import { OperatorLoadout } from './types';

const LOADOUT_STORAGE_KEY = 'bodycam_ew_loadout_v1';
const STATS_STORAGE_KEY = 'bodycam_ew_stats_v1';
const MUTE_STORAGE_KEY = 'bodycam_ew_muted_v1';

export interface CareerStats {
  bestWave: number;
  bestKills: number;
  totalKills: number;
  matchesPlayed: number;
}

export const DEFAULT_CAREER_STATS: CareerStats = {
  bestWave: 0,
  bestKills: 0,
  totalKills: 0,
  matchesPlayed: 0,
};

function safeGetStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access restrictions on private/file contexts
  }
  return null;
}

export function loadSavedLoadout(): OperatorLoadout {
  const storage = safeGetStorage();
  if (!storage) return structuredClone(DEFAULT_LOADOUT);
  try {
    const raw = storage.getItem(LOADOUT_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_LOADOUT);
    const parsed = JSON.parse(raw) as Partial<OperatorLoadout>;
    return {
      ...DEFAULT_LOADOUT,
      ...parsed,
      weapons: {
        m4a1: { ...DEFAULT_LOADOUT.weapons.m4a1, ...(parsed.weapons?.m4a1 ?? {}) },
        glock17: { ...DEFAULT_LOADOUT.weapons.glock17, ...(parsed.weapons?.glock17 ?? {}) },
      },
    };
  } catch {
    return structuredClone(DEFAULT_LOADOUT);
  }
}

export function saveLoadout(loadout: OperatorLoadout): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(LOADOUT_STORAGE_KEY, JSON.stringify(loadout));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

export function loadAudioMuted(): boolean {
  const storage = safeGetStorage();
  if (!storage) return false;
  try {
    return storage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveAudioMuted(muted: boolean): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

export function loadCareerStats(): CareerStats {
  const storage = safeGetStorage();
  if (!storage) return { ...DEFAULT_CAREER_STATS };
  try {
    const raw = storage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CAREER_STATS };
    const parsed = JSON.parse(raw) as Partial<CareerStats>;
    return {
      bestWave: Math.max(0, Number(parsed.bestWave) || 0),
      bestKills: Math.max(0, Number(parsed.bestKills) || 0),
      totalKills: Math.max(0, Number(parsed.totalKills) || 0),
      matchesPlayed: Math.max(0, Number(parsed.matchesPlayed) || 0),
    };
  } catch {
    return { ...DEFAULT_CAREER_STATS };
  }
}

export function recordMatchStats(
  waveReached: number,
  killsThisMatch: number,
  isNewKill: boolean,
  isMatchStart: boolean,
): CareerStats {
  const current = loadCareerStats();
  const next: CareerStats = {
    bestWave: Math.max(current.bestWave, waveReached),
    bestKills: Math.max(current.bestKills, killsThisMatch),
    totalKills: current.totalKills + (isNewKill ? 1 : 0),
    matchesPlayed: current.matchesPlayed + (isMatchStart ? 1 : 0),
  };
  const storage = safeGetStorage();
  if (storage) {
    try {
      storage.setItem(STATS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota/private-mode storage errors
    }
  }
  return next;
}
