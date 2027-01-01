export const DOMINO_TARGET_SCORE = 100;

export function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((v) => v !== undefined && v !== null);
  return Object.values(val);
}

/**
 * Generates the standard 28 double-six domino tiles: { id: "a-b", a, b } with a <= b.
 */
export function buildDoubleSixSet() {
  const tiles = [];
  for (let a = 0; a <= 6; a += 1) {
    for (let b = a; b <= 6; b += 1) {
      tiles.push({ id: `${a}-${b}`, a, b });
    }
  }
  return tiles;
}

export function tilePipTotal(tile) {
  if (!tile) return 0;
  return Number(tile.a || 0) + Number(tile.b || 0);
}

export function handPipTotal(hand) {
  return normalizeList(hand).reduce((sum, t) => sum + tilePipTotal(t), 0);
}

/**
 * Returns { leftEnd, rightEnd } of the current board chain, or null if empty.
 * Each chain item is stored oriented left-to-right as { id, left, right, isDouble, playedBy }.
 */
export function getChainEnds(chain) {
  const list = normalizeList(chain);
  if (list.length === 0) return null;
  return {
    leftEnd: Number(list[0].left),
    rightEnd: Number(list[list.length - 1].right),
  };
}

/**
 * Returns which sides ('left' | 'right' | 'center') a tile can legally be played on.
 */
export function getPlayableSides(tile, chain) {
  if (!tile) return [];
  const ends = getChainEnds(chain);
  if (!ends) return ['center'];
  const { leftEnd, rightEnd } = ends;
  const sides = [];
  if (Number(tile.a) === leftEnd || Number(tile.b) === leftEnd) sides.push('left');
  if (Number(tile.a) === rightEnd || Number(tile.b) === rightEnd) sides.push('right');
  return sides;
}

export function canPlayTile(tile, chain) {
  return getPlayableSides(tile, chain).length > 0;
}

export function hasAnyPlayableTile(hand, chain) {
  return normalizeList(hand).some((t) => canPlayTile(t, chain));
}

/**
 * Orients a tile and places it onto 'left', 'right', or 'center' (when chain is empty).
 * Returns the new chain array or null if illegal.
 */
export function placeTileOnChain(tile, side, chain, playedBy) {
  const list = normalizeList(chain);
  const a = Number(tile.a);
  const b = Number(tile.b);
  const isDouble = a === b;

  if (list.length === 0) {
    return [{ id: tile.id, left: a, right: b, isDouble, playedBy }];
  }

  const { leftEnd, rightEnd } = getChainEnds(list);

  if (side === 'left') {
    if (b === leftEnd) {
      return [{ id: tile.id, left: a, right: b, isDouble, playedBy }, ...list];
    }
    if (a === leftEnd) {
      return [{ id: tile.id, left: b, right: a, isDouble, playedBy }, ...list];
    }
    return null;
  }

  if (side === 'right') {
    if (a === rightEnd) {
      return [...list, { id: tile.id, left: a, right: b, isDouble, playedBy }];
    }
    if (b === rightEnd) {
      return [...list, { id: tile.id, left: b, right: a, isDouble, playedBy }];
    }
    return null;
  }

  return null;
}

/**
 * Finds the classic Round 1 starter: player holding highest double (6-6 down to 0-0),
 * or highest pip-total tile if nobody holds a double.
 */
export function pickOpeningPlayer(playerOrder, hands) {
  let bestDouble = -1;
  let bestDoublePid = null;
  let bestSum = -1;
  let bestSumPid = playerOrder[0];

  for (const pid of playerOrder) {
    const hand = normalizeList(hands[pid]);
    for (const t of hand) {
      if (t.a === t.b && t.a > bestDouble) {
        bestDouble = t.a;
        bestDoublePid = pid;
      }
      const s = t.a + t.b;
      if (s > bestSum) {
        bestSum = s;
        bestSumPid = pid;
      }
    }
  }

  return bestDoublePid || bestSumPid || playerOrder[0];
}

/**
 * Automatic 2D Serpentine Domino Layout Engine!
 *
 * Coordinate units: 1 unit = 1 pip square (a normal tile is 2×1, a vertical tile/double is 1×2).
 * - Anchor tile (originIdx) stays fixed at (0, 0).
 * - Right branch snakes East → turns vertically DOWN (South) at +maxHalfX → snakes West ← turns DOWN again...
 * - Left branch snakes West ← turns vertically UP (North) at -maxHalfX → snakes East → turns UP again...
 * - Adjacent touching pips are ALWAYS oriented face-to-face in all 4 directions!
 * - Also computes exact (cx, cy) attachment coordinates for Left & Right drop-target ghosts!
 */
