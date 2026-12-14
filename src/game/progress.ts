const KEY = 'algorithmia.progress.v1';

type Progress = Record<string, number>;

function load(): Progress {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Progress;
  } catch {
    return {};
  }
}

export function getStars(levelId: string): number {
  return load()[levelId] ?? 0;
}

/** Keeps the best result. */
export function saveStars(levelId: string, stars: number) {
  const p = load();
  p[levelId] = Math.max(p[levelId] ?? 0, stars);
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // storage unavailable (private mode): progress just won't persist
  }
}

/**
 * While we're playtesting, every level is open. Set to true to make players
 * finish each level before the next one unlocks.
 */
export const REQUIRE_PREVIOUS_LEVEL = false;

export function isUnlocked(levelIds: string[], index: number): boolean {
  if (!REQUIRE_PREVIOUS_LEVEL) return true;
  return index === 0 || getStars(levelIds[index - 1]) > 0;
}
