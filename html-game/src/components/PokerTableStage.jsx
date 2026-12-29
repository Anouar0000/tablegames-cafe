import React from 'react';

/**
 * Texas Hold'em seat coordinates (percentage of the outer arena box)
 * Seat 0 is always Bottom-Center (6 o'clock = You), proceeding clockwise around the oval rail.
 */
const HOLDEM_SEAT_LAYOUTS = {
  1: [{ x: 50, y: 94, pos: 'bottom' }],
  2: [
    { x: 50, y: 95, pos: 'bottom' },
    { x: 50, y: 5, pos: 'top' },
  ],
  3: [
    { x: 50, y: 95, pos: 'bottom' },
    { x: 18, y: 12, pos: 'top-left' },
    { x: 82, y: 12, pos: 'top-right' },
  ],
  4: [
    { x: 50, y: 95, pos: 'bottom' },
    { x: 7, y: 50, pos: 'left' },
    { x: 50, y: 5, pos: 'top' },
    { x: 93, y: 50, pos: 'right' },
  ],
  5: [
    { x: 50, y: 95, pos: 'bottom' },
    { x: 9, y: 66, pos: 'left' },
    { x: 22, y: 10, pos: 'top-left' },
    { x: 78, y: 10, pos: 'top-right' },
    { x: 91, y: 66, pos: 'right' },
  ],
  6: [
    { x: 50, y: 95, pos: 'bottom' },
    { x: 9, y: 72, pos: 'left' },
    { x: 11, y: 21, pos: 'top-left' },
    { x: 50, y: 5, pos: 'top' },
    { x: 89, y: 21, pos: 'top-right' },
    { x: 91, y: 72, pos: 'right' },
  ],
  7: [
    { x: 50, y: 95, pos: 'bottom' },
    { x: 13, y: 80, pos: 'bottom-left' },
    { x: 6, y: 39, pos: 'left' },
    { x: 26, y: 7, pos: 'top-left' },
    { x: 74, y: 7, pos: 'top-right' },
    { x: 94, y: 39, pos: 'right' },
    { x: 87, y: 80, pos: 'bottom-right' },
  ],
  8: [
    { x: 50, y: 95, pos: 'bottom' },
    { x: 17, y: 85, pos: 'bottom-left' },
    { x: 6, y: 50, pos: 'left' },
    { x: 17, y: 14, pos: 'top-left' },
    { x: 50, y: 4, pos: 'top' },
    { x: 83, y: 14, pos: 'top-right' },
    { x: 94, y: 50, pos: 'right' },
    { x: 83, y: 85, pos: 'bottom-right' },
  ],
};

function getSeatCoords(total, index) {
  const clamped = Math.max(1, Math.min(8, total));
  const layout = HOLDEM_SEAT_LAYOUTS[clamped] || HOLDEM_SEAT_LAYOUTS[8];
  return layout[index] || layout[layout.length - 1];
}

/**
 * Reusable Hold'em-style green felt oval poker table with players seated around the rail.
 * Rotates seats so `anchorUid` (the current player) always sits at the bottom (6 o'clock).
 */
export function PokerTableStage({
  playerOrder = [],
  anchorUid = '',
  renderSeat,
  railLabel = '',
  className = '',
  children,
}) {
  const ordered = React.useMemo(() => {
    if (!playerOrder.length) return [];
    const anchorIdx = anchorUid ? playerOrder.indexOf(anchorUid) : -1;
    if (anchorIdx <= 0) return playerOrder;
    return [...playerOrder.slice(anchorIdx), ...playerOrder.slice(0, anchorIdx)];
  }, [playerOrder, anchorUid]);

  const total = ordered.length;
  const isCrowded = total >= 5;

  return (
    <div
      className={`poker-table-arena ${isCrowded ? 'is-crowded' : ''} is-count-${Math.min(
        8,
        Math.max(2, total)
      )} ${className}`}
    >
      {/* Carved Wood Rail + Lush Green Felt Oval */}
      <div className="poker-table-oval" aria-hidden="true">
        <div className="poker-table-wood-rail">
          <div className="poker-table-brass-lip">
            <div className="poker-table-felt">
              <div className="poker-table-felt-ring" />
              {railLabel && <span className="poker-felt-watermark">{railLabel}</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Center Felt Play Area (Decks, Discard, Popups, Table Pile) */}
      <div className="poker-table-center">{children}</div>

      {/* Player Seats Arranged Around the Rail */}
      <div className="poker-seats-layer">
        {ordered.map((pid, idx) => {
          const coord = getSeatCoords(total, idx);
          const isAnchor = Boolean(anchorUid && pid === anchorUid);
          const origIdx = Math.max(0, playerOrder.indexOf(pid));
          return (
            <div
              key={pid}
              className={`poker-seat-anchor pos-${coord.pos} ${isAnchor ? 'is-anchor-me' : ''}`}
              style={{ '--seat-x': `${coord.x}%`, '--seat-y': `${coord.y}%` }}
            >
              {renderSeat(pid, {
                seatIndex: idx,
                origIdx,
                totalSeats: total,
                isAnchor,
                pos: coord.pos,
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
