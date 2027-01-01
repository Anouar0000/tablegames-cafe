export const KUHHANDEL_ANIMALS = [
  { id: 'ROOSTER', name: 'Rooster', value: 10, emoji: '🐓', tier: 'low', copies: 4 },
  { id: 'GOOSE', name: 'Goose', value: 40, emoji: '🪿', tier: 'low', copies: 4 },
  { id: 'CAT', name: 'Cat', value: 90, emoji: '🐈', tier: 'low', copies: 4 },
  { id: 'DOG', name: 'Dog', value: 160, emoji: '🐕', tier: 'mid', copies: 4 },
  { id: 'SHEEP', name: 'Sheep', value: 250, emoji: '🐑', tier: 'mid', copies: 4 },
  { id: 'GOAT', name: 'Goat', value: 350, emoji: '🐐', tier: 'mid', copies: 4 },
  { id: 'DONKEY', name: 'Donkey', value: 500, emoji: '🫏', tier: 'donkey', copies: 4, isDonkey: true },
  { id: 'PIG', name: 'Pig', value: 650, emoji: '🐖', tier: 'high', copies: 4 },
  { id: 'COW', name: 'Cow', value: 800, emoji: '🐄', tier: 'high', copies: 4 },
  { id: 'HORSE', name: 'Horse', value: 1000, emoji: '🐎', tier: 'royal', copies: 4 },
];

export const ANIMAL_BY_ID = Object.fromEntries(KUHHANDEL_ANIMALS.map((a) => [a.id, a]));

export const DONKEY_BONUSES = [50, 100, 200, 500];

export const STARTING_MONEY_HAND = [0, 0, 10, 10, 10, 10, 50];

export function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((v) => v !== undefined && v !== null);
  return Object.values(val);
}

export function sortMoney(cards) {
  return [...cards].map(Number).sort((a, b) => a - b);
}

export function sumMoney(cards) {
  return normalizeList(cards).reduce((acc, v) => acc + Number(v || 0), 0);
}

export function getAnimalCount(animalsMap, uid, animalId) {
  return Number(animalsMap?.[uid]?.[animalId] || 0);
}

/**
 * Returns every valid Cow Trade (Kuhhandel) that `uid` can initiate right now.
 * Per official rules: both players must hold at least 1 of the same animal (and neither has all 4).
 * If both hold 2, the trade is automatically for 2 animals; otherwise for 1 animal.
 */
export function getValidTradesForPlayer(animalsMap, uid, playerOrder) {
  const trades = [];
  for (const animal of KUHHANDEL_ANIMALS) {
    const myCount = getAnimalCount(animalsMap, uid, animal.id);
    if (myCount < 1 || myCount >= 4) continue;
    for (const otherUid of playerOrder) {
      if (otherUid === uid) continue;
      const theirCount = getAnimalCount(animalsMap, otherUid, animal.id);
      if (theirCount < 1 || theirCount >= 4) continue;
      const stakeCount = myCount === 2 && theirCount === 2 ? 2 : 1;
      trades.push({
        animalId: animal.id,
        targetUid: otherUid,
        myCount,
        theirCount,
        stakeCount,
      });
    }
  }
  return trades;
}

export function hasAnyValidTrade(animalsMap, playerOrder) {
  for (const pid of playerOrder) {
    if (getValidTradesForPlayer(animalsMap, pid, playerOrder).length > 0) return true;
  }
  return false;
}

/**
 * 2nd Edition Scoring:
 * (Sum of values of completed 4-of-a-kind quartets) × (Number of completed quartets).
 * Money is worth 0 points at the end.
 */
export function computeKuhhandelScore(playerAnimals = {}) {
  const quartets = [];
  for (const animal of KUHHANDEL_ANIMALS) {
    if (Number(playerAnimals?.[animal.id] || 0) >= 4) {
      quartets.push(animal);
    }
  }
  const baseSum = quartets.reduce((s, a) => s + a.value, 0);
  const multiplier = quartets.length;
  return {
    quartets,
    baseSum,
    multiplier,
    total: baseSum * multiplier,
  };
}

/**
 * Picks a minimal-overpay subset of card indices from `hand` whose sum >= `targetBid`.
 * Prefers exact payment, then smallest overpay, then using lower bills (preserving big bills).
 */
export function autoSelectPaymentIndices(hand, targetBid) {
  const nums = normalizeList(hand).map((v, idx) => ({ v: Number(v), idx }));
  const nonZero = nums.filter((item) => item.v > 0);
  if (targetBid <= 0) return [];

  // Exact/minimal subset search via DP over sums (fast because values are multiples of 10)
  const units = nonZero.map((x) => ({ u: Math.round(x.v / 10), idx: x.idx }));
  const targetU = Math.ceil(targetBid / 10);

  let bestOverpay = Infinity;
  let bestIndices = null;

  // Map: sumUnits -> best list of indices (prefer fewer big cards, i.e., smaller max card or more small cards)
  let dp = new Map();
  dp.set(0, []);

  for (const item of units) {
    const next = new Map(dp);
    for (const [sumU, chosen] of dp.entries()) {
      const newSum = sumU + item.u;
      if (newSum >= targetU) {
        const overpay = newSum - targetU;
        if (
          overpay < bestOverpay ||
          (overpay === bestOverpay && (!bestIndices || chosen.length + 1 < bestIndices.length))
        ) {
          bestOverpay = overpay;
          bestIndices = [...chosen, item.idx];
        }
      } else {
        const existing = next.get(newSum);
        if (!existing || chosen.length + 1 < existing.length) {
          next.set(newSum, [...chosen, item.idx]);
        }
      }
    }
    dp = next;
  }

  return bestIndices ? bestIndices.sort((a, b) => a - b) : nonZero.map((x) => x.idx);
}
