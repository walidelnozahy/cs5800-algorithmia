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

export function isUnlocked(levelIds: string[], index: number): boolean {
  return index === 0 || getStars(levelIds[index - 1]) > 0;
}
