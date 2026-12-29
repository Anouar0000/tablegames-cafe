import React, { useEffect, useRef, useState } from 'react';
import { mergeWordsIntoWordbook, promoteSpectators, updateRoomPublic } from '../lib/roomStore';
import { pickFreshOne } from '../lib/freshPicker';
import { LiarsCardArt, MysteryCupArt } from '../components/TabletopArt';
import { LiarsCafeSpectator } from '../components/SpectatorStage';
import { PokerTableStage } from '../components/PokerTableStage';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { playBomb, playCardFlip, playDefuse, playNope, playVictory } from '../lib/soundFx';

const TABLE_SUITS = ['KING', 'QUEEN', 'ACE'];
const CARD_META = {
  KING: { label: 'King', plural: 'Kings', symbol: '♔', badge: 'K' },
  QUEEN: { label: 'Queen', plural: 'Queens', symbol: '♕', badge: 'Q' },
  ACE: { label: 'Ace', plural: 'Aces', symbol: '⚜', badge: 'A' },
  JOKER: { label: 'Wild Joker', plural: 'Jokers', symbol: '★', badge: 'WILD' },
};

const LIAR_VOCAB = [
  {
    word: 'Bluff',
    def: 'To pretend you have stronger or truthful cards to trick your opponents.',
    example: 'He tried to bluff with two Queens on a King’s Table.',
    level: 'Liar’s Café',
  },
  {
    word: 'Steep',
    def: 'To soak tea leaves or herbs in hot water to draw out their flavor.',
    example: 'She hesitated before lifting the third steaming cup.',
    level: 'Liar’s Café',
  },
];

function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  return Object.values(val);
}

