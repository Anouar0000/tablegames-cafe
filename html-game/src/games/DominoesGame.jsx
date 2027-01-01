import React, { useEffect, useMemo, useRef, useState } from 'react';
import { shuffleArray } from '../data/morePacks';
import { promoteSpectators, updateRoomPublic } from '../lib/roomStore';
import { PokerTableStage } from '../components/PokerTableStage';
import { PlayerAvatar } from '../components/PlayerAvatar';
import {
  DOMINO_TARGET_SCORE,
  buildDoubleSixSet,
  canPlayTile,
  computeDominoSnakeLayout,
  getChainEnds,
  getPlayableSides,
  handPipTotal,
  hasAnyPlayableTile,
  normalizeList,
  pickOpeningPlayer,
  placeTileOnChain,
} from '../data/dominoesMeta';
import { playCardFlip, playDefuse, playNope, playVictory } from '../lib/soundFx';

// 3×3 pip layout coordinates (indices 0..8) for standard domino faces 0..6
const PIP_PATTERNS = {
  0: [],
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function PipHalf({ value }) {
  const dots = PIP_PATTERNS[Number(value) || 0] || [];
  return (
    <span className={`dom-half is-pip-${value}`}>
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((cell) => (
        <span
          key={cell}
          className={`dom-pip-slot ${dots.includes(cell) ? 'has-pip' : ''}`}
        />
      ))}
    </span>
  );
}