export function computeDominoSnakeLayout(chain, originIdx = 0, maxHalfX = 6.2) {
  const list = normalizeList(chain);
  if (list.length === 0) {
    return { items: [], leftGhost: null, rightGhost: null, minX: -2, maxX: 2, minY: -1, maxY: 1 };
  }

  const anchorIndex = Math.max(0, Math.min(list.length - 1, Number(originIdx) || 0));
  const items = new Array(list.length);
  const SEAM = 0.08; // crisp hairline gap between tiles
  const TURN_DY = 1.56; // vertical center offset for 90° corner turns (clears back-to-back doubles!)

  // 1. Place anchor tile at (0, 0)
  const anchor = list[anchorIndex];
  const anchorDouble = Boolean(anchor.isDouble || anchor.left === anchor.right);
  items[anchorIndex] = {
    tile: anchor,
    index: anchorIndex,
    cx: 0,
    cy: 0,
    orientation: anchorDouble ? 'vertical' : 'horizontal',
    firstPip: Number(anchor.left),
    secondPip: Number(anchor.right),
    w: anchorDouble ? 1 : 2,
    h: anchorDouble ? 2 : 1,
  };

  // Helper to place a branch step-by-step
  // For Right branch: stepDir starts 'E', turnVertical = +1 (DOWN / South), innerPip = tile.left, outerPip = tile.right
  // For Left branch:  stepDir starts 'W', turnVertical = -1 (UP / North),   innerPip = tile.right, outerPip = tile.left
  const layoutBranch = (indices, startX, startDir, turnSign, isLeftBranch) => {
    let x = startX;
    let y = 0;
    let dir = startDir; // 'E' or 'W'

    for (const idx of indices) {
      const tile = list[idx];
      const isDouble = Boolean(tile.isDouble || tile.left === tile.right);
      const innerPip = isLeftBranch ? Number(tile.right) : Number(tile.left);
      const outerPip = isLeftBranch ? Number(tile.left) : Number(tile.right);
      const span = isDouble ? 1 : 2;

      const fitsEast = dir === 'E' && x + SEAM + span <= maxHalfX;
      const fitsWest = dir === 'W' && x - SEAM - span >= -maxHalfX;

      if (fitsEast) {
        const cx = x + SEAM + span / 2;
        items[idx] = {
          tile,
          index: idx,
          cx,
          cy: y,
          orientation: isDouble ? 'vertical' : 'horizontal',
          firstPip: innerPip, // West (touching previous)
          secondPip: outerPip, // East (new open end)
          w: isDouble ? 1 : 2,
          h: isDouble ? 2 : 1,
        };
        x = cx + span / 2;
      } else if (fitsWest) {
        const cx = x - SEAM - span / 2;
        items[idx] = {
          tile,
          index: idx,
          cx,
          cy: y,
          orientation: isDouble ? 'vertical' : 'horizontal',
          firstPip: outerPip, // West (new open end)
          secondPip: innerPip, // East (touching previous)
          w: isDouble ? 1 : 2,
          h: isDouble ? 2 : 1,
        };
        x = cx - span / 2;
      } else {
        // Automatic 90-degree vertical corner turn (UP for left branch, DOWN for right branch!)
        const cx = dir === 'E' ? x - 0.5 : x + 0.5;
        const cy = y + turnSign * TURN_DY;
        // Vertical tile: firstPip is TOP, secondPip is BOTTOM
        const topPip = turnSign > 0 ? innerPip : outerPip;
        const bottomPip = turnSign > 0 ? outerPip : innerPip;

        items[idx] = {
          tile,
          index: idx,
          cx,
          cy,
          orientation: 'vertical',
          firstPip: topPip,
          secondPip: bottomPip,
          w: 1,
          h: 2,
        };

        // Flip horizontal direction for the next row!
        if (dir === 'E') {
          dir = 'W';
          x = cx - 0.5;
        } else {
          dir = 'E';
          x = cx + 0.5;
        }
        y = cy + turnSign * 0.5;
      }
    }

    // Compute exact ghost drop spot attached to this branch's open tip
    const fitsMoreEast = dir === 'E' && x + SEAM + 1.5 <= maxHalfX + 0.6;
    const fitsMoreWest = dir === 'W' && x - SEAM - 1.5 >= -(maxHalfX + 0.6);
    if (fitsMoreEast) {
      return { cx: x + SEAM + 0.9, cy: y, w: 1.8, h: 1 };
    }
    if (fitsMoreWest) {
      return { cx: x - SEAM - 0.9, cy: y, w: 1.8, h: 1 };
    }
    // Ghost sits cleanly on the upcoming vertical turn!
    const gcx = dir === 'E' ? x - 0.5 : x + 0.5;
    const gcy = y + turnSign * TURN_DY;
    return { cx: gcx, cy: gcy, w: 1.2, h: 1.8 };
  };

  const rightIndices = [];
  for (let i = anchorIndex + 1; i < list.length; i += 1) rightIndices.push(i);
  const leftIndices = [];
  for (let i = anchorIndex - 1; i >= 0; i -= 1) leftIndices.push(i);

  const rightGhost = layoutBranch(
    rightIndices,
    anchorDouble ? 0.5 : 1,
    'E',
    +1, // Turns DOWN on the right side
    false
  );
  const leftGhost = layoutBranch(
    leftIndices,
    anchorDouble ? -0.5 : -1,
    'W',
    -1, // Turns UP on the left side
    true
  );

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const includeBox = (cx, cy, w, h) => {
    minX = Math.min(minX, cx - w / 2);
    maxX = Math.max(maxX, cx + w / 2);
    minY = Math.min(minY, cy - h / 2);
    maxY = Math.max(maxY, cy + h / 2);
  };

  for (const it of items) {
    if (it) includeBox(it.cx, it.cy, it.w, it.h);
  }
  if (leftGhost) includeBox(leftGhost.cx, leftGhost.cy, leftGhost.w, leftGhost.h);
  if (rightGhost) includeBox(rightGhost.cx, rightGhost.cy, rightGhost.w, rightGhost.h);

  return {
    items: items.filter(Boolean),
    leftGhost,
    rightGhost,
    minX,
    maxX,
    minY,
    maxY,
  };
}