function cryptoRandomInt(maxExclusive) {
  if (maxExclusive <= 1) return 0;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
    let val = 0;
    do {
      crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return val % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

function cryptoShuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = cryptoRandomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildTavernDeck() {
  const deck = [
    ...Array(6).fill('KING'),
    ...Array(6).fill('QUEEN'),
    ...Array(6).fill('ACE'),
    ...Array(2).fill('JOKER'),
  ];
  return cryptoShuffle(deck);
}

function pickTableSuit(excludeSuit = null) {
  return pickFreshOne(
    TABLE_SUITS,
    (s) => s,
    'liars_table_suit',
    excludeSuit ? [excludeSuit] : []
  );
}

function getNextClockwise(order, predicate, afterUid) {
  const idx = order.indexOf(afterUid);
  for (let offset = 1; offset <= order.length; offset += 1) {
    const candidate = order[(Math.max(0, idx) + offset) % order.length];
    if (predicate(candidate)) return candidate;
  }
  return order.find(predicate) || order[0];
}

function dealLiarsRound(
  playerOrder,
  goblets,
  eliminated,
  starterUid,
  roundNumber,
  prevTableCard = null
) {
  const deck = buildTavernDeck();
  const tableCard = pickTableSuit(prevTableCard);
  const elimSet = new Set(eliminated || []);
  const alivePlayers = playerOrder.filter((pid) => !elimSet.has(pid));

  const hands = {};
  let cursor = 0;
  for (const pid of playerOrder) {
    if (elimSet.has(pid)) {
      hands[pid] = [];
    } else {
      hands[pid] = deck.slice(cursor, cursor + 5);
      cursor += 5;
    }
  }

  const validStarter = alivePlayers.includes(starterUid) ? starterUid : alivePlayers[0];

  return {
    type: 'liars-tavern',
    round: roundNumber,
    phase: 'playing', // 'playing' | 'drink' | 'survived' | 'eliminated_continue' | 'finished'
    tableCard,
    turnUid: validStarter,
    hands,
    goblets,
    eliminated: Array.from(elimSet),
    pileCount: 0,
    lastPlay: null,
    callOutcome: null,
    drinkOutcome: null,
    winnerId: null,
    log: [
      `Round ${roundNumber} — ${CARD_META[tableCard].label}’s Table! Five cards dealt to ${alivePlayers.length} players.`,
    ],
  };
}

export function createInitialLiarsTavernState(playerOrder, prevTableCard = null) {
  const goblets = {};
  for (const pid of playerOrder) {
    goblets[pid] = { taken: 0 };
  }
  return dealLiarsRound(playerOrder, goblets, [], playerOrder[0], 1, prevTableCard);
}

export function LiarsTavernGame({ room, uid, onExitToLobby, onActivity }) {
  const game = room.game;
  const [selectedIndices, setSelectedIndices] = useState([]);
  const [showRules, setShowRules] = useState(false);

  const playerOrder = room.playerOrder;
  const eliminated = normalizeList(game.eliminated);
  const elimSet = new Set(eliminated);
  const alivePlayers = playerOrder.filter((pid) => !elimSet.has(pid));
  const amIAlive = !elimSet.has(uid);
  const isDeadSpectating = !amIAlive && game.phase !== 'finished';

  const myName = room.players[uid]?.name || 'You';
  const nameOf = (pid) => room.players[pid]?.name || 'Player';
  const myHand = normalizeList(game.hands?.[uid]);
  const myGoblet = game.goblets?.[uid] || { taken: 0, poisonAt: 0 };
  const log = normalizeList(game.log);

  const tableMeta = CARD_META[game.tableCard] || CARD_META.KING;
  const isMyTurn = game.phase === 'playing' && game.turnUid === uid && amIAlive;
  const canCallLiar = isMyTurn && Boolean(game.lastPlay) && game.lastPlay.by !== uid;

  // In Liar's Bar (2–4P), if every OTHER alive player has 0 cards left, the current player MUST call LIAR on lastPlay!
  const otherAliveWithCards = alivePlayers.filter(
    (pid) => pid !== uid && normalizeList(game.hands?.[pid]).length > 0
  );
  const mustCallLiar = canCallLiar && otherAliveWithCards.length === 0;

  useEffect(() => {
    setSelectedIndices([]);
  }, [game.round, game.phase, game.turnUid, myHand.length]);

  useEffect(() => {
    if (!onActivity) return;
    if (!amIAlive) {
      onActivity('Spectating (cursed cup ☠)');
      return;
    }
    if (game.phase === 'playing') {
      if (isMyTurn) {
        if (mustCallLiar) {
          onActivity('Must call LIAR!');
        } else if (selectedIndices.length > 0) {
          onActivity(
            `Holding ${selectedIndices.length} card${selectedIndices.length > 1 ? 's' : ''} ready…`
          );
        } else {
          onActivity('Eyeing the table…');
        }
      } else if (myHand.length === 0) {
        onActivity('Hand empty — watching…');
      } else {
        onActivity('Keeping a poker face…');
      }
      return;
    }
    if (game.phase === 'drink') {
      if (game.callOutcome?.penalizedUid === uid) {
        onActivity('Reaching for a cup…');
      } else {
        onActivity('Watching the cups…');
      }
      return;
    }
    if (game.phase === 'survived' || game.phase === 'eliminated_continue') {
      onActivity('Waiting for next deal');
    } else if (game.phase === 'finished') {
      onActivity(game.winnerId === uid ? 'Last survivor!' : 'Café match over');
    }
  }, [
    onActivity,
    amIAlive,
    game.phase,
    isMyTurn,
    mustCallLiar,
    selectedIndices.length,
    myHand.length,
    game.callOutcome,
    uid,
    game.winnerId,
  ]);

  const toggleSelect = (idx) => {
    if (!isMyTurn || mustCallLiar) return;
    setSelectedIndices((prev) => {
      if (prev.includes(idx)) return prev.filter((i) => i !== idx);
      if (prev.length >= 3) return prev;
      return [...prev, idx];
    });
  };

  const prevPhaseRef = useRef(game.phase);
  useEffect(() => {
    if (game.phase !== prevPhaseRef.current) {
      if (game.phase === 'drink') playNope();
      else if (game.phase === 'survived') playDefuse();
      else if (game.phase === 'eliminated_continue') playBomb();
      else if (game.phase === 'finished') {
        playBomb();
        setTimeout(() => playVictory(), 320);
      }
      prevPhaseRef.current = game.phase;
    }
  }, [game.phase]);

  const handlePlayCards = async () => {
    if (!isMyTurn || mustCallLiar || selectedIndices.length < 1 || selectedIndices.length > 3) {
      return;
    }
    playCardFlip();
    const chosenIndices = [...selectedIndices].sort((a, b) => a - b);
    setSelectedIndices([]);

    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'playing' || current.game.turnUid !== uid) {
        return current;
      }
      const curHand = [...normalizeList(current.game.hands?.[uid])];
      const playedCards = chosenIndices.map((i) => curHand[i]).filter(Boolean);
      if (playedCards.length === 0) return current;

      const remainingHand = curHand.filter((_, idx) => !chosenIndices.includes(idx));
      const nextHands = {
        ...(current.game.hands || {}),
        [uid]: remainingHand,
      };
      const curElim = new Set(normalizeList(current.game.eliminated));
      const nextTurnUid = getNextClockwise(
        current.playerOrder,
        (pid) => !curElim.has(pid) && pid !== uid && normalizeList(nextHands[pid]).length > 0,
        uid
      );

      const tMeta = CARD_META[current.game.tableCard] || CARD_META.KING;
      const count = playedCards.length;
      const claimWord = count === 1 ? tMeta.label : tMeta.plural;

      return {
        ...current,
        game: {
          ...current.game,
          turnUid: nextTurnUid,
          hands: nextHands,
          pileCount: (current.game.pileCount || 0) + count,
          lastPlay: {
            by: uid,
            cards: playedCards,
            count,
          },
          log: [
            ...normalizeList(current.game.log).slice(-12),
            `${myName} placed ${count} card${count > 1 ? 's' : ''} face-down: “${count} ${claimWord}!”`,
          ],
        },
      };
    });
  };

  const handleCallLiar = async () => {
    if (!canCallLiar) return;
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'playing' || !current.game.lastPlay) {
        return current;
      }
      const lp = current.game.lastPlay;
      const played = normalizeList(lp.cards);
      const target = current.game.tableCard;
      const allValid = played.every((c) => c === target || c === 'JOKER');
      const wasLying = !allValid;
      const accusedUid = lp.by;
      const penalizedUid = wasLying ? accusedUid : uid;
      const penalizedName = current.players[penalizedUid]?.name || 'Player';

      const verdictText = wasLying
        ? `${myName} called LIAR! Caught ${current.players[accusedUid]?.name} bluffing — ${penalizedName} must sip a cup!`
        : `${myName} called LIAR! Every card was honest — ${penalizedName} must sip a cup!`;

      return {
        ...current,
        wordbook: mergeWordsIntoWordbook(current.wordbook, LIAR_VOCAB),
        game: {
          ...current.game,
          phase: 'drink',
          callOutcome: {
            callerUid: uid,
            accusedUid,
            wasLying,
            cards: played,
            penalizedUid,
          },
          log: [...normalizeList(current.game.log).slice(-12), verdictText],
        },
      };
    });
  };

  const handleDrinkGoblet = async () => {
    if (game.phase !== 'drink' || game.callOutcome?.penalizedUid !== uid) return;

    // Roll true cryptographic 1-in-remaining odds once outside the transaction
    const currentTaken = game.goblets?.[uid]?.taken || 0;
    const remainingCups = Math.max(1, 6 - currentTaken);
    const rolledPoison = cryptoRandomInt(remainingCups) === 0;

    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'drink') return current;
      const g = current.game;
      const penUid = g.callOutcome?.penalizedUid;
      if (penUid !== uid) return current;

      const curGob = g.goblets?.[uid] || { taken: 0 };
      const poisoned = curGob.taken >= 5 ? true : rolledPoison;
      const nextTaken = curGob.taken + 1;
      const nextGoblets = {
        ...(g.goblets || {}),
        [uid]: { taken: nextTaken },
      };

      const prevElim = normalizeList(g.eliminated);
      const nextElim = poisoned && !prevElim.includes(uid) ? [...prevElim, uid] : prevElim;
      const survivors = current.playerOrder.filter((pid) => !nextElim.includes(pid));
      const matchOver = poisoned && survivors.length <= 1;

      const logMsg = poisoned
        ? matchOver
          ? `${myName} sipped Cup #${nextTaken} — ☠️ CURSED ESPRESSO! ${current.players[survivors[0]]?.name} is the last survivor!`
          : `${myName} sipped Cup #${nextTaken} — ☠️ CURSED ESPRESSO and is out! ${survivors.length} players remain.`
        : `${myName} sipped Cup #${nextTaken} — Safe honey tea! (${nextTaken}/6 sipped)`;

      return {
        ...current,
        game: {
          ...g,
          phase: matchOver ? 'finished' : poisoned ? 'eliminated_continue' : 'survived',
          goblets: nextGoblets,
          eliminated: nextElim,
          drinkOutcome: {
            drinkerUid: uid,
            poisoned,
            drinksTaken: nextTaken,
          },
          winnerId: matchOver ? survivors[0] || null : null,
          log: [...normalizeList(g.log).slice(-12), logMsg],
        },
      };
    });
  };

  const handleNextRound = async () => {
    await updateRoomPublic(room.code, (current) => {
      if (
        !current?.game ||
        (current.game.phase !== 'survived' && current.game.phase !== 'eliminated_continue')
      ) {
        return current;
      }
      const curElim = normalizeList(current.game.eliminated);
      const drinker = current.game.drinkOutcome?.drinkerUid || current.playerOrder[0];
      const starter = curElim.includes(drinker)
        ? getNextClockwise(current.playerOrder, (pid) => !curElim.includes(pid), drinker)
        : drinker;
      return {
        ...current,
        game: dealLiarsRound(
          current.playerOrder,
          current.game.goblets,
          curElim,
          starter,
          (current.game.round || 1) + 1,
          current.game.tableCard
        ),
      };
    });
  };

  const handlePlayAgain = async () => {
    await updateRoomPublic(room.code, (current) => {
      const promoted = promoteSpectators(current);
      return {
        ...promoted,
        game: createInitialLiarsTavernState(promoted.playerOrder, current.game?.tableCard || null),
      };
    });
  };

  return (
    <section className="card game-stage">
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="calm-game-name">Liar’s Café</span>
          <span className="pill pill-warm">
            {tableMeta.symbol} {tableMeta.label}’s Table
          </span>
          <span className="pill pill-soft">
            Round {game.round} · {alivePlayers.length} Alive
          </span>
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
          <strong>Liar’s Café Rules (2–4 Players):</strong> 20 cards — <strong>6 Kings</strong>,{' '}
          <strong>6 Queens</strong>, <strong>6 Aces</strong>, and <strong>2 Wild Jokers</strong>{' '}
          (Jokers always count as true!). Turns go clockwise: play <strong>1–3 cards face-down</strong>{' '}
          claiming the Table Card, or smash <strong>CALL LIAR!</strong> on the previous player.
          Loser sips 1 of their <strong>6 Mystery Cups</strong> (5 sweet honey tea, 1 cursed
          espresso). Last player standing wins!
        </div>
      )}

      {/* ELIMINATED PLAYER: LIVE VISUAL SPECTATOR VIEW (STILL SEATED FOR NEXT MATCH) */}
      {isDeadSpectating && (
        <LiarsCafeSpectator
          room={room}
          game={game}
          playerOrder={playerOrder}
          players={room.players || {}}
          nameOf={nameOf}
          currentUid={uid}
          disableSounds
          eliminatedView
        />
      )}

      {/* HOLD'EM GREEN ROUND POKER TABLE: SEATS + 6-CUP RACKS + CENTER PILE */}
      {!isDeadSpectating && (
        <PokerTableStage
          playerOrder={playerOrder}
          anchorUid={uid}
          railLabel={`${tableMeta.symbol} ${tableMeta.label.toUpperCase()}’S TABLE`}
          className="is-liars-table"
          renderSeat={(pid, { origIdx, isAnchor }) => {
            const pName = room.players[pid]?.name || 'Player';
            const isOut = elimSet.has(pid);
            const gob = game.goblets?.[pid] || { taken: 0, poisonAt: 0 };
            const remaining = Math.max(1, 6 - gob.taken);
            const cardsLeft = normalizeList(game.hands?.[pid]).length;
            const isCurrentTurn =
              (game.phase === 'playing' && game.turnUid === pid) ||
              (game.phase === 'drink' && game.callOutcome?.penalizedUid === pid);

            return (
              <div
                className={`poker-seat-pod is-cups-pod ${isOut ? 'is-eliminated' : ''} ${
                  isCurrentTurn ? 'is-active-turn' : ''
                } ${isAnchor ? 'is-me' : ''}`}
              >
                <div className="poker-seat-top">
                  <PlayerAvatar
                    name={pName}
                    avatar={room.players?.[pid]?.avatar || ''}
                    className={`poker-seat-avatar seat-tone-${origIdx % 8}`}
                    iconSize={15}
                  />
                  <div className="poker-seat-meta">
                    <div className="poker-seat-name">
                      <span>{pName}</span>
                      {isAnchor && <span className="poker-you-dot">You</span>}
                    </div>
                    <div className="poker-seat-sub">
                      {isOut ? (
                        <span className="poker-badge is-danger">☠ Out</span>
                      ) : game.phase === 'drink' && game.callOutcome?.penalizedUid === pid ? (
                        <span className="poker-badge is-attack">☕ Sipping!</span>
                      ) : isCurrentTurn ? (
                        <span className="poker-badge is-turn">Turn · {cardsLeft}c</span>
                      ) : (
                        <span>
                          {cardsLeft}c · 1/{remaining}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="poker-cup-rack" aria-label={`${pName} cups`}>
                  {[0, 1, 2, 3, 4, 5].map((i) => {
                    const isSipped = i < gob.taken;
                    const isCursedSpot = isOut && i === gob.taken - 1;
                    const cupState = isCursedSpot ? 'cursed' : isSipped ? 'safe' : 'full';
                    return (
                      <span
                        key={i}
                        className={`poker-cup-dot ${
                          isCursedSpot ? 'is-poison' : isSipped ? 'is-safe' : 'is-full'
                        }`}
                      >
                        <MysteryCupArt state={cupState} size={17} />
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          }}
        >
          {game.phase === 'playing' ? (
            <div className="poker-liars-center">
              <div className="tavern-pile-card is-on-felt">
                {game.pileCount > 0 ? (
                  <div className="pile-deck-stack" aria-hidden="true">
                    <span className="pile-stack-layer is-back" />
                    <span className="pile-stack-layer is-mid" />
                    <LiarsCardArt cardKey="BACK" />
                    <span className="pile-count-badge">{game.pileCount}</span>
                  </div>
                ) : (
                  <div
                    className="liar-card is-truth is-felt-mini is-table-sigil-card"
                    aria-hidden="true"
                  >
                    <div className="liar-card-inner-frame">
                      <div className="liar-card-top-bar">
                        <span className="liar-card-badge">{tableMeta.badge}</span>
                        <span className="liar-card-ribbon">TABLE</span>
                      </div>
                      <div className="liar-card-art-window">
                        <LiarsCardArt cardKey={game.tableCard} />
                      </div>
                      <div className="liar-card-nameplate">
                        <span className="liar-card-name">{tableMeta.label}</span>
                      </div>
                    </div>
                  </div>
                )}
                <div className="pile-table-info">
                  <div className="display-title pile-title">{tableMeta.label}’s Table</div>
                  <p className="muted-text">
                    {game.lastPlay ? (
                      <>
                        <strong>{room.players[game.lastPlay.by]?.name}</strong> claimed{' '}
                        <strong>
                          “{game.lastPlay.count}{' '}
                          {game.lastPlay.count === 1 ? tableMeta.label : tableMeta.plural}!”
                        </strong>{' '}
                        ({game.pileCount} in pile)
                      </>
                    ) : (
                      <>
                        No cards yet — <strong>{room.players[game.turnUid]?.name}</strong> opens!
                      </>
                    )}
                  </p>
                  {canCallLiar && (
                    <div className="poker-call-liar-row">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleCallLiar}
                      >
                        🎭 CALL LIAR!
                      </button>
                      {mustCallLiar && (
                        <span className="muted-tiny">Must check last play!</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            game.callOutcome && (
              <div className="poker-liars-reveal">
                <span
                  className={`pill ${game.callOutcome.wasLying ? 'pill-danger' : 'pill-success'}`}
                >
                  {game.callOutcome.wasLying ? '🎭 CAUGHT BLUFFING!' : '✓ ALL HONEST CARDS!'}
                </span>
                <div className="poker-reveal-sub">
                  <strong>{room.players[game.callOutcome.accusedUid]?.name}</strong>’s cards flipped
                </div>
                <div className="flipped-cards-row is-compact-felt">
                  {normalizeList(game.callOutcome.cards).map((c, idx) => {
                    const meta = CARD_META[c] || CARD_META.KING;
                    const isJoker = c === 'JOKER';
                    const valid = c === game.tableCard || isJoker;
                    return (
                      <div
                        key={`${c}-${idx}`}
                        style={{ animationDelay: `${idx * 110}ms` }}
                        className={`liar-card is-flipped is-felt-mini ${
                          valid
                            ? isJoker
                              ? 'is-joker is-valid-flip'
                              : 'is-truth is-valid-flip'
                            : 'is-bluff is-lie-flip'
                        }`}
                      >
                        <div className="liar-card-inner-frame">
                          <div className="liar-card-top-bar">
                            <span className="liar-card-badge">{meta.badge}</span>
                            <span className="liar-card-ribbon">{valid ? '✓' : 'LIE!'}</span>
                          </div>
                          <div className="liar-card-art-window">
                            <LiarsCardArt cardKey={c} />
                          </div>
                          <div className="liar-card-nameplate">
                            <span className="liar-card-name">{meta.label}</span>
                          </div>
                          <div className="liar-card-footer-box">
                            <span className="liar-card-mini">
                              {isJoker ? 'Wild card' : valid ? 'Honest card' : 'Caught bluffing!'}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {game.phase === 'drink' && (
                  <div className="poker-drink-cta">
                    {game.callOutcome.penalizedUid === uid ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleDrinkGoblet}
                      >
                        ☕ Sip Cup #{myGoblet.taken + 1} (1 in {Math.max(1, 6 - myGoblet.taken)})
                      </button>
                    ) : (
                      <span className="muted-tiny">
                        Waiting for{' '}
                        <strong>{room.players[game.callOutcome.penalizedUid]?.name}</strong> to sip
                        a cup…
                      </span>
                    )}
                  </div>
                )}

                {game.phase === 'survived' && game.drinkOutcome && (
                  <div className="poker-drink-cta">
                    <span className="pill pill-success">
                      🍯 {room.players[game.drinkOutcome.drinkerUid]?.name} Survived Cup #
                      {game.drinkOutcome.drinksTaken}!
                    </span>
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleNextRound}>
                      Deal Round {game.round + 1}
                    </button>
                  </div>
                )}

                {game.phase === 'eliminated_continue' && game.drinkOutcome && (
                  <div className="poker-drink-cta">
                    <span className="pill pill-danger">
                      ☠️ {room.players[game.drinkOutcome.drinkerUid]?.name} Hit Cursed Espresso!
                    </span>
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleNextRound}>
                      Deal Round {game.round + 1}
                    </button>
                  </div>
                )}

                {game.phase === 'finished' && (
                  <div className="poker-center-summary">
                    <span className="pill pill-warm">👑 Last Survivor!</span>
                    <h3 className="display-title summary-score">
                      {game.winnerId === uid
                        ? 'You Win the Café!'
                        : `${room.players[game.winnerId]?.name} Wins the Café!`}
                    </h3>
                    <div className="summary-actions" style={{ justifyContent: 'center' }}>
                      <button type="button" className="btn btn-primary" onClick={handlePlayAgain}>
                        Play Again
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={onExitToLobby}>
                        Café Lounge
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </PokerTableStage>
      )}

      {/* PLAYER'S HAND BELOW THE TABLE */}
      {game.phase === 'playing' && !isDeadSpectating && (
        <>
          {myHand.length === 0 ? (
            <div className="waiting-box">
              <span className="pill pill-success">Hand Empty!</span>
              <p className="muted-text">
                You played all your cards — waiting to see if anyone calls LIAR on the table…
              </p>
            </div>
          ) : (
            <div className="stack-sm">
              <div className="secret-word-top">
                <span className="trail-heading">
                  Your Hand ({myHand.length}){' '}
                  {isMyTurn && !mustCallLiar
                    ? '— Select 1 to 3 cards to play face-down'
                    : !isMyTurn
                    ? `— Waiting for ${room.players[game.turnUid]?.name}…`
                    : ''}
                </span>
                {selectedIndices.length > 0 && (
                  <span className="pill pill-warm">{selectedIndices.length} selected</span>
                )}
              </div>

              <div className="liar-hand-row">
                {myHand.map((cardKey, idx) => {
                  const meta = CARD_META[cardKey] || CARD_META.KING;
                  const isSelected = selectedIndices.includes(idx);
                  const isJoker = cardKey === 'JOKER';
                  const isTruth = cardKey === game.tableCard || isJoker;
                  const locked = !isMyTurn || mustCallLiar;
                  const topLabel = isJoker ? '★ WILD' : isTruth ? '✓ MATCH' : 'BLUFF';

                  return (
                    <button
                      key={`${cardKey}-${idx}`}
                      type="button"
                      disabled={locked}
                      onClick={() => toggleSelect(idx)}
                      className={[
                        'liar-card',
                        isSelected ? 'is-selected' : '',
                        isJoker ? 'is-joker' : isTruth ? 'is-truth' : 'is-bluff',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <div className="liar-card-inner-frame">
                        <div className="liar-card-top-bar">
                          <span className="liar-card-badge">{meta.badge}</span>
                          <span className="liar-card-ribbon">{topLabel}</span>
                        </div>
                        <div className="liar-card-art-window">
                          <LiarsCardArt cardKey={cardKey} />
                        </div>
                        <div className="liar-card-nameplate">
                          <span className="liar-card-name">{meta.label}</span>
                        </div>
                        <div className="liar-card-footer-box">
                          <span className="liar-card-mini">
                            {isJoker
                              ? 'Always valid'
                              : isTruth
                              ? 'Matches table'
                              : 'Bluff card'}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {isMyTurn && !mustCallLiar && (
                <div className="summary-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    disabled={selectedIndices.length === 0}
                    onClick={handlePlayCards}
                  >
                    {selectedIndices.length === 0
                      ? 'Tap 1–3 cards above to play'
                      : `Play ${selectedIndices.length} as “${selectedIndices.length} ${
                          selectedIndices.length === 1 ? tableMeta.label : tableMeta.plural
                        }”`}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* REVEAL + DRINK GOBLET PHASE now rendered on the green poker table center */}

      {log.length > 0 && !isDeadSpectating && (
        <div className="trail-box">
          <div className="trail-heading">Café Table Log</div>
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