export function DominoTile({
  left,
  right,
  orientation = 'horizontal',
  playable = false,
  selected = false,
  dimmed = false,
  mini = false,
  highlight = false,
  onClick = null,
  style = undefined,
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick || undefined}
      style={style}
      className={[
        'dom-tile',
        orientation === 'vertical' ? 'is-vertical' : 'is-horizontal',
        playable ? 'is-playable' : '',
        selected ? 'is-selected' : '',
        dimmed ? 'is-dimmed' : '',
        mini ? 'is-mini' : '',
        highlight ? 'is-latest' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={`Domino ${left} - ${right}`}
    >
      <PipHalf value={left} />
      <span className="dom-divider" aria-hidden="true" />
      <PipHalf value={right} />
    </Tag>
  );
}

/**
 * Full-table 2D Automatic Serpentine Domino Board.
 * Uses the entire green felt surface, automatically turning UP on the left edge
 * and DOWN on the right edge with mathematically aligned pip faces.
 */
export function DominoSnakeBoard({
  chain,
  originIdx = 0,
  lastPlayedId = null,
  selectedTile = null,
  selectedSides = [],
  ends = null,
  onPlaySide = null,
  emptyMessage = 'Waiting for first tile…',
}) {
  const wrapRef = useRef(null);
  const [boxSize, setBoxSize] = useState({ width: 760, height: 320 });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setBoxSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Adapt horizontal run width to the actual table size so tiles fill the wide green felt nicely!
  const maxHalfX = boxSize.width < 460 ? 3.8 : boxSize.width < 660 ? 5.2 : 6.6;

  const layout = useMemo(
    () => computeDominoSnakeLayout(chain, originIdx, maxHalfX),
    [chain, originIdx, maxHalfX]
  );

  // Compute optimal unit pixel size `U` so the entire snake + drop ghosts fit with generous clarity
  const spanX = Math.max(4, layout.maxX - layout.minX + 0.8);
  const spanY = Math.max(3, layout.maxY - layout.minY + 0.8);
  const padX = 24;
  const padY = 18;
  const availW = Math.max(220, boxSize.width - padX);
  const availH = Math.max(180, boxSize.height - padY);
  const unitPx = Math.max(
    18,
    Math.min(34, Math.floor(Math.min(availW / spanX, availH / spanY)))
  );

  const midX = (layout.minX + layout.maxX) / 2;
  const midY = (layout.minY + layout.maxY) / 2;

  const showLeftDrop = Boolean(
    onPlaySide && selectedTile && selectedSides.includes('left') && layout.leftGhost
  );
  const showRightDrop = Boolean(
    onPlaySide && selectedTile && selectedSides.includes('right') && layout.rightGhost
  );

  return (
    <div
      className="dom-snake-canvas"
      ref={wrapRef}
      style={{ '--dom-u': `${unitPx}px` }}
    >
      {chain.length === 0 ? (
        <div className="dom-empty-felt">{emptyMessage}</div>
      ) : (
        <div className="dom-snake-stage">
          {layout.items.map((item) => {
            const leftPx = (item.cx - midX) * unitPx;
            const topPx = (item.cy - midY) * unitPx;
            return (
              <div
                key={`${item.tile.id}-${item.index}`}
                className="dom-snake-node"
                style={{
                  transform: `translate(${leftPx}px, ${topPx}px) translate(-50%, -50%)`,
                }}
              >
                <DominoTile
                  left={item.firstPip}
                  right={item.secondPip}
                  orientation={item.orientation}
                  highlight={item.tile.id === lastPlayedId}
                />
              </div>
            );
          })}

          {showLeftDrop && (
            <button
              type="button"
              className="dom-snake-ghost is-left"
              style={{
                transform: `translate(${(layout.leftGhost.cx - midX) * unitPx}px, ${
                  (layout.leftGhost.cy - midY) * unitPx
                }px) translate(-50%, -50%)`,
              }}
              onClick={() => onPlaySide(selectedTile, 'left')}
              title={`Place [${selectedTile.a}|${selectedTile.b}] on the Left (${ends?.leftEnd})`}
            >
              <span>◀ {ends?.leftEnd}</span>
            </button>
          )}

          {showRightDrop && (
            <button
              type="button"
              className="dom-snake-ghost is-right"
              style={{
                transform: `translate(${(layout.rightGhost.cx - midX) * unitPx}px, ${
                  (layout.rightGhost.cy - midY) * unitPx
                }px) translate(-50%, -50%)`,
              }}
              onClick={() => onPlaySide(selectedTile, 'right')}
              title={`Place [${selectedTile.a}|${selectedTile.b}] on the Right (${ends?.rightEnd})`}
            >
              <span>{ends?.rightEnd} ▶</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function dealDominoRound(playerOrder, scores, roundNumber, forcedStarter = null) {
  const deck = shuffleArray(buildDoubleSixSet());
  const hands = {};
  const nextScores = {};
  const tilesPerPlayer = 7;

  for (const pid of playerOrder) {
    hands[pid] = deck.splice(0, tilesPerPlayer);
    nextScores[pid] = Number(scores?.[pid] || 0);
  }

  const starter =
    forcedStarter && playerOrder.includes(forcedStarter)
      ? forcedStarter
      : pickOpeningPlayer(playerOrder, hands);

  return {
    type: 'dominoes',
    round: roundNumber,
    phase: 'playing',
    targetScore: DOMINO_TARGET_SCORE,
    turnUid: starter,
    scores: nextScores,
    hands,
    boneyard: deck,
    chain: [],
    originIdx: 0,
    lastPlayedId: null,
    consecutivePasses: 0,
    roundWinnerId: null,
    roundPoints: 0,
    roundReason: '',
    matchWinnerId: null,
    log: [
      `Round ${roundNumber} dealt (${tilesPerPlayer} tiles each, ${deck.length} in boneyard).`,
    ],
  };
}

export function createInitialDominoesState(playerOrder) {
  const scores = {};
  for (const pid of playerOrder) scores[pid] = 0;
  return dealDominoRound(playerOrder, scores, 1, null);
}

function getNextClockwise(order, afterUid) {
  const idx = Math.max(0, order.indexOf(afterUid));
  return order[(idx + 1) % order.length];
}

export function DominoesGame({ room, uid, onExitToLobby, onActivity }) {
  const game = room.game;
  const [selectedTileId, setSelectedTileId] = useState(null);
  const [showRules, setShowRules] = useState(false);

  const playerOrder = room.playerOrder || [];
  const nameOf = (pid) => room.players?.[pid]?.name || 'Player';
  const myHand = normalizeList(game.hands?.[uid]);
  const boneyard = normalizeList(game.boneyard);
  const chain = normalizeList(game.chain);
  const log = normalizeList(game.log);
  const ends = getChainEnds(chain);
  const targetScore = game.targetScore || DOMINO_TARGET_SCORE;
  const originIdx =
    typeof game.originIdx === 'number' ? game.originIdx : Math.floor(chain.length / 2);

  const isMyTurn = game.phase === 'playing' && game.turnUid === uid;
  const iHavePlayable = useMemo(() => hasAnyPlayableTile(myHand, chain), [myHand, chain]);

  const selectedTile = useMemo(
    () => myHand.find((t) => t.id === selectedTileId) || null,
    [myHand, selectedTileId]
  );
  const selectedSides = useMemo(
    () => (selectedTile ? getPlayableSides(selectedTile, chain) : []),
    [selectedTile, chain]
  );

  // Clear tile selection when turn/phase/board changes
  useEffect(() => {
    setSelectedTileId(null);
  }, [game.turnUid, game.phase, chain.length]);

  const prevChainLenRef = useRef(chain.length);
  const prevPhaseRef = useRef(game.phase);

  useEffect(() => {
    if (chain.length > prevChainLenRef.current) {
      playCardFlip();
    }
    prevChainLenRef.current = chain.length;
  }, [chain.length]);

  useEffect(() => {
    if (game.phase !== prevPhaseRef.current) {
      if (game.phase === 'finished') playVictory();
      else if (game.phase === 'round_end') playDefuse();
      prevPhaseRef.current = game.phase;
    }
  }, [game.phase]);

  // Live presence status
  useEffect(() => {
    if (!onActivity) return;
    if (game.phase === 'finished') {
      onActivity(game.matchWinnerId === uid ? '🏆 Domino Champion!' : 'Match finished');
      return;
    }
    if (game.phase === 'round_end') {
      onActivity(`Round ${game.round} complete`);
      return;
    }
    if (isMyTurn) {
      onActivity(
        iHavePlayable
          ? 'Choosing a domino to play…'
          : boneyard.length > 0
          ? 'Drawing from boneyard…'
          : 'No match — passing…'
      );
    } else {
      onActivity(`Waiting for ${nameOf(game.turnUid)}…`);
    }
  }, [
    onActivity,
    game.phase,
    game.round,
    game.matchWinnerId,
    game.turnUid,
    isMyTurn,
    iHavePlayable,
    boneyard.length,
    uid,
  ]);

  const executePlayTile = async (tile, side) => {
    if (!isMyTurn || !tile) return;
    setSelectedTileId(null);

    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'playing' || g.turnUid !== uid) return current;

      const curHand = normalizeList(g.hands?.[uid]);
      const tileIdx = curHand.findIndex((t) => t.id === tile.id);
      if (tileIdx < 0) return current;
      const actualTile = curHand[tileIdx];

      const curChain = normalizeList(g.chain);
      const nextChain = placeTileOnChain(actualTile, side, curChain, uid);
      if (!nextChain) return current;

      const curOrigin =
        typeof g.originIdx === 'number' ? g.originIdx : Math.floor(curChain.length / 2);
      const nextOrigin =
        curChain.length === 0 ? 0 : side === 'left' ? curOrigin + 1 : curOrigin;

      const nextHand = curHand.filter((_, idx) => idx !== tileIdx);
      const nextHands = { ...(g.hands || {}), [uid]: nextHand };
      const nextLog = [
        ...normalizeList(g.log),
        `${current.players[uid]?.name || 'Player'} played [${actualTile.a}|${actualTile.b}]${
          curChain.length > 0 ? ` on the ${side}` : ''
        }.`,
      ];

      // Check DOMINO! (player emptied their hand!)
      if (nextHand.length === 0) {
        const oppPips = current.playerOrder
          .filter((pid) => pid !== uid)
          .reduce((sum, pid) => sum + handPipTotal(nextHands[pid]), 0);
        const nextScores = { ...(g.scores || {}) };
        nextScores[uid] = Number(nextScores[uid] || 0) + oppPips;
        const target = g.targetScore || DOMINO_TARGET_SCORE;
        const matchWinnerId = nextScores[uid] >= target ? uid : null;

        nextLog.push(
          `🎯 DOMINO! ${current.players[uid]?.name} emptied their hand and scored +${oppPips} pts!`
        );

        return {
          ...current,
          game: {
            ...g,
            phase: matchWinnerId ? 'finished' : 'round_end',
            hands: nextHands,
            chain: nextChain,
            originIdx: nextOrigin,
            lastPlayedId: actualTile.id,
            consecutivePasses: 0,
            scores: nextScores,
            roundWinnerId: uid,
            roundPoints: oppPips,
            roundReason: `${current.players[uid]?.name} played their last tile and collected ${oppPips} opponent pips!`,
            matchWinnerId,
            log: nextLog.slice(-16),
          },
        };
      }

      const nextTurn = getNextClockwise(current.playerOrder, uid);
      return {
        ...current,
        game: {
          ...g,
          turnUid: nextTurn,
          hands: nextHands,
          chain: nextChain,
          originIdx: nextOrigin,
          lastPlayedId: actualTile.id,
          consecutivePasses: 0,
          log: nextLog.slice(-16),
        },
      };
    });
  };

  const handleTileClick = (tile) => {
    if (!isMyTurn) return;
    const sides = getPlayableSides(tile, chain);
    if (sides.length === 0) return;

    // Empty table -> play immediately
    if (sides.includes('center')) {
      executePlayTile(tile, 'center');
      return;
    }

    // Matches only 1 end -> play immediately!
    if (sides.length === 1) {
      executePlayTile(tile, sides[0]);
      return;
    }

    // Matches BOTH ends (left AND right — even on a double!) -> always let player choose!
    setSelectedTileId((prev) => (prev === tile.id ? null : tile.id));
  };

  const handleDrawFromBoneyard = async () => {
    if (!isMyTurn || iHavePlayable || boneyard.length === 0) return;
    playCardFlip();

    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'playing' || g.turnUid !== uid) return current;
      const curHand = normalizeList(g.hands?.[uid]);
      const curChain = normalizeList(g.chain);
      if (hasAnyPlayableTile(curHand, curChain)) return current;

      const curBone = [...normalizeList(g.boneyard)];
      if (curBone.length === 0) return current;

      const drawn = curBone.pop();
      const nextHands = { ...(g.hands || {}), [uid]: [...curHand, drawn] };
      const nextLog = [
        ...normalizeList(g.log),
        `🎲 ${current.players[uid]?.name} drew 1 tile from the boneyard (${curBone.length} left).`,
      ];

      return {
        ...current,
        game: {
          ...g,
          hands: nextHands,
          boneyard: curBone,
          log: nextLog.slice(-16),
        },
      };
    });
  };

  const handlePassTurn = async () => {
    if (!isMyTurn || iHavePlayable || boneyard.length > 0) return;
    playNope();

    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'playing' || g.turnUid !== uid) return current;
      const curHand = normalizeList(g.hands?.[uid]);
      const curChain = normalizeList(g.chain);
      const curBone = normalizeList(g.boneyard);
      if (hasAnyPlayableTile(curHand, curChain) || curBone.length > 0) return current;

      const nextPasses = Number(g.consecutivePasses || 0) + 1;
      const nextLog = [
        ...normalizeList(g.log),
        `⏭ ${current.players[uid]?.name} had no matching tile and passed.`,
      ];

      // Everyone passed consecutively -> BLOCKED GAME! Lowest pip count wins!
      if (nextPasses >= current.playerOrder.length) {
        const totals = current.playerOrder.map((pid) => ({
          pid,
          pips: handPipTotal(g.hands?.[pid]),
        }));
        const minPips = Math.min(...totals.map((t) => t.pips));
        const lowest = totals.filter((t) => t.pips === minPips);
        const nextScores = { ...(g.scores || {}) };

        if (lowest.length === 1) {
          const winnerId = lowest[0].pid;
          const oppPips = totals
            .filter((t) => t.pid !== winnerId)
            .reduce((s, t) => s + t.pips, 0);
          const earned = Math.max(0, oppPips - minPips);
          nextScores[winnerId] = Number(nextScores[winnerId] || 0) + earned;
          const target = g.targetScore || DOMINO_TARGET_SCORE;
          const matchWinnerId = nextScores[winnerId] >= target ? winnerId : null;
          nextLog.push(
            `🔒 Board blocked! ${current.players[winnerId]?.name} had the lowest pips (${minPips}) and earned +${earned} pts!`
          );
          return {
            ...current,
            game: {
              ...g,
              phase: matchWinnerId ? 'finished' : 'round_end',
              consecutivePasses: nextPasses,
              scores: nextScores,
              roundWinnerId: winnerId,
              roundPoints: earned,
              roundReason: `Board locked! ${current.players[winnerId]?.name} held the lowest total (${minPips} pips) and scored +${earned} pts.`,
              matchWinnerId,
              log: nextLog.slice(-16),
            },
          };
        }

        nextLog.push(`🔒 Board blocked in a tie at ${minPips} pips — no points awarded!`);
        return {
          ...current,
          game: {
            ...g,
            phase: 'round_end',
            consecutivePasses: nextPasses,
            roundWinnerId: 'tie',
            roundPoints: 0,
            roundReason: `Board locked in a tie at ${minPips} pips — 0 points this round.`,
            matchWinnerId: null,
            log: nextLog.slice(-16),
          },
        };
      }

      const nextTurn = getNextClockwise(current.playerOrder, uid);
      return {
        ...current,
        game: {
          ...g,
          turnUid: nextTurn,
          consecutivePasses: nextPasses,
          log: nextLog.slice(-16),
        },
      };
    });
  };

  const handleNextRound = async () => {
    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g) return current;
      const starter =
        g.roundWinnerId && g.roundWinnerId !== 'tie' ? g.roundWinnerId : null;
      return {
        ...current,
        game: dealDominoRound(
          current.playerOrder,
          g.scores || {},
          Number(g.round || 1) + 1,
          starter
        ),
      };
    });
  };

  const handlePlayAgain = async () => {
    await updateRoomPublic(room.code, (current) => {
      const promoted = promoteSpectators(current);
      return {
        ...promoted,
        game: createInitialDominoesState(promoted.playerOrder),
      };
    });
  };

  return (
    <section className="card game-stage dom-stage">
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="calm-game-name">Dominoes</span>
          <span className="pill pill-warm">
            Round {game.round} · First to {targetScore}
          </span>
          <span className="pill pill-soft">🎲 Boneyard: {boneyard.length}</span>
        </div>
        <div className="stage-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowRules((v) => !v)}
          >
            {showRules ? 'Hide Rules' : 'Rules'}
          </button>
          <button type="button" className="btn btn-end-game btn-sm" onClick={onExitToLobby}>
            End Game
          </button>
        </div>
      </div>

      {showRules && (
        <div className="rules-box">
          <strong>Classic Double-Six Dominoes (2–4 Players):</strong> Everyone starts with{' '}
          <strong>7 domino tiles</strong> (highest double opens Round 1). Match either open end of
          the domino chain on the green table — the chain automatically snakes vertically up and
          down when it reaches the edges!
          <br />• <strong>Both Ends Match?</strong> Tapping a tile that matches both open ends
          highlights both ends on the felt and lets you pick <strong>Left</strong> or{' '}
          <strong>Right</strong>.
          <br />• <strong>Boneyard &amp; Scoring:</strong> Draw from the Boneyard if stuck (or Pass
          if empty). Empty your hand first (<strong>Domino!</strong>) to score all opponents’
          leftover pips. First to <strong>{targetScore} points</strong> wins!
        </div>
      )}

      {/* FULL-SIZE HOLD'EM GREEN ROUND POKER TABLE WITH 2D AUTOMATIC SERPENTINE DOMINO BOARD */}
      <PokerTableStage
        playerOrder={playerOrder}
        anchorUid={uid}
        railLabel="🁣 DOUBLE-SIX DOMINOES"
        className="is-dom-table"
        renderSeat={(pid, { origIdx, isAnchor }) => {
          const isTurn = game.phase === 'playing' && game.turnUid === pid;
          const tilesLeft = normalizeList(game.hands?.[pid]).length;
          const score = Number(game.scores?.[pid] || 0);
          return (
            <div
              className={`poker-seat-pod ${isTurn ? 'is-active-turn' : ''} ${
                isAnchor ? 'is-me' : ''
              }`}
            >
              <div className="poker-seat-top">
                <PlayerAvatar
                  name={nameOf(pid)}
                  avatar={room.players?.[pid]?.avatar || ''}
                  className={`poker-seat-avatar seat-tone-${origIdx % 8}`}
                  iconSize={15}
                />
                <div className="poker-seat-meta">
                  <div className="poker-seat-name">
                    <span>{nameOf(pid)}</span>
                    {isAnchor && <span className="poker-you-dot">You</span>}
                  </div>
                  <div className="poker-seat-sub">
                    <span className="poker-stars">{score} pts</span>
                    {isTurn ? (
                      <span className="poker-badge is-turn">Turn</span>
                    ) : (
                      <span>
                        · {tilesLeft} tile{tilesLeft === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {!isAnchor && tilesLeft > 0 && (
                <div className="dom-seat-backs" aria-hidden="true">
                  {Array.from({ length: Math.min(tilesLeft, 7) }).map((_, i) => (
                    <span key={i} className="dom-mini-back" />
                  ))}
                  {tilesLeft > 7 && <span className="poker-mini-count">+{tilesLeft - 7}</span>}
                </div>
              )}
            </div>
          );
        }}
      >
        {game.phase === 'playing' ? (
          <div className="dom-felt-board is-full-felt">
            {/* Compact Open Ends Strip */}
            <div className="dom-ends-bar">
              {ends ? (
                <>
                  <span className="dom-end-pill">
                    ◀ Left End: <strong>{ends.leftEnd}</strong>
                  </span>
                  <span className="muted-tiny">
                    {chain.length} played · Boneyard: <strong>{boneyard.length}</strong>
                  </span>
                  <span className="dom-end-pill">
                    Right End: <strong>{ends.rightEnd}</strong> ▶
                  </span>
                </>
              ) : (
                <span className="muted-tiny">
                  Table open — <strong>{nameOf(game.turnUid)}</strong> plays the first domino!
                </span>
              )}
            </div>

            {/* Automatic 2D Serpentine Domino Canvas (Fills the Entire Green Felt!) */}
            <DominoSnakeBoard
              chain={chain}
              originIdx={originIdx}
              lastPlayedId={game.lastPlayedId}
              selectedTile={selectedTile}
              selectedSides={selectedSides}
              ends={ends}
              onPlaySide={executePlayTile}
              emptyMessage={
                isMyTurn
                  ? 'Tap any domino below to place the first tile on the felt!'
                  : `Waiting for ${nameOf(game.turnUid)} to open…`
              }
            />

            {isMyTurn && !iHavePlayable && (
              <div className="dom-choice-bar is-stuck">
                <span>No tile matches {ends ? `${ends.leftEnd} or ${ends.rightEnd}` : ''}!</span>
                {boneyard.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleDrawFromBoneyard}
                  >
                    🎲 Draw from Boneyard ({boneyard.length})
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handlePassTurn}
                  >
                    ⏭ Pass Turn
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="poker-center-summary">
            <span className="pill pill-warm">
              {game.phase === 'finished'
                ? game.matchWinnerId === uid
                  ? '🏆 You Won the Match!'
                  : `🏆 ${nameOf(game.matchWinnerId)} Won the Match!`
                : game.roundWinnerId === 'tie'
                ? '🤝 Blocked Round Tied'
                : game.roundWinnerId === uid
                ? `🎯 You Won Round ${game.round}! (+${game.roundPoints} pts)`
                : `🎯 ${nameOf(game.roundWinnerId)} Won Round ${game.round} (+${game.roundPoints} pts)`}
            </span>
            <p className="muted-tiny" style={{ margin: 0 }}>
              {game.roundReason}
            </p>
            <div className="kh-scoreboard-list">
              {[...playerOrder]
                .sort((a, b) => Number(game.scores?.[b] || 0) - Number(game.scores?.[a] || 0))
                .map((pid) => {
                  const leftHand = normalizeList(game.hands?.[pid]);
                  const pips = handPipTotal(leftHand);
                  return (
                    <div
                      key={pid}
                      className={`kh-score-row ${
                        pid === game.roundWinnerId || pid === game.matchWinnerId ? 'is-winner' : ''
                      }`}
                    >
                      <div>
                        <strong>{nameOf(pid)}</strong>
                        <div className="muted-tiny">
                          {leftHand.length === 0
                            ? 'Empty hand! (0 pips)'
                            : `${leftHand.length} tile${leftHand.length === 1 ? '' : 's'} left (${pips} pips)`}
                        </div>
                      </div>
                      <strong className="kh-score-total">
                        {Number(game.scores?.[pid] || 0)} / {targetScore}
                      </strong>
                    </div>
                  );
                })}
            </div>
            <div className="summary-actions" style={{ justifyContent: 'center' }}>
              {game.phase === 'finished' ? (
                <button type="button" className="btn btn-primary" onClick={handlePlayAgain}>
                  Play Again
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={handleNextRound}>
                  Deal Round {Number(game.round || 1) + 1}
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={onExitToLobby}>
                Café Lounge
              </button>
            </div>
          </div>
        )}
      </PokerTableStage>

      {/* YOUR DOMINO RACK (+ Instant Left/Right Picker Bar Right Above Your Hand When Both Ends Match!) */}
      {game.phase === 'playing' && (
        <div className="dom-hand-tray">
          {isMyTurn && selectedTile && selectedSides.length === 2 && (
            <div className="dom-choice-bar is-hand-picker">
              <span>
                <strong>
                  [{selectedTile.a}|{selectedTile.b}]
                </strong>{' '}
                fits both ends — choose where to place it (or tap a glowing end on the table):
              </span>
              <div className="kh-action-btns">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => executePlayTile(selectedTile, 'left')}
                >
                  ◀ Play Left ({ends?.leftEnd})
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => executePlayTile(selectedTile, 'right')}
                >
                  Play Right ({ends?.rightEnd}) ▶
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setSelectedTileId(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="secret-word-top">
            <span className="trail-heading">
              Your Dominoes ({myHand.length} · {handPipTotal(myHand)} pips)
              {isMyTurn
                ? iHavePlayable
                  ? ' — Tap a glowing tile to play'
                  : boneyard.length > 0
                  ? ' — Draw from the Boneyard above'
                  : ' — No matches, click Pass above'
                : ` — Waiting for ${nameOf(game.turnUid)}…`}
            </span>
          </div>
          <div className="dom-hand-row">
            {myHand.map((tile) => {
              const sides = isMyTurn ? getPlayableSides(tile, chain) : [];
              const playable = sides.length > 0;
              const isSelected = selectedTileId === tile.id;
              return (
                <div key={tile.id} className="dom-hand-slot">
                  {playable && sides.length === 2 && (
                    <span className="dom-both-badge" title="Fits both Left and Right ends!">
                      ◀▶
                    </span>
                  )}
                  <DominoTile
                    left={tile.a}
                    right={tile.b}
                    orientation="vertical"
                    playable={playable}
                    selected={isSelected}
                    dimmed={isMyTurn && !playable}
                    onClick={playable ? () => handleTileClick(tile) : null}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TABLE LOG */}
      {log.length > 0 && (
        <div className="trail-box">
          <div className="trail-heading">Domino Table Log</div>
          <div className="compact-log">
            {log.map((line, i) => (
              <div key={i} className="muted-tiny">
                • {line}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
