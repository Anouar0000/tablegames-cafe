import { shuffleArray } from '../data/morePacks';

const PREFIX = 'tg_recent_';

function readRecent(bucketKey) {
  try {
    const raw = sessionStorage.getItem(PREFIX + bucketKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRecent(bucketKey, keys, maxKeep) {
  try {
    sessionStorage.setItem(PREFIX + bucketKey, JSON.stringify(keys.slice(-maxKeep)));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Picks `count` freshly shuffled items from `pool`, strongly preferring items
 * not recently seen in this browser session (while still allowing repeats once
 * the fresh items cycle through).
 */
export function pickFreshBatch(pool, count, keyFn, bucketKey, extraExclude = []) {
  if (!Array.isArray(pool) || pool.length === 0) return [];
  const recent = readRecent(bucketKey);
  const recentSet = new Set([...recent, ...extraExclude.map(String)]);

  const fresh = shuffleArray(pool.filter((item) => !recentSet.has(String(keyFn(item)))));
  const older = shuffleArray(pool.filter((item) => recentSet.has(String(keyFn(item)))));
  const chosen = [...fresh, ...older].slice(0, count);

  const chosenKeys = chosen.map((item) => String(keyFn(item)));
  const maxKeep = Math.max(count, Math.floor(pool.length * 0.65));
  const nextRecent = [...recent.filter((k) => !chosenKeys.includes(k)), ...chosenKeys];
  writeRecent(bucketKey, nextRecent, maxKeep);

  return shuffleArray(chosen);
}

export function pickFreshOne(pool, keyFn, bucketKey, extraExclude = []) {
  return pickFreshBatch(pool, 1, keyFn, bucketKey, extraExclude)[0] || pool[0];
}
