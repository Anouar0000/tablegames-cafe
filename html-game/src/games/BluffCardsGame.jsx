import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BLUFF_CARDS, shuffleArray } from '../data/morePacks';
import { mergeWordsIntoWordbook, promoteSpectators, updateRoomPublic } from '../lib/roomStore';
import { BluffCardArt, LiarsCardArt } from '../components/TabletopArt';
import { BluffCardsSpectator } from '../components/SpectatorStage';
import { PokerTableStage } from '../components/PokerTableStage';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { playCardFlip, playVictory } from '../lib/soundFx';

const TARGET_TOKENS = 3;

function cardInfo(value) {
  return BLUFF_CARDS.find((c) => c.value === value) || BLUFF_CARDS[0];
}

function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  return Object.values(val);
}

function buildFreshDeck() {
  const deck = [];
  for (const card of BLUFF_CARDS) {
    for (let i = 0; i < card.count; i += 1) {
      deck.push(card.value);
    }
  }
  return shuffleArray(deck);
}

function getNextAliveUid(order, eliminatedList, afterUid) {
  const elimSet = new Set(eliminatedList || []);
  const idx = order.indexOf(afterUid);
  for (let offset = 1; offset <= order.length; offset += 1) {
    const candidate = order[(Math.max(0, idx) + offset) % order.length];
    if (!elimSet.has(candidate)) return candidate;
  }
  return order.find((pid) => !elimSet.has(pid)) || order[0];
}

function dealNewRound(playerOrder, scores, starterUid, roundNumber) {
  const deck = buildFreshDeck();
  const burnedHidden = deck.pop();
  // Classic Love Letter rule: remove 2 face-up cards in 2-player mode, 0 in 3–4 player mode
  const faceUpRemoved = playerOrder.length === 2 ? [deck.pop(), deck.pop()] : [];

  const validStarter = playerOrder.includes(starterUid) ? starterUid : playerOrder[0];
  const hands = {};
  const discards = {};
  const nextScores = {};

  for (const pid of playerOrder) {
    hands[pid] = [deck.pop()];
    discards[pid] = [];
    nextScores[pid] = scores?.[pid] || 0;
  }
  hands[validStarter].push(deck.pop());

  return {
    type: 'bluff-cards',
    round: roundNumber,
    phase: 'playing',
    turnUid: validStarter,
    scores: nextScores,
    deck,
    burnedHidden,
    faceUpRemoved,
    hands,
    discards,
    eliminatedInRound: [],
    protectedUids: [],
    peekInfo: null,
    lastPlayed: null,
    roundWinnerId: null,
    roundReason: '',
    matchWinnerId: null,
    log: [
      `Round ${roundNumber} started (${playerOrder.length} players).${
        faceUpRemoved.length > 0 ? ' Two cards were set aside face-up.' : ''
      }`,
    ],
  };
}

export function createInitialBluffState(playerOrder) {
  const scores = {};
  for (const pid of playerOrder) scores[pid] = 0;
  const randomStarter = shuffleArray(playerOrder)[0] || playerOrder[0];
  return dealNewRound(playerOrder, scores, randomStarter, 1);
}

export function BluffCardsGame({ room, uid, onInspectWord, onExitToLobby, onActivity }) {
  const game = room.game;
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [selectedTargetUid, setSelectedTargetUid] = useState('');
  const [scoutGuess, setScoutGuess] = useState(2);
  const [showRules, setShowRules] = useState(false);

  const playerOrder = room.playerOrder;
  const myName = room.players[uid]?.name || 'You';
  const nameOf = (pid) => room.players[pid]?.name || 'Player';
  const myHand = normalizeList(game.hands?.[uid]);
  const deck = normalizeList(game.deck);
  const faceUpRemoved = normalizeList(game.faceUpRemoved);
  const eliminatedInRound = normalizeList(game.eliminatedInRound);
  const protectedUids = normalizeList(game.protectedUids);
  const log = normalizeList(game.log);

  const elimSet = new Set(eliminatedInRound);
  const protSet = new Set(protectedUids);
  const amIAlive = !elimSet.has(uid);
  const isDeadSpectating = !amIAlive && game.phase === 'playing';
  const isMyTurn = game.phase === 'playing' && game.turnUid === uid && amIAlive;
  const mustPlayNoble = myHand.includes(7) && (myHand.includes(5) || myHand.includes(6));

  const validOpponents = useMemo(
    () => playerOrder.filter((pid) => pid !== uid && !elimSet.has(pid) && !protSet.has(pid)),
    [playerOrder, uid, eliminatedInRound, protectedUids]
  );

  const selectedValue = selectedIndex !== null ? myHand[selectedIndex] : null;
  const selectedMeta = useMemo(
    () => (selectedValue ? cardInfo(selectedValue) : null),
    [selectedValue]
  );

  // Auto-select sensible default target when picking a targeted card
  useEffect(() => {
    if (!selectedMeta) {
      setSelectedTargetUid('');
      return;
    }
    if (selectedMeta.value === 5) {
      setSelectedTargetUid(validOpponents[0] || uid);
    } else if ([1, 2, 3, 6].includes(selectedMeta.value)) {
      setSelectedTargetUid(validOpponents[0] || '');
    } else {
      setSelectedTargetUid('');
    }
  }, [selectedMeta?.value, validOpponents.join(','), uid]);

  useEffect(() => {
    if (!onActivity) return;
    if (!amIAlive && game.phase === 'playing') {
      onActivity('Out this round (watching)');
      return;
    }
    if (game.phase === 'playing') {
      onActivity(isMyTurn ? 'Choosing a card to play…' : `Waiting for ${room.players[game.turnUid]?.name}`);
    } else if (game.phase === 'round_end') {
      onActivity('Round complete');
    } else {
      onActivity(game.matchWinnerId === uid ? 'Won the court!' : 'Match finished');
    }
  }, [onActivity, amIAlive, game.phase, isMyTurn, game.turnUid, room.players, game.matchWinnerId, uid]);

  const prevPhaseRef = useRef(game.phase);
  useEffect(() => {
    if (
      (game.phase === 'round_end' || game.phase === 'finished') &&
      prevPhaseRef.current !== game.phase
    ) {
      playVictory();
    }
    prevPhaseRef.current = game.phase;
  }, [game.phase]);

  const handlePlaySelectedCard = async () => {
    if (!isMyTurn || selectedIndex === null) return;
    const cardVal = myHand[selectedIndex];
    if (!cardVal) return;
    if (mustPlayNoble && cardVal !== 7) return;
    playCardFlip();

    const chosenScoutGuess = scoutGuess;
    const chosenTarget = selectedTargetUid;
    setSelectedIndex(null);

    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'playing' || current.game.turnUid !== uid) {
        return current;
      }

      const g = current.game;
      const curDeck = [...normalizeList(g.deck)];
      const curHands = {};
      const curDiscards = {};
      for (const pid of current.playerOrder) {
        curHands[pid] = [...normalizeList(g.hands?.[pid])];
        curDiscards[pid] = [...normalizeList(g.discards?.[pid])];
      }
      const curElim = [...normalizeList(g.eliminatedInRound)];
      // Remove my own Shield now that my next turn happened
      let curProtected = normalizeList(g.protectedUids).filter((pid) => pid !== uid);
      const curLog = [...normalizeList(g.log)];
      const scores = { ...(g.scores || {}) };

      // Play selected card
      curHands[uid].splice(selectedIndex, 1);
      curDiscards[uid].push(cardVal);

      const meta = cardInfo(cardVal);
      const targetUid =
        chosenTarget && !curElim.includes(chosenTarget) && !curProtected.includes(chosenTarget)
          ? chosenTarget
          : '';
      const targetName = targetUid ? current.players[targetUid]?.name || 'Player' : '';

      let peekInfo = null;
      const eliminatePlayer = (loserUid) => {
        if (!curElim.includes(loserUid)) curElim.push(loserUid);
        const dropped = curHands[loserUid].pop();
        if (dropped !== undefined) curDiscards[loserUid].push(dropped);
        curProtected = curProtected.filter((p) => p !== loserUid);
      };

      if (cardVal === 8) {
        eliminatePlayer(uid);
        curLog.push(`${myName} discarded the Crown (8) and is eliminated!`);
      } else if (cardVal === 7) {
        curLog.push(`${myName} played Noble (7).`);
      } else if (cardVal === 4) {
        if (!curProtected.includes(uid)) curProtected.push(uid);
        curLog.push(`${myName} played Shield (4) and is protected until their next turn.`);
      } else if (cardVal === 1) {
        if (!targetUid) {
          curLog.push(`${myName} played Scout (1), but all opponents are Shielded.`);
        } else {
          const guessMeta = cardInfo(chosenScoutGuess);
          if (curHands[targetUid][0] === chosenScoutGuess) {
            eliminatePlayer(targetUid);
            curLog.push(
              `${myName} played Scout (1) on ${targetName} and guessed ${guessMeta.name} (${chosenScoutGuess}) — bullseye! ${targetName} is out!`
            );
          } else {
            curLog.push(
              `${myName} played Scout (1) on ${targetName} and guessed ${guessMeta.name} (${chosenScoutGuess}) — miss.`
            );
          }
        }
      } else if (cardVal === 2) {
        if (!targetUid) {
          curLog.push(`${myName} played Spy (2), but all opponents are Shielded.`);
        } else {
          peekInfo = {
            viewerUid: uid,
            targetName,
            cardValue: curHands[targetUid][0],
          };
          curLog.push(`${myName} played Spy (2) and secretly peeked at ${targetName}’s card.`);
        }
      } else if (cardVal === 3) {
        if (!targetUid) {
          curLog.push(`${myName} played Duelist (3), but all opponents are Shielded.`);
        } else {
          const myVal = curHands[uid][0];
          const oppVal = curHands[targetUid][0];
          if (myVal > oppVal) {
            eliminatePlayer(targetUid);
            curLog.push(
              `${myName} dueled ${targetName} with Duelist (3) — ${targetName} held a lower card and is out!`
            );
          } else if (oppVal > myVal) {
            eliminatePlayer(uid);
            curLog.push(
              `${myName} dueled ${targetName} with Duelist (3) — ${myName} held a lower card and is out!`
            );
          } else {
            curLog.push(`${myName} dueled ${targetName} with Duelist (3) — tie! Both survive.`);
          }
        }
      } else if (cardVal === 5) {
        const courierTarget =
          chosenTarget === uid || !targetUid ? uid : targetUid;
        const cName = current.players[courierTarget]?.name || 'Player';
        const discarded = curHands[courierTarget].pop();
        if (discarded !== undefined) curDiscards[courierTarget].push(discarded);
        if (discarded === 8) {
          eliminatePlayer(courierTarget);
          curLog.push(
            `${myName} used Courier (5) on ${cName} — forced them to discard Crown (8)! ${cName} is out!`
          );
        } else {
          const replacement = curDeck.length > 0 ? curDeck.pop() : g.burnedHidden;
          if (replacement !== undefined) curHands[courierTarget].push(replacement);
          curLog.push(
            `${myName} played Courier (5) on ${cName} (discarded ${cardInfo(discarded).name}) and made them draw.`
          );
        }
      } else if (cardVal === 6) {
        if (!targetUid) {
          curLog.push(`${myName} played Trickster (6), but all opponents are Shielded.`);
        } else {
          const myLeft = curHands[uid][0];
          const oppLeft = curHands[targetUid][0];
          curHands[uid][0] = oppLeft;
          curHands[targetUid][0] = myLeft;
          curLog.push(`${myName} played Trickster (6) and swapped hands with ${targetName}!`);
        }
      }

      // Check round end: 1 survivor left OR deck empty showdown
      const survivors = current.playerOrder.filter((pid) => !curElim.includes(pid));
      let roundWinnerId = null;
      let roundReason = '';

      if (survivors.length === 1) {
        roundWinnerId = survivors[0];
        roundReason = `${current.players[roundWinnerId]?.name} is the last player standing!`;
        curLog.push(roundReason);
      } else if (curDeck.length === 0) {
        let bestVal = -1;
        let bestIds = [];
        for (const pid of survivors) {
          const v = curHands[pid][0] || 0;
          if (v > bestVal) {
            bestVal = v;
            bestIds = [pid];
          } else if (v === bestVal) {
            bestIds.push(pid);
          }
        }
        if (bestIds.length === 1) {
          roundWinnerId = bestIds[0];
          roundReason = `Deck empty showdown! ${current.players[roundWinnerId]?.name} held the highest card: ${cardInfo(bestVal).name} (${bestVal}).`;
        } else {
          roundWinnerId = 'tie';
          roundReason = `Deck empty showdown — tied at ${cardInfo(bestVal).name} (${bestVal})!`;
        }
        curLog.push(roundReason);
      }

      const nextWordbook = mergeWordsIntoWordbook(current.wordbook, [
        { word: meta.name, def: meta.def, example: meta.example, level: 'Bluff Cards' },
      ]);

      if (roundWinnerId) {
        if (roundWinnerId !== 'tie') {
          scores[roundWinnerId] = (scores[roundWinnerId] || 0) + 1;
        }
        const matchWinnerId =
          roundWinnerId !== 'tie' && scores[roundWinnerId] >= TARGET_TOKENS
            ? roundWinnerId
            : null;
        return {
          ...current,
          wordbook: nextWordbook,
          game: {
            ...g,
            phase: matchWinnerId ? 'finished' : 'round_end',
            scores,
            deck: curDeck,
            hands: curHands,
            discards: curDiscards,
            eliminatedInRound: curElim,
            protectedUids: [],
            peekInfo: null,
            lastPlayed: { value: cardVal, by: uid },
            roundWinnerId,
            roundReason,
            matchWinnerId,
            log: curLog.slice(-14),
          },
        };
      }

      // Advance turn clockwise to next surviving player & draw their card
      const nextTurnUid = getNextAliveUid(current.playerOrder, curElim, uid);
      curProtected = curProtected.filter((p) => p !== nextTurnUid);
      const nextDraw = curDeck.pop();
      if (nextDraw !== undefined) {
        curHands[nextTurnUid].push(nextDraw);
      }

      return {
        ...current,
        wordbook: nextWordbook,
        game: {
          ...g,
          turnUid: nextTurnUid,
          deck: curDeck,
          hands: curHands,
          discards: curDiscards,
          eliminatedInRound: curElim,
          protectedUids: curProtected,
          peekInfo,
          lastPlayed: { value: cardVal, by: uid },
          log: curLog.slice(-14),
        },
      };
    });
  };

  const handleNextRound = async () => {
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game) return current;
      const starter =
        current.game.roundWinnerId && current.game.roundWinnerId !== 'tie'
          ? current.game.roundWinnerId
          : current.playerOrder[0];
      return {
        ...current,
        game: dealNewRound(
          current.playerOrder,
          current.game.scores,
          starter,
          (current.game.round || 1) + 1
        ),
      };
    });
  };

  const handlePlayAgain = async () => {
    await updateRoomPublic(room.code, (current) => {
      const promoted = promoteSpectators(current);
      return {
        ...promoted,
        game: createInitialBluffState(promoted.playerOrder),
      };
    });
  };

  const needsOpponentTarget =
    selectedMeta && [1, 2, 3, 6].includes(selectedMeta.value) && validOpponents.length > 0;
  const isCourier = selectedMeta?.value === 5;

  return (
    <section className="card game-stage">
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="calm-game-name">Minimal Bluff Cards</span>
          <span className="pill pill-soft">
            Round {game.round} · First to {TARGET_TOKENS}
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
          <strong>The 16-Card Deck (2–4 Players):</strong> On your turn you hold 2 cards and play 1.
          Win a round by being the last survivor or holding the highest card when the deck empties.
          First to <strong>{TARGET_TOKENS} tokens</strong> wins!
          <div className="card-guide-grid">
            {BLUFF_CARDS.map((c) => (
              <div key={c.value} className="guide-item">
                <strong>
                  {c.value} · {c.name} (×{c.count}):
                </strong>{' '}
                {c.short}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ELIMINATED THIS ROUND: LIVE VISUAL SPECTATOR VIEW (STILL SEATED FOR NEXT ROUND) */}
      {isDeadSpectating && (
        <BluffCardsSpectator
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

      {/* HOLD'EM GREEN ROUND POKER TABLE: ROYAL COURT SEATS + CENTER DECK */}
      {!isDeadSpectating && (
        <PokerTableStage
          playerOrder={playerOrder}
          anchorUid={uid}
          railLabel={`ROUND ${game.round} · FIRST TO ${TARGET_TOKENS} ★`}
          className="is-bluff-table"
          renderSeat={(pid, { origIdx, isAnchor }) => {
            const pName = room.players[pid]?.name || 'Player';
            const isOut = elimSet.has(pid);
            const isShielded = protSet.has(pid);
            const isTurn = game.phase === 'playing' && game.turnUid === pid;
            const pDiscards = normalizeList(game.discards?.[pid]);
            const pTokens = game.scores?.[pid] || 0;
            const lastDiscard = pDiscards[pDiscards.length - 1];

            return (
              <div
                className={`poker-seat-pod ${isOut ? 'is-eliminated' : ''} ${
                  isTurn ? 'is-active-turn' : ''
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
                      <span className="poker-stars">
                        {'★'.repeat(Math.min(TARGET_TOKENS, pTokens))}
                        {'☆'.repeat(Math.max(0, TARGET_TOKENS - pTokens))}
                      </span>
                      {isOut ? (
                        <span className="poker-badge is-danger">Out</span>
                      ) : isShielded ? (
                        <span className="poker-badge is-safe">🛡</span>
                      ) : isTurn ? (
                        <span className="poker-badge is-turn">Turn</span>
                      ) : null}
                    </div>
                  </div>
                </div>
                {pDiscards.length > 0 && (
                  <div className="poker-discard-line">
                    Last: <strong>{cardInfo(lastDiscard).name} ({lastDiscard})</strong>
                    {pDiscards.length > 1 ? ` · ${pDiscards.length} played` : ''}
                  </div>
                )}
              </div>
            );
          }}
        >
          {game.phase === 'playing' ? (
            <div className="ec-table-center is-on-felt">
              <div className="ec-deck-box">
                <div className="pile-deck-stack" aria-hidden="true">
                  {deck.length > 0 ? (
                    <>
                      <span className="pile-stack-layer is-back" />
                      <LiarsCardArt cardKey="BACK" />
                      <span className="pile-count-badge">{deck.length}</span>
                    </>
                  ) : (
                    <div className="pile-table-emblem">0</div>
                  )}
                </div>
                <div className="ec-deck-info">
                  <div className="display-title pile-title">Court Deck ({deck.length})</div>
                  <p className="muted-tiny">
                    {isMyTurn
                      ? 'Your turn — play 1 card below!'
                      : `Waiting for ${room.players[game.turnUid]?.name}…`}
                  </p>
                  {game.peekInfo && game.peekInfo.viewerUid === uid && (
                    <div className="ec-known-bomb-badge">
                      🔎 Spy: <strong>{game.peekInfo.targetName}</strong> holds{' '}
                      <strong>
                        {cardInfo(game.peekInfo.cardValue).name} ({game.peekInfo.cardValue})
                      </strong>
                    </div>
                  )}
                </div>
              </div>

              {game.lastPlayed ? (
                (() => {
                  const lpInfo = cardInfo(game.lastPlayed.value);
                  return (
                    <div className="ec-discard-box">
                      <span className="muted-tiny">
                        Last Played · {nameOf(game.lastPlayed.by)}
                      </span>
                      <div className="play-card is-table-card">
                        <div className="play-card-top">
                          <span className="play-card-num">{lpInfo.value}</span>
                        </div>
                        <div className="play-card-art">
                          <BluffCardArt value={lpInfo.value} />
                        </div>
                        <div className="display-title play-card-name">{lpInfo.name}</div>
                        <p className="play-card-desc">{lpInfo.short}</p>
                      </div>
                    </div>
                  );
                })()
              ) : faceUpRemoved.length > 0 ? (
                <div className="ec-discard-box">
                  <span className="muted-tiny">Set Aside Face-Up</span>
                  <div className="poker-aside-chips">
                    {faceUpRemoved.map((v, i) => (
                      <span key={`${v}-${i}`} className="pill pill-soft">
                        {cardInfo(v).name} ({v})
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="poker-center-summary">
              <span className="pill pill-warm">
                {game.phase === 'finished'
                  ? game.matchWinnerId === uid
                    ? '👑 Match Winner!'
                    : `👑 ${room.players[game.matchWinnerId]?.name} Won the Match!`
                  : game.roundWinnerId === 'tie'
                  ? '🤝 Round Tied'
                  : game.roundWinnerId === uid
                  ? '★ You Won the Round!'
                  : `★ ${room.players[game.roundWinnerId]?.name} Won the Round`}
              </span>
              <p className="muted-tiny" style={{ margin: 0 }}>
                {game.roundReason}
              </p>
              <div className="poker-reveal-hands">
                {playerOrder.map((pid) => {
                  const held = normalizeList(game.hands?.[pid])[0];
                  const info = held ? cardInfo(held) : null;
                  return (
                    <span key={pid} className="poker-reveal-chip">
                      <strong>{room.players[pid]?.name}:</strong>{' '}
                      {info ? `${info.name} (${info.value})` : 'Out'}
                    </span>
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
                    Deal Round {game.round + 1}
                  </button>
                )}
                <button type="button" className="btn btn-secondary" onClick={onExitToLobby}>
                  Café Lounge
                </button>
              </div>
            </div>
          )}
        </PokerTableStage>
      )}

      {game.phase === 'playing' && !isDeadSpectating && (
          <>
            <div>
              <div className="trail-heading">
                Your Hand{' '}
                {isMyTurn
                  ? '— Tap a card to play'
                  : `— Waiting for ${room.players[game.turnUid]?.name}`}
              </div>
              {mustPlayNoble && isMyTurn && (
                <p className="error-text">
                  Noble Rule: Holding Noble (7) with Courier (5) or Trickster (6) means you must
                  play Noble (7).
                </p>
              )}
              <div className="hand-row">
                {myHand.map((val, idx) => {
                  const info = cardInfo(val);
                  const lockedOut = !isMyTurn || (mustPlayNoble && val !== 7);
                  const isSelected = selectedIndex === idx;
                  return (
                    <div
                      key={`${val}-${idx}`}
                      className={`play-card ${isSelected ? 'is-selected' : ''} ${
                        lockedOut ? 'is-locked' : ''
                      }`}
                      onClick={() => !lockedOut && setSelectedIndex(isSelected ? null : idx)}
                      role={!lockedOut ? 'button' : undefined}
                      tabIndex={!lockedOut ? 0 : undefined}
                      onKeyDown={(e) =>
                        e.key === 'Enter' && !lockedOut && setSelectedIndex(isSelected ? null : idx)
                      }
                    >
                      <div className="play-card-top">
                        <span className="play-card-num">{info.value}</span>
                        <button
                          type="button"
                          className="mini-info-btn"
                          title={`Meaning of ${info.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectWord({
                              word: info.name,
                              def: info.def,
                              example: info.example,
                              level: 'Bluff Cards',
                            });
                          }}
                        >
                          ?
                        </button>
                      </div>
                      <div className="play-card-art">
                        <BluffCardArt value={info.value} />
                      </div>
                      <div className="display-title play-card-name">{info.name}</div>
                      <p className="play-card-desc">{info.short}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {isMyTurn && selectedMeta && (
              <div className="action-panel">
                <p className="action-prompt">
                  Play{' '}
                  <strong>
                    {selectedMeta.name} ({selectedMeta.value})
                  </strong>
                  :
                </p>

                {needsOpponentTarget && validOpponents.length > 1 && (
                  <div className="sub-actions">
                    <span className="muted-tiny">Target:</span>
                    {validOpponents.map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        className={`btn btn-sm ${
                          selectedTargetUid === pid ? 'btn-primary' : 'btn-secondary'
                        }`}
                        onClick={() => setSelectedTargetUid(pid)}
                      >
                        {room.players[pid]?.name}
                      </button>
                    ))}
                  </div>
                )}

                {isCourier && (
                  <div className="sub-actions">
                    <span className="muted-tiny">Target:</span>
                    {validOpponents.map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        className={`btn btn-sm ${
                          selectedTargetUid === pid ? 'btn-primary' : 'btn-secondary'
                        }`}
                        onClick={() => setSelectedTargetUid(pid)}
                      >
                        {room.players[pid]?.name}
                      </button>
                    ))}
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        selectedTargetUid === uid ? 'btn-primary' : 'btn-secondary'
                      }`}
                      onClick={() => setSelectedTargetUid(uid)}
                    >
                      Yourself
                    </button>
                  </div>
                )}

                {selectedMeta.value === 1 && validOpponents.length > 0 && (
                  <div className="inline-form">
                    <select
                      className="input"
                      value={scoutGuess}
                      onChange={(e) => setScoutGuess(Number(e.target.value))}
                    >
                      {BLUFF_CARDS.filter((c) => c.value >= 2).map((c) => (
                        <option key={c.value} value={c.value}>
                          Guess {c.value} — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedMeta.value === 8 && (
                  <p className="error-text">
                    Warning: Discarding Crown (8) eliminates you from this round immediately!
                  </p>
                )}

                <div className="summary-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handlePlaySelectedCard}
                  >
                    Play {selectedMeta.name} ({selectedMeta.value})
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setSelectedIndex(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </>
      )}

      {/* Round end / finished summary now rendered inside the green poker table center */}

      {log.length > 0 && !isDeadSpectating && (
        <div className="trail-box">
          <div className="trail-heading">Round Log</div>
          <div className="compact-log">
            {log.map((line, idx) => (
              <div key={idx} className="muted-tiny">
                • {line}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
