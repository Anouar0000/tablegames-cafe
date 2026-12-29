import React, { useEffect, useRef, useState } from 'react';
import { shuffleArray } from '../data/morePacks';
import { promoteSpectators, updateRoomPublic } from '../lib/roomStore';
import { ExplodingCatCardArt } from '../components/TabletopArt';
import { ExplodingCatsSpectator } from '../components/SpectatorStage';
import { PokerTableStage } from '../components/PokerTableStage';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { EC_CARD_META } from '../data/explodingCatsMeta';
import {
  playBomb,
  playCardFlip,
  playDefuse,
  playNope,
  playVictory,
} from '../lib/soundFx';

export { EC_CARD_META };

const NOPE_WINDOW_MS = 5500;

function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((v) => v !== undefined && v !== null);
  return Object.values(val);
}

function getNextAliveUid(order, eliminatedList, afterUid, direction = 1) {
  const elimSet = new Set(eliminatedList || []);
  const len = order.length;
  const startIdx = Math.max(0, order.indexOf(afterUid));
  const step = direction >= 0 ? 1 : -1;
  for (let offset = 1; offset <= len; offset += 1) {
    const idx = (startIdx + offset * step + len * 4) % len;
    const candidate = order[idx];
    if (!elimSet.has(candidate)) return candidate;
  }
  return order.find((pid) => !elimSet.has(pid)) || order[0];
}

function formatBombSlot(idx, deckLen) {
  if (idx <= 0) return '#1 (VERY TOP!)';
  if (deckLen > 1 && idx >= deckLen - 1) return `#${deckLen} (Bottom)`;
  return `#${idx + 1} from top`;
}

// Pure helper: resolves drawing 1 card from top or bottom for `actorUid`
function applyDrawCard(current, actorUid, fromBottom = false) {
  const g = current.game;
  const curDeck = [...normalizeList(g.deck)];
  const curDiscard = [...normalizeList(g.discardPile)];
  const curElim = [...normalizeList(g.eliminated)];
  const curHands = {};
  for (const pid of current.playerOrder) {
    curHands[pid] = [...normalizeList(g.hands?.[pid])];
  }
  const curLog = [...normalizeList(g.log)];
  const actorName = current.players[actorUid]?.name || 'Player';

  if (curDeck.length === 0) {
    const nextUid = getNextAliveUid(current.playerOrder, curElim, actorUid, g.direction || 1);
    return {
      ...current,
      game: {
        ...g,
        phase: 'playing',
        turnUid: nextUid,
        turnsRemaining: 1,
        hands: curHands,
        discardPile: curDiscard.slice(-20),
        lastPlacedBombNotice: null,
        pendingAction: null,
        peekInfo: null,
      },
    };
  }

  const drawn = fromBottom ? curDeck.pop() : curDeck.shift();

  // 1. Exploding Cat drawn!
  if (drawn === 'BOMB') {
    const defuseIdx = curHands[actorUid].indexOf('DEFUSE');
    if (defuseIdx !== -1) {
      curHands[actorUid].splice(defuseIdx, 1);
      curDiscard.push('DEFUSE');
      curLog.push(
        `🧶 ${actorName} drew an EXPLODING CAT${fromBottom ? ' from the bottom' : ''} — and DEFUSED IT!`
      );
      return {
        ...current,
        game: {
          ...g,
          phase: 'defuse',
          hands: curHands,
          deck: curDeck,
          discardPile: curDiscard.slice(-20),
          lastPlacedBombNotice: null,
          pendingAction: null,
          pendingDefuse: { uid: actorUid },
          peekInfo: null,
          log: curLog.slice(-14),
        },
      };
    }

    // BOOM -> eliminated!
    curDiscard.push('BOMB');
    curHands[actorUid] = [];
    const nextElim = curElim.includes(actorUid) ? curElim : [...curElim, actorUid];
    const survivors = current.playerOrder.filter((pid) => !nextElim.includes(pid));
    const matchOver = survivors.length <= 1;

    curLog.push(
      matchOver
        ? `💥 ${actorName} drew an EXPLODING CAT with no Defuse! ${
            current.players[survivors[0]]?.name
          } is the last survivor!`
        : `💥 ${actorName} drew an EXPLODING CAT with no Defuse and exploded! (${survivors.length} left)`
    );

    const nextUid = matchOver
      ? null
      : getNextAliveUid(current.playerOrder, nextElim, actorUid, g.direction || 1);

    return {
      ...current,
      game: {
        ...g,
        phase: matchOver ? 'finished' : 'playing',
        turnUid: nextUid,
        turnsRemaining: 1,
        hands: curHands,
        deck: curDeck,
        discardPile: curDiscard.slice(-20),
        lastPlacedBombNotice: null,
        eliminated: nextElim,
        pendingAction: null,
        peekInfo: null,
        winnerId: matchOver ? survivors[0] || null : null,
        log: curLog.slice(-14),
      },
    };
  }

  // 2. Safe card drawn!
  curHands[actorUid].push(drawn);
  const leftTurns = Math.max(0, (g.turnsRemaining || 1) - 1);
  const nextUid =
    leftTurns > 0
      ? actorUid
      : getNextAliveUid(current.playerOrder, curElim, actorUid, g.direction || 1);
  const nextTurns = leftTurns > 0 ? leftTurns : 1;

  curLog.push(
    `${actorName} drew a safe card${fromBottom ? ' from the bottom' : ''}.${
      leftTurns > 0 ? ` (${leftTurns} turn${leftTurns > 1 ? 's' : ''} left!)` : ''
    }`
  );

  return {
    ...current,
    game: {
      ...g,
      phase: 'playing',
      turnUid: nextUid,
      turnsRemaining: nextTurns,
      hands: curHands,
      deck: curDeck,
      discardPile: curDiscard.slice(-20),
      lastPlacedBombNotice: null,
      pendingAction: null,
      peekInfo: null,
      log: curLog.slice(-14),
    },
  };
}

// Pure helper: resolves a pendingAction after the Nope! window closes
function applyResolvedAction(current) {
  const g = current?.game;
  if (!g || g.phase !== 'nope_window' || !g.pendingAction) return current;

  const pa = g.pendingAction;
  const actorUid = pa.by;
  const actorName = current.players[actorUid]?.name || 'Player';
  const curDeck = [...normalizeList(g.deck)];
  const curDiscard = [...normalizeList(g.discardPile)];
  const curElim = [...normalizeList(g.eliminated)];
  const curHands = {};
  for (const pid of current.playerOrder) {
    curHands[pid] = [...normalizeList(g.hands?.[pid])];
  }
  const curLog = [...normalizeList(g.log)];

  // Odd number of Nopes -> Action CANCELLED!
  if ((pa.nopeCount || 0) % 2 === 1) {
    curLog.push(
      `🚫 ${EC_CARD_META[pa.cardType]?.name || pa.cardType} was CANCELLED by Nope! Still ${actorName}’s turn.`
    );
    return {
      ...current,
      game: {
        ...g,
        phase: 'playing',
        pendingAction: null,
        log: curLog.slice(-14),
      },
    };
  }

  // Even number of Nopes (0, 2, 4...) -> Execute the action!
  if (pa.isPair) {
    const tgt = pa.targetUid;
    if (tgt && curHands[tgt] && curHands[tgt].length > 0) {
      const stealPos = Math.floor(Math.random() * curHands[tgt].length);
      const [stolen] = curHands[tgt].splice(stealPos, 1);
      curHands[actorUid].push(stolen);
      curLog.push(
        `🐾 ${actorName} stole a random card from ${current.players[tgt]?.name}!`
      );
    }
    return {
      ...current,
      game: {
        ...g,
        phase: 'playing',
        hands: curHands,
        pendingAction: null,
        log: curLog.slice(-14),
      },
    };
  }

  if (pa.cardType === 'DRAW_BOTTOM') {
    return applyDrawCard(current, actorUid, true);
  }

  if (pa.cardType === 'SKIP') {
    const left = Math.max(0, (g.turnsRemaining || 1) - 1);
    const nextUid =
      left > 0
        ? actorUid
        : getNextAliveUid(current.playerOrder, curElim, actorUid, g.direction || 1);
    curLog.push(`⏭ ${actorName} skipped drawing!${left > 0 ? ` (${left} turn left)` : ''}`);
    return {
      ...current,
      game: {
        ...g,
        phase: 'playing',
        turnUid: nextUid,
        turnsRemaining: left > 0 ? left : 1,
        lastPlacedBombNotice: null,
        pendingAction: null,
        peekInfo: null,
        log: curLog.slice(-14),
      },
    };
  }

  if (pa.cardType === 'REVERSE') {
    const nextDir = (g.direction || 1) * -1;
    const left = Math.max(0, (g.turnsRemaining || 1) - 1);
    const nextUid =
      left > 0 ? actorUid : getNextAliveUid(current.playerOrder, curElim, actorUid, nextDir);
    curLog.push(
      `↩ Direction reversed (${nextDir > 0 ? 'clockwise' : 'counter-clockwise'})!`
    );
    return {
      ...current,
      game: {
        ...g,
        phase: 'playing',
        direction: nextDir,
        turnUid: nextUid,
        turnsRemaining: left > 0 ? left : 1,
        lastPlacedBombNotice: null,
        pendingAction: null,
        peekInfo: null,
        log: curLog.slice(-14),
      },
    };
  }

  if (pa.cardType === 'ATTACK') {
    const curTurns = g.turnsRemaining || 1;
    const stackedTurns = curTurns === 1 ? 2 : curTurns + 2;
    const nextUid = getNextAliveUid(current.playerOrder, curElim, actorUid, g.direction || 1);
    curLog.push(
      `⚡ ATTACK lands! ${current.players[nextUid]?.name} must take ${stackedTurns} turns!`
    );
    return {
      ...current,
      game: {
        ...g,
        phase: 'playing',
        turnUid: nextUid,
        turnsRemaining: stackedTurns,
        lastPlacedBombNotice: null,
        pendingAction: null,
        peekInfo: null,
        log: curLog.slice(-14),
      },
    };
  }

  if (pa.cardType === 'SEE_FUTURE') {
    const top3 = curDeck.slice(0, 3);
    curLog.push(`🔮 ${actorName} peeked at the top ${top3.length} cards of the deck!`);
    return {
      ...current,
      game: {
        ...g,
        phase: 'playing',
        pendingAction: null,
        peekInfo: { viewerUid: actorUid, cards: top3 },
        log: curLog.slice(-14),
      },
    };
  }

  if (pa.cardType === 'SHUFFLE') {
    const shuffled = shuffleArray(curDeck);
    curLog.push(`🔀 ${actorName} shuffled the draw deck!`);
    return {
      ...current,
      game: {
        ...g,
        phase: 'playing',
        deck: shuffled,
        lastPlacedBombNotice: null,
        pendingAction: null,
        peekInfo: null,
        log: curLog.slice(-14),
      },
    };
  }

  if (pa.cardType === 'FAVOR') {
    const tgt = pa.targetUid;
    if (!tgt || !curHands[tgt] || curHands[tgt].length === 0) {
      return {
        ...current,
        game: {
          ...g,
          phase: 'playing',
          pendingAction: null,
        },
      };
    }
    return {
      ...current,
      game: {
        ...g,
        phase: 'favor',
        pendingAction: null,
        pendingFavor: { requesterUid: actorUid, targetUid: tgt },
        discardPile: curDiscard.slice(-20),
        log: curLog.slice(-14),
      },
    };
  }

  return {
    ...current,
    game: {
      ...g,
      phase: 'playing',
      pendingAction: null,
    },
  };
}

function buildExplodingCatsMatch(playerOrder, publicBombPlacement = false) {
  const count = playerOrder.length;
  const isLargeTable = count >= 6;

  // 2–5P: 6 total Defuse (1 per player, rest in deck), 4 Nope, 4 See Future, 3 of every other Action, 4×4 Pair Seals
  // 6–8P: 10 total Defuse (1 per player, rest in deck), 7 Nope, 7 See Future, 5 of every other Action, 5×5 Pair Seals (+ Matcha Seal)
  const totalDefuses = isLargeTable ? 10 : 6;
  const nopeCount = isLargeTable ? 7 : 4;
  const futureCount = isLargeTable ? 7 : 4;
  const actionCount = isLargeTable ? 5 : 3;
  const catCopies = isLargeTable ? 5 : 4;
  const catBreeds = isLargeTable
    ? ['CAT_BARISTA', 'CAT_CROISSANT', 'CAT_WIZARD', 'CAT_NAP', 'CAT_MATCHA']
    : ['CAT_BARISTA', 'CAT_CROISSANT', 'CAT_WIZARD', 'CAT_NAP'];

  const baseDeck = shuffleArray([
    ...Array(nopeCount).fill('NOPE'),
    ...Array(futureCount).fill('SEE_FUTURE'),
    ...Array(actionCount).fill('SKIP'),
    ...Array(actionCount).fill('ATTACK'),
    ...Array(actionCount).fill('REVERSE'),
    ...Array(actionCount).fill('SHUFFLE'),
    ...Array(actionCount).fill('DRAW_BOTTOM'),
    ...Array(actionCount).fill('FAVOR'),
    ...catBreeds.flatMap((breed) => Array(catCopies).fill(breed)),
  ]);

  const hands = {};
  let cursor = 0;
  for (const pid of playerOrder) {
    const dealt = baseDeck.slice(cursor, cursor + 7);
    cursor += 7;
    hands[pid] = ['DEFUSE', ...dealt];
  }

  const remainingBase = baseDeck.slice(cursor);
  const bombCount = Math.max(1, count - 1);
  const extraDefuses = Math.max(0, totalDefuses - count);
  const deck = shuffleArray([
    ...remainingBase,
    ...Array(bombCount).fill('BOMB'),
    ...Array(extraDefuses).fill('DEFUSE'),
  ]);

  const starterUid = shuffleArray(playerOrder)[0] || playerOrder[0];

  return {
    type: 'exploding-cats',
    matchId: 'ec-' + Date.now(),
    phase: 'playing', // 'setup' | 'playing' | 'nope_window' | 'favor' | 'defuse' | 'finished'
    publicBombPlacement: Boolean(publicBombPlacement),
    lastPlacedBombNotice: null,
    turnUid: starterUid,
    direction: 1,
    turnsRemaining: 1,
    hands,
    deck,
    discardPile: [],
    eliminated: [],
    pendingAction: null,
    pendingFavor: null,
    pendingDefuse: null,
    peekInfo: null,
    winnerId: null,
    log: [
      `Match started with ${count} players and ${bombCount} Exploding Cat${
        bombCount > 1 ? 's' : ''
      } hidden in the deck!${
        publicBombPlacement ? ' (👁 Open Bomb Placement ON)' : ''
      }`,
    ],
  };
}

export function createInitialExplodingCatsState(playerOrder, publicBombPlacement = false) {
  return {
    type: 'exploding-cats',
    matchId: 'ec-' + Date.now(),
    phase: 'setup',
    publicBombPlacement: Boolean(publicBombPlacement),
    lastPlacedBombNotice: null,
    turnUid: playerOrder[0] || null,
    direction: 1,
    turnsRemaining: 1,
    hands: {},
    deck: [],
    discardPile: [],
    eliminated: [],
    pendingAction: null,
    pendingFavor: null,
    pendingDefuse: null,
    peekInfo: null,
    winnerId: null,
    log: [],
  };
}

export function ExplodingCatsGame({ room, uid, onInspectWord, onExitToLobby, onActivity }) {
  const game = room.game;
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [infoIdx, setInfoIdx] = useState(null);
  const [targetUid, setTargetUid] = useState('');
  const [showRules, setShowRules] = useState(false);
  const [nopeMsLeft, setNopeMsLeft] = useState(NOPE_WINDOW_MS);
  const [peekDismissedSig, setPeekDismissedSig] = useState('');
  const [bombSpotChoice, setBombSpotChoice] = useState('1');

  const playerOrder = room.playerOrder;
  const eliminated = normalizeList(game.eliminated);
  const elimSet = new Set(eliminated);
  const alivePlayers = playerOrder.filter((pid) => !elimSet.has(pid));
  const amIAlive = !elimSet.has(uid);
  const isDeadSpectating = !amIAlive && game.phase !== 'setup' && game.phase !== 'finished';

  const deck = normalizeList(game.deck);
  const discardPile = normalizeList(game.discardPile);
  const log = normalizeList(game.log);
  const myHand = normalizeList(game.hands?.[uid]);
  const myName = room.players[uid]?.name || 'You';
  const nameOf = (pid) => room.players[pid]?.name || 'Player';

  const isMyTurn = game.phase === 'playing' && game.turnUid === uid && amIAlive;
  const isMyFavorToGive = game.phase === 'favor' && game.pendingFavor?.targetUid === uid;
  const isMyDefuse = game.phase === 'defuse' && game.pendingDefuse?.uid === uid;
  const myNopeCount = myHand.filter((c) => c === 'NOPE').length;

  const pa = game.phase === 'nope_window' ? game.pendingAction : null;
  const paPassed = normalizeList(pa?.passedUids);
  const iPassedNope = paPassed.includes(uid);
  const isActionCancelled = Boolean(pa && (pa.nopeCount || 0) % 2 === 1);
  const canINopeNow = Boolean(
    pa &&
      amIAlive &&
      myNopeCount > 0 &&
      !(pa.nopeCount === 0 && pa.by === uid) &&
      pa.lastNoperUid !== uid
  );

  const bombsInDeck = deck.filter((c) => c === 'BOMB').length;
  const lastPlacedBombNotice = game.lastPlacedBombNotice || null;
  const topDiscard = discardPile[discardPile.length - 1] || null;

  const selectedCard = selectedIdx !== null ? myHand[selectedIdx] : null;
  const selectedMeta = selectedCard ? EC_CARD_META[selectedCard] : null;
  const matchingCatCount =
    selectedMeta?.kind === 'cat' ? myHand.filter((c) => c === selectedCard).length : 0;
  const canPlayCatPair = selectedMeta?.kind === 'cat' && matchingCatCount >= 2;

  const stealableOpponents = alivePlayers.filter(
    (pid) => pid !== uid && normalizeList(game.hands?.[pid]).length > 0
  );

  // Reset selection on turn/phase change
  useEffect(() => {
    setSelectedIdx(null);
    setInfoIdx(null);
    setTargetUid('');
    if (game.phase === 'defuse') {
      setBombSpotChoice(deck.length > 0 ? '1' : '0');
    }
  }, [game.phase, game.turnUid, myHand.length]);

  // Close compact card context menu / info bubble when clicking outside any card slot
  useEffect(() => {
    if (selectedIdx === null && infoIdx === null) return undefined;
    const onDocClick = (e) => {
      if (!e.target.closest('.ec-card-slot')) {
        setSelectedIdx(null);
        setInfoIdx(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [selectedIdx, infoIdx]);

  // Reactive tabletop sounds for everyone at the table
  const prevElimLenRef = useRef(eliminated.length);
  const prevPhaseRef = useRef(game.phase);
  const prevNopeRef = useRef(pa?.nopeCount || 0);

  useEffect(() => {
    if (eliminated.length > prevElimLenRef.current) {
      playBomb();
    }
    prevElimLenRef.current = eliminated.length;
  }, [eliminated.length]);

  useEffect(() => {
    if (game.phase === 'defuse' && prevPhaseRef.current !== 'defuse') {
      playDefuse();
    } else if (game.phase === 'finished' && prevPhaseRef.current !== 'finished') {
      playVictory();
    }
    prevPhaseRef.current = game.phase;
  }, [game.phase]);

  useEffect(() => {
    const curNope = pa?.nopeCount || 0;
    if (curNope > prevNopeRef.current) {
      playNope();
    }
    prevNopeRef.current = curNope;
  }, [pa?.nopeCount]);

  // Auto-select first valid opponent when playing Favor or Cat Pair
  useEffect(() => {
    if (
      (selectedCard === 'FAVOR' || canPlayCatPair) &&
      stealableOpponents.length > 0 &&
      !stealableOpponents.includes(targetUid)
    ) {
      setTargetUid(stealableOpponents[0]);
    }
  }, [selectedCard, canPlayCatPair, stealableOpponents, targetUid]);

  // Countdown + Auto-Resolve for the Nope! window
  const handleResolveNopeWindow = async () => {
    await updateRoomPublic(room.code, (current) => applyResolvedAction(current));
  };

  useEffect(() => {
    if (game.phase !== 'nope_window' || !pa?.expiresAt) {
      setNopeMsLeft(NOPE_WINDOW_MS);
      return;
    }

    let resolvedTriggered = false;
    const tick = () => {
      const remaining = Math.max(0, pa.expiresAt - Date.now());
      setNopeMsLeft(remaining);
      if (remaining === 0 && !resolvedTriggered && amIAlive) {
        // Primary resolver is the actor; other alive players back up 600ms later in case of lag
        const isPrimary = pa.by === uid;
        const overdue = Date.now() - pa.expiresAt;
        if (isPrimary || overdue >= 600) {
          resolvedTriggered = true;
          handleResolveNopeWindow();
        }
      }
    };

    tick();
    const interval = setInterval(tick, 150);
    return () => clearInterval(interval);
  }, [game.phase, pa?.id, pa?.nopeCount, pa?.expiresAt, amIAlive, uid]);

  // Live Presence Activity
  useEffect(() => {
    if (!onActivity) return;
    if (!amIAlive) {
      onActivity('Exploded 💥 (watching)');
      return;
    }
    if (game.phase === 'setup') {
      onActivity('Choosing match rules…');
    } else if (game.phase === 'nope_window') {
      onActivity(canINopeNow ? 'Eyeing a Nope! card…' : 'Waiting on Nope window…');
    } else if (game.phase === 'defuse') {
      onActivity(isMyDefuse ? 'Hiding the Exploding Cat…' : 'Holding breath…');
    } else if (game.phase === 'favor') {
      onActivity(isMyFavorToGive ? 'Choosing a card to gift…' : 'Waiting for Favor…');
    } else if (game.phase === 'playing') {
      onActivity(isMyTurn ? 'Choosing a card or drawing…' : `Waiting for ${nameOf(game.turnUid)}`);
    } else if (game.phase === 'finished') {
      onActivity(game.winnerId === uid ? 'Last survivor! 👑' : 'Match finished');
    }
  }, [
    onActivity,
    amIAlive,
    game.phase,
    canINopeNow,
    isMyDefuse,
    isMyFavorToGive,
    isMyTurn,
    game.turnUid,
    game.winnerId,
    uid,
  ]);

  const handleDrawTop = async () => {
    if (!isMyTurn) return;
    playCardFlip();
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'playing' || current.game.turnUid !== uid) {
        return current;
      }
      return applyDrawCard(current, uid, false);
    });
  };

  const handlePlaySelectedCard = async (overrideTargetUid = null) => {
    if (!isMyTurn || selectedIdx === null || !selectedCard) return;
    playCardFlip();
    const idxToPlay = selectedIdx;
    const cardType = selectedCard;
    const chosenTarget = overrideTargetUid || targetUid;
    setSelectedIdx(null);

    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'playing' || current.game.turnUid !== uid) {
        return current;
      }
      const g = current.game;
      const curDiscard = [...normalizeList(g.discardPile)];
      const curHands = {};
      for (const pid of current.playerOrder) {
        curHands[pid] = [...normalizeList(g.hands?.[pid])];
      }
      const curLog = [...normalizeList(g.log)];

      if (curHands[uid][idxToPlay] !== cardType) return current;

      const isPair = EC_CARD_META[cardType]?.kind === 'cat';
      if (isPair) {
        const otherIdx = curHands[uid].findIndex((c, i) => c === cardType && i !== idxToPlay);
        if (otherIdx === -1) return current;
        if (!chosenTarget || !curHands[chosenTarget] || curHands[chosenTarget].length === 0) {
          return current;
        }
        const hi = Math.max(idxToPlay, otherIdx);
        const lo = Math.min(idxToPlay, otherIdx);
        curHands[uid].splice(hi, 1);
        curHands[uid].splice(lo, 1);
        curDiscard.push(cardType, cardType);
        curLog.push(
          `🐾 ${myName} played 2× ${EC_CARD_META[cardType].name} to steal from ${current.players[chosenTarget]?.name}…`
        );
      } else {
        if (cardType === 'FAVOR') {
          if (!chosenTarget || !curHands[chosenTarget] || curHands[chosenTarget].length === 0) {
            return current;
          }
        }
        curHands[uid].splice(idxToPlay, 1);
        curDiscard.push(cardType);
        curLog.push(
          `${myName} played ${EC_CARD_META[cardType]?.name || cardType}${
            cardType === 'FAVOR' ? ` on ${current.players[chosenTarget]?.name}` : ''
          }…`
        );
      }

      return {
        ...current,
        game: {
          ...g,
          phase: 'nope_window',
          hands: curHands,
          discardPile: curDiscard.slice(-20),
          pendingAction: {
            id: 'act-' + Date.now(),
            by: uid,
            cardType,
            isPair,
            targetUid: chosenTarget || null,
            nopeCount: 0,
            lastNoperUid: null,
            passedUids: [uid],
            expiresAt: Date.now() + NOPE_WINDOW_MS,
          },
          log: curLog.slice(-14),
        },
      };
    });
  };

  const handlePlayNope = async () => {
    if (!canINopeNow) return;
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'nope_window' || !current.game.pendingAction) {
        return current;
      }
      const g = current.game;
      const curPa = g.pendingAction;
      if ((curPa.nopeCount === 0 && curPa.by === uid) || curPa.lastNoperUid === uid) {
        return current;
      }
      const curHands = {};
      for (const pid of current.playerOrder) {
        curHands[pid] = [...normalizeList(g.hands?.[pid])];
      }
      const nopeIdx = curHands[uid].indexOf('NOPE');
      if (nopeIdx === -1) return current;

      curHands[uid].splice(nopeIdx, 1);
      const curDiscard = [...normalizeList(g.discardPile), 'NOPE'];
      const nextCount = (curPa.nopeCount || 0) + 1;
      const isYup = nextCount % 2 === 0;
      const curLog = [
        ...normalizeList(g.log).slice(-13),
        isYup
          ? `✅ ${myName} played YUP! (Noped the Nope! — action is back ON!)`
          : `🚫 ${myName} played NOPE! (Trying to cancel ${EC_CARD_META[curPa.cardType]?.name || curPa.cardType}!)`,
      ];

      return {
        ...current,
        game: {
          ...g,
          hands: curHands,
          discardPile: curDiscard.slice(-20),
          pendingAction: {
            ...curPa,
            nopeCount: nextCount,
            lastNoperUid: uid,
            passedUids: [uid],
            expiresAt: Date.now() + NOPE_WINDOW_MS,
          },
          log: curLog,
        },
      };
    });
  };

  const handlePassNope = async () => {
    if (!pa || !amIAlive || iPassedNope) return;
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'nope_window' || !current.game.pendingAction) {
        return current;
      }
      const g = current.game;
      const curPa = g.pendingAction;
      const prevPassed = normalizeList(curPa.passedUids);
      const nextPassed = prevPassed.includes(uid) ? prevPassed : [...prevPassed, uid];
      const curElim = normalizeList(g.eliminated);
      const curAlive = current.playerOrder.filter((pid) => !curElim.includes(pid));
      const allPassed = curAlive.every((pid) => nextPassed.includes(pid));

      const updated = {
        ...current,
        game: {
          ...g,
          pendingAction: {
            ...curPa,
            passedUids: nextPassed,
          },
        },
      };

      return allPassed ? applyResolvedAction(updated) : updated;
    });
  };

  const handleGiveFavorCard = async (cardIdx) => {
    if (!isMyFavorToGive) return;
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'favor') return current;
      const g = current.game;
      const pf = g.pendingFavor;
      if (!pf || pf.targetUid !== uid) return current;

      const curHands = {};
      for (const pid of current.playerOrder) {
        curHands[pid] = [...normalizeList(g.hands?.[pid])];
      }
      if (cardIdx < 0 || cardIdx >= curHands[uid].length) return current;
      const [given] = curHands[uid].splice(cardIdx, 1);
      curHands[pf.requesterUid].push(given);

      const curLog = [
        ...normalizeList(g.log).slice(-13),
        `🎁 ${myName} handed a card to ${current.players[pf.requesterUid]?.name}.`,
      ];

      return {
        ...current,
        game: {
          ...g,
          phase: 'playing',
          hands: curHands,
          pendingFavor: null,
          log: curLog,
        },
      };
    });
  };

  const handleTogglePublicBombs = async () => {
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'setup') return current;
      return {
        ...current,
        game: {
          ...current.game,
          publicBombPlacement: !current.game.publicBombPlacement,
        },
      };
    });
  };

  const handleStartMatch = async () => {
    playCardFlip();
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'setup') return current;
      const promoted = promoteSpectators(current);
      return {
        ...promoted,
        game: buildExplodingCatsMatch(
          promoted.playerOrder,
          Boolean(current.game.publicBombPlacement)
        ),
      };
    });
  };

  const handleReinsertBomb = async (spot) => {
    if (!isMyDefuse) return;
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'defuse') return current;
      const g = current.game;
      if (g.pendingDefuse?.uid !== uid) return current;

      const curDeck = [...normalizeList(g.deck)];
      const curElim = normalizeList(g.eliminated);
      let insertIdx = 0;
      if (spot === 'top') {
        insertIdx = 0;
      } else if (spot === 'bottom') {
        insertIdx = curDeck.length;
      } else if (spot === 'random') {
        insertIdx = Math.floor(Math.random() * (curDeck.length + 1));
      } else {
        const parsed = Number(spot);
        insertIdx = Number.isNaN(parsed)
          ? 0
          : Math.max(0, Math.min(curDeck.length, Math.floor(parsed)));
      }

      curDeck.splice(insertIdx, 0, 'BOMB');

      const leftTurns = Math.max(0, (g.turnsRemaining || 1) - 1);
      const nextUid =
        leftTurns > 0
          ? uid
          : getNextAliveUid(current.playerOrder, curElim, uid, g.direction || 1);
      const nextTurns = leftTurns > 0 ? leftTurns : 1;

      const slotText = formatBombSlot(insertIdx, curDeck.length);
      const curLog = [
        ...normalizeList(g.log).slice(-13),
        g.publicBombPlacement
          ? `💣 ${myName} placed the Exploding Cat at ${slotText} — everyone saw where it went!`
          : `🤫 ${myName} secretly tucked the Exploding Cat back into the deck!`,
      ];

      return {
        ...current,
        game: {
          ...g,
          phase: 'playing',
          turnUid: nextUid,
          turnsRemaining: nextTurns,
          deck: curDeck,
          lastPlacedBombNotice: g.publicBombPlacement
            ? { by: uid, slotText, isTop: insertIdx === 0 }
            : null,
          pendingDefuse: null,
          peekInfo: null,
          log: curLog,
        },
      };
    });
  };

  const handlePlayAgain = async () => {
    await updateRoomPublic(room.code, (current) => {
      const promoted = promoteSpectators(current);
      return {
        ...promoted,
        game: createInitialExplodingCatsState(
          promoted.playerOrder,
          Boolean(current.game?.publicBombPlacement)
        ),
      };
    });
  };

  const canPlaySelectedNow =
    isMyTurn &&
    selectedCard &&
    selectedCard !== 'DEFUSE' &&
    selectedCard !== 'BOMB' &&
    selectedCard !== 'NOPE' &&
    (selectedMeta?.kind === 'cat'
      ? canPlayCatPair && stealableOpponents.length > 0
      : selectedCard === 'FAVOR'
      ? stealableOpponents.length > 0
      : true);

  return (
    <section className="card game-stage">
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="calm-game-name">Exploding Cats</span>
          {game.phase === 'setup' ? (
            <span className="pill pill-warm">Match Setup · {playerOrder.length} Players</span>
          ) : (
            <>
              <span className="pill pill-warm">
                {alivePlayers.length} Alive · {game.direction >= 0 ? '↻ Clockwise' : '↺ Reversed'}
              </span>
              <span className="pill pill-soft">
                💣 {bombsInDeck} Bomb{bombsInDeck === 1 ? '' : 's'} left
              </span>
            </>
          )}
          {game.publicBombPlacement && (
            <span className="pill pill-accent">👁 Open Bombs</span>
          )}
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
          <strong>Exploding Cats Rules (2–8 Players):</strong> On your turn, play as many action
          cards as you like (or play <strong>2 matching Café Cats</strong> to steal a random card),
          then <strong>Draw 1 card</strong> to end your turn. Anyone can jump in during the 5-second
          window with a <strong>Nope!</strong> card to cancel an action — or stack a second{' '}
          <strong>Nope!</strong> to turn it into a <strong>Yup!</strong> (cannot stop Exploding Cats
          or Defuse). If you draw an <strong>Exploding Cat</strong> without a{' '}
          <strong>Defuse</strong>, you’re out! Last survivor wins!
        </div>
      )}

      {/* PRE-GAME SETUP: TOGGLE HOUSE RULES BEFORE DEALING */}
      {game.phase === 'setup' && (
        <div className="ec-setup-panel">
          <div className="ec-setup-head">
            <div className="ec-setup-art" aria-hidden="true">
              <ExplodingCatCardArt type="BOMB" />
            </div>
            <div>
              <h3 className="display-title ec-setup-title">Exploding Cats — Table Setup</h3>
              <p className="muted-tiny" style={{ margin: '4px 0 0' }}>
                {playerOrder.length} players · {Math.max(1, playerOrder.length - 1)} Exploding Cat
                {playerOrder.length - 1 === 1 ? '' : 's'} · 8-card starting hands
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={Boolean(game.publicBombPlacement)}
            className={`ec-rule-toggle ${game.publicBombPlacement ? 'is-on' : ''}`}
            onClick={handleTogglePublicBombs}
          >
            <div className="ec-rule-toggle-copy">
              <strong>💣 Open Bomb Placement</strong>
              <span>
                {game.publicBombPlacement
                  ? 'ON — After defusing a Bomb, everyone sees the exact spot you place it in the deck (until someone plays Shuffle!).'
                  : 'OFF (Classic) — After defusing a Bomb, you hide it back in the deck secretly.'}
              </span>
            </div>
            <span className={`ec-switch-pill ${game.publicBombPlacement ? 'is-on' : ''}`}>
              {game.publicBombPlacement ? 'ON' : 'OFF'}
            </span>
          </button>

          <div className="summary-actions" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary btn-lg" onClick={handleStartMatch}>
              Deal Cards &amp; Start Match
            </button>
          </div>
        </div>
      )}

      {/* ELIMINATED PLAYER: LIVE VISUAL SPECTATOR VIEW (STILL SEATED FOR NEXT MATCH) */}
      {isDeadSpectating && (
        <ExplodingCatsSpectator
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

      {/* HOLD'EM GREEN ROUND POKER TABLE: SEATS AROUND THE RAIL + CENTER DECK & POPUPS */}
      {game.phase !== 'setup' && !isDeadSpectating && (
        <PokerTableStage
          playerOrder={playerOrder}
          anchorUid={uid}
          railLabel={game.direction >= 0 ? '↻ CLOCKWISE' : '↺ REVERSED'}
          className="is-ec-table"
          renderSeat={(pid, { origIdx, isAnchor }) => {
            const isOut = elimSet.has(pid);
            const isTurn =
              (game.phase === 'playing' && game.turnUid === pid) ||
              (game.phase === 'nope_window' && pa?.by === pid) ||
              (game.phase === 'defuse' && game.pendingDefuse?.uid === pid) ||
              (game.phase === 'favor' && game.pendingFavor?.targetUid === pid);
            const handLen = normalizeList(game.hands?.[pid]).length;
            const fanCount = Math.min(handLen, 5);
            return (
              <div
                className={`poker-seat-pod ${isOut ? 'is-eliminated' : ''} ${
                  isTurn ? 'is-active-turn' : ''
                } ${isAnchor ? 'is-me' : ''}`}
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
                      {isOut ? (
                        <span className="poker-badge is-danger">💥 Out</span>
                      ) : isTurn && (game.turnsRemaining || 1) > 1 ? (
                        <span className="poker-badge is-attack">⚡ {game.turnsRemaining}×</span>
                      ) : isTurn ? (
                        <span className="poker-badge is-turn">Turn</span>
                      ) : (
                        <span>
                          {handLen} card{handLen === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {!isOut && !isAnchor && handLen > 0 && (
                  <div className="poker-mini-fan" aria-hidden="true">
                    {Array.from({ length: fanCount }).map((_, i) => (
                      <img
                        key={i}
                        src="/cards/ec/back.jpg"
                        alt=""
                        className="poker-mini-card"
                        draggable={false}
                      />
                    ))}
                    <span className="poker-mini-count">{handLen}</span>
                  </div>
                )}
              </div>
            );
          }}
        >
          {game.phase === 'finished' ? (
            <div className="poker-center-summary">
              <span className="pill pill-warm">👑 Last Cat Standing!</span>
              <h3 className="display-title summary-score">
                {game.winnerId === uid ? 'You Win Exploding Cats!' : `${nameOf(game.winnerId)} Wins!`}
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
          ) : (
            <div className="ec-table-wrap is-on-felt">
              <div className="ec-table-center is-on-felt">
                <div className="ec-deck-box">
                  <div className="pile-deck-stack" aria-hidden="true">
                    <span className="pile-stack-layer is-back" />
                    <span className="pile-stack-layer is-mid" />
                    <ExplodingCatCardArt type="BACK" />
                    <span className="pile-count-badge">{deck.length}</span>
                  </div>
                  <div className="ec-deck-info">
                    <div className="display-title pile-title">Draw Deck ({deck.length})</div>
                    <p className="muted-tiny">
                      {bombsInDeck} Exploding Cat{bombsInDeck === 1 ? '' : 's'} left in deck
                    </p>
                    {lastPlacedBombNotice && (
                      <div
                        className={`ec-known-bomb-badge ${
                          lastPlacedBombNotice.isTop ? 'is-top-danger' : ''
                        }`}
                      >
                        💣 {nameOf(lastPlacedBombNotice.by)} placed Bomb at{' '}
                        <strong>{lastPlacedBombNotice.slotText}</strong>
                      </div>
                    )}
                    {isMyTurn && (
                      <button type="button" className="btn btn-primary" onClick={handleDrawTop}>
                        Draw Card to End Turn
                        {(game.turnsRemaining || 1) > 1 ? ` (${game.turnsRemaining} left)` : ''}
                      </button>
                    )}
                  </div>
                </div>

                <div className="ec-discard-box">
                  <span className="muted-tiny">Last Played</span>
                  {topDiscard ? (
                    (() => {
                      const dMeta = EC_CARD_META[topDiscard] || {
                        name: topDiscard,
                        tag: 'CARD',
                        mini: '',
                        tone: 'action',
                        kind: 'action',
                      };
                      return (
                        <div
                          className={`ec-discard-stack-wrap ${
                            discardPile.length > 1 ? 'has-stack' : ''
                          }`}
                        >
                          <div
                            className={`ec-card is-table-card is-tone-${dMeta.tone} is-kind-${dMeta.kind}`}
                          >
                            <div className="ec-card-inner-frame">
                              <div className="ec-card-top-bar">
                                <span className="ec-card-crest" />
                                <span className="ec-card-ribbon">{dMeta.tag}</span>
                                <span className="ec-card-crest" />
                              </div>
                              <div className="ec-card-art-window">
                                <ExplodingCatCardArt type={topDiscard} />
                              </div>
                              <div className="ec-card-nameplate">
                                <span className="ec-card-name">{dMeta.name}</span>
                              </div>
                              <div className="ec-card-footer-box">
                                <span className="ec-card-mini">{dMeta.mini}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    <span className="muted-tiny">No cards yet</span>
                  )}
                </div>
              </div>

              {/* FLOATING COMPACT NOPE! / YUP! POPUP (Centered on Draw Deck, no dark backdrop) */}
              {game.phase === 'nope_window' && pa && (
                <div
                  className={`ec-float-popup is-nope ${isActionCancelled ? 'is-cancelled' : ''}`}
                  role="dialog"
                  aria-label="Nope reaction window"
                >
                  <div className="ec-float-head">
                    <span className={`pill ${isActionCancelled ? 'pill-danger' : 'pill-warm'}`}>
                      {pa.nopeCount === 0
                        ? '⏳ Chance to NOPE!'
                        : isActionCancelled
                        ? `🚫 NOPED ×${pa.nopeCount} — Cancelled!`
                        : `✅ YUP! (×${pa.nopeCount}) — Back ON!`}
                    </span>
                    <span className="ec-float-timer-num">{Math.ceil(nopeMsLeft / 1000)}s</span>
                  </div>

                  <div className="ec-float-title">
                    <strong>{nameOf(pa.by)}</strong> played{' '}
                    <strong>
                      {pa.isPair
                        ? `2× ${EC_CARD_META[pa.cardType]?.name}`
                        : EC_CARD_META[pa.cardType]?.name}
                    </strong>
                    {pa.targetUid ? ` → ${nameOf(pa.targetUid)}` : ''}
                  </div>

                  {pa.lastNoperUid && (
                    <div className="ec-float-sub">
                      Last counter: <strong>{nameOf(pa.lastNoperUid)}</strong> played{' '}
                      <strong>{isActionCancelled ? 'NOPE!' : 'YUP!'}</strong>
                    </div>
                  )}

                  <div className="ec-nope-timer-bar" aria-label="Nope countdown">
                    <div
                      className="ec-nope-timer-fill"
                      style={{ width: `${Math.min(100, (nopeMsLeft / NOPE_WINDOW_MS) * 100)}%` }}
                    />
                  </div>

                  <div className="ec-float-actions">
                    {canINopeNow && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={handlePlayNope}
                      >
                        {isActionCancelled
                          ? `✅ Play YUP! (${myNopeCount})`
                          : `🚫 Play NOPE! (${myNopeCount})`}
                      </button>
                    )}
                    {amIAlive && !iPassedNope && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handlePassNope}
                      >
                        {isActionCancelled ? 'Keep Cancelled ✓' : 'Allow ✓'}
                      </button>
                    )}
                    {amIAlive && iPassedNope && (
                      <span className="ec-float-sub">
                        Ready ({paPassed.length}/{alivePlayers.length})
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* FLOATING COMPACT SEE-THE-FUTURE POPUP (Centered on Draw Deck, no dark backdrop) */}
              {(() => {
                if (!game.peekInfo || game.peekInfo.viewerUid !== uid || game.phase !== 'playing') {
                  return null;
                }
                const peekCards = normalizeList(game.peekInfo.cards);
                const peekSig = `${game.matchId}-${deck.length}-${peekCards.join(',')}`;
                if (peekDismissedSig === peekSig) return null;
                return (
                  <div
                    className="ec-float-popup is-future"
                    role="dialog"
                    aria-label="See the Future peek"
                  >
                    <div className="ec-float-head">
                      <span className="pill pill-warm">🔮 See the Future (Only You)</span>
                      <button
                        type="button"
                        className="ec-menu-x"
                        onClick={() => setPeekDismissedSig(peekSig)}
                        aria-label="Hide peek popup"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="ec-float-peek-row">
                      {peekCards.map((c, idx) => (
                        <div
                          key={`${c}-${idx}`}
                          className={`ec-float-peek-card ${c === 'BOMB' ? 'is-bomb' : ''}`}
                        >
                          <span className="ec-float-peek-rank">
                            {idx === 0 ? '#1 Next' : `#${idx + 1}`}
                          </span>
                          <ExplodingCatCardArt type={c} />
                          <strong>{EC_CARD_META[c]?.name || c}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </PokerTableStage>
      )}

      {/* DEFUSE PLACEMENT PANEL */}
      {game.phase === 'defuse' && !isDeadSpectating && (
        <div className="reveal-panel">
          <div className="clue-spotlight">
            <span className="pill pill-success">🧶 DEFUSED!</span>
            <h3 className="display-title reveal-word">
              {isMyDefuse
                ? 'You Survived the Exploding Cat!'
                : `${nameOf(game.pendingDefuse?.uid)} Defused an Exploding Cat!`}
            </h3>
          </div>
          {isMyDefuse ? (
            <div className="stack-sm">
              <p className="action-prompt center-text">
                {game.publicBombPlacement ? (
                  <>
                    👁 <strong>Open Bomb Mode:</strong> Choose where to place the Exploding Cat back
                    in the {deck.length}-card deck — <strong>everyone will see the exact spot!</strong>
                  </>
                ) : (
                  <>
                    Secretly choose where to hide the Exploding Cat back inside the {deck.length}
                    -card deck:
                  </>
                )}
              </p>
              <div className="ec-defuse-controls">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleReinsertBomb('top')}
                >
                  Top (#1)
                </button>

                <div className="ec-defuse-picker">
                  <select
                    className="input ec-defuse-select"
                    aria-label="Choose exact deck position for the Exploding Cat"
                    value={bombSpotChoice}
                    onChange={(e) => setBombSpotChoice(e.target.value)}
                  >
                    {Array.from({ length: deck.length + 1 }, (_, idx) => {
                      const posNum = idx + 1;
                      const label =
                        idx === 0
                          ? '#1 — Very Top (Next Draw!)'
                          : idx === deck.length
                          ? `#${posNum} — Very Bottom`
                          : `#${posNum} from top`;
                      return (
                        <option key={idx} value={String(idx)}>
                          {label}
                        </option>
                      );
                    })}
                    <option value="random">
                      {game.publicBombPlacement ? '🎲 Random (Revealed)' : '🎲 Random Spot'}
                    </option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleReinsertBomb(bombSpotChoice)}
                  >
                    Place
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleReinsertBomb('bottom')}
                >
                  Bottom (#{deck.length + 1})
                </button>
              </div>
            </div>
          ) : (
            <p className="muted-text center-text">
              Waiting for <strong>{nameOf(game.pendingDefuse?.uid)}</strong> to{' '}
              {game.publicBombPlacement ? 'place' : 'secretly re-insert'} the Exploding Cat into the
              deck…
            </p>
          )}
        </div>
      )}

      {/* FAVOR PROMPT */}
      {game.phase === 'favor' && !isDeadSpectating && (
        <div className="reveal-panel">
          {isMyFavorToGive ? (
            <p className="action-prompt center-text">
              🎁 <strong>{nameOf(game.pendingFavor?.requesterUid)}</strong> asked you for a Favor!
              Tap any card in your hand below to give it to them:
            </p>
          ) : (
            <p className="muted-text center-text">
              🎁 Waiting for <strong>{nameOf(game.pendingFavor?.targetUid)}</strong> to hand a card
              to <strong>{nameOf(game.pendingFavor?.requesterUid)}</strong>…
            </p>
          )}
        </div>
      )}

      {/* FINISHED SCOREBOARD (already rendered inside center of PokerTableStage when !isDeadSpectating) */}

      {/* PLAYER'S HAND */}
      {game.phase !== 'setup' && game.phase !== 'finished' && !isDeadSpectating && (
          <div className="stack-sm">
            <div className="secret-word-top">
              <span className="trail-heading">
                Your Hand ({myHand.length}){' '}
                {isMyFavorToGive
                  ? '— Tap 1 card to give away'
                  : isMyTurn
                  ? '— Play cards or Draw above to end turn'
                  : game.phase === 'nope_window' && canINopeNow
                  ? '— Tap Nope! above to counter!'
                  : `— Waiting for ${nameOf(game.turnUid)}…`}
              </span>
              <div className="sub-actions">
                {myNopeCount > 0 && (
                  <span className="pill pill-accent">🚫 {myNopeCount} Nope</span>
                )}
                <span className="pill pill-success">
                  🧶 {myHand.filter((c) => c === 'DEFUSE').length} Defuse
                </span>
              </div>
            </div>

            <div className="ec-hand-row">
              {myHand
                .map((cardKey, origIdx) => ({ cardKey, origIdx }))
                .sort(
                  (a, b) =>
                    (EC_CARD_META[a.cardKey]?.sortRank ?? 50) -
                    (EC_CARD_META[b.cardKey]?.sortRank ?? 50)
                )
                .map(({ cardKey, origIdx }) => {
                  const meta = EC_CARD_META[cardKey] || {
                    name: cardKey,
                    tag: 'CARD',
                    mini: '',
                    tone: 'action',
                    short: '',
                    kind: 'action',
                  };
                  const isSelected = selectedIdx === origIdx;
                  const isInfoOpen = infoIdx === origIdx;
                  const sameCount =
                    meta.kind === 'cat' ? myHand.filter((c) => c === cardKey).length : 0;
                  const pairReady = meta.kind === 'cat' && sameCount >= 2;
                  const clickable = amIAlive && game.phase !== 'finished';

                  const handleCardActivate = () => {
                    if (!clickable) return;
                    setInfoIdx(null);
                    setSelectedIdx(isSelected ? null : origIdx);
                  };

                  const cardNeedsTarget =
                    cardKey === 'FAVOR' || (meta.kind === 'cat' && pairReady);

                  return (
                    <div
                      key={`${cardKey}-${origIdx}`}
                      className={`ec-card-slot ${isSelected || isInfoOpen ? 'is-menu-open' : ''}`}
                    >
                      {/* Compact floating info bubble anchored right on the card */}
                      {isInfoOpen && (
                        <div
                          className="ec-card-menu is-info-bubble"
                          role="tooltip"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="ec-menu-head">
                            <span>? {meta.name}</span>
                            <button
                              type="button"
                              className="ec-menu-x"
                              onClick={() => setInfoIdx(null)}
                              aria-label="Close info"
                            >
                              ✕
                            </button>
                          </div>
                          <div className="ec-info-bubble-text">{meta.short}</div>
                        </div>
                      )}

                      {/* Compact floating right-click-style menu anchored right on the card */}
                      {isSelected && (
                        <div
                          className="ec-card-menu"
                          role="menu"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="ec-menu-head">
                            <span>{meta.name}</span>
                            <button
                              type="button"
                              className="ec-menu-x"
                              onClick={() => setSelectedIdx(null)}
                              aria-label="Close menu"
                            >
                              ✕
                            </button>
                          </div>

                          {isMyFavorToGive ? (
                            <button
                              type="button"
                              className="ec-menu-item is-primary"
                              onClick={() => {
                                const idxToGive = origIdx;
                                setSelectedIdx(null);
                                handleGiveFavorCard(idxToGive);
                              }}
                            >
                              🎁 Give to {nameOf(game.pendingFavor?.requesterUid)}
                            </button>
                          ) : game.phase === 'nope_window' && cardKey === 'NOPE' && canINopeNow ? (
                            <button
                              type="button"
                              className="ec-menu-item is-primary"
                              onClick={() => {
                                setSelectedIdx(null);
                                handlePlayNope();
                              }}
                            >
                              🚫 {isActionCancelled ? 'Play NOPE (Yup!)' : 'Play NOPE!'}
                            </button>
                          ) : !isMyTurn ? (
                            <div className="ec-menu-hint">Wait for your turn</div>
                          ) : cardKey === 'DEFUSE' ? (
                            <div className="ec-menu-hint">Auto-saves on Bomb</div>
                          ) : cardKey === 'NOPE' ? (
                            <div className="ec-menu-hint">Play during 5.5s reaction</div>
                          ) : meta.kind === 'cat' && !pairReady ? (
                            <div className="ec-menu-hint">Need 2 matching to steal</div>
                          ) : cardNeedsTarget ? (
                            stealableOpponents.length === 0 ? (
                              <div className="ec-menu-hint">No opponent cards to take</div>
                            ) : (
                              <>
                                <div className="ec-menu-sub">
                                  {cardKey === 'FAVOR' ? 'Ask Favor from:' : '2× Steal from:'}
                                </div>
                                {stealableOpponents.map((pid) => (
                                  <button
                                    key={pid}
                                    type="button"
                                    className="ec-menu-item is-primary"
                                    onClick={() => handlePlaySelectedCard(pid)}
                                  >
                                    ▶ {nameOf(pid)} ({normalizeList(game.hands?.[pid]).length})
                                  </button>
                                ))}
                              </>
                            )
                          ) : (
                            <button
                              type="button"
                              className="ec-menu-item is-primary"
                              onClick={() => handlePlaySelectedCard()}
                            >
                              ▶ Play {meta.name}
                            </button>
                          )}
                        </div>
                      )}

                      <div
                        role={clickable ? 'button' : undefined}
                        tabIndex={clickable ? 0 : undefined}
                        aria-disabled={!clickable}
                        onClick={handleCardActivate}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleCardActivate();
                          }
                        }}
                        className={[
                          'ec-card',
                          `is-kind-${meta.kind}`,
                          `is-tone-${meta.tone || meta.kind}`,
                          isSelected ? 'is-selected' : '',
                          pairReady ? 'is-pair-ready' : '',
                          !clickable ? 'is-disabled' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        <div className="ec-card-inner-frame">
                          <div className="ec-card-top-bar">
                            <span className="ec-card-crest" />
                            <span className="ec-card-ribbon">{meta.tag}</span>
                            <button
                              type="button"
                              className="ec-card-q"
                              title={`What does ${meta.name} do?`}
                              aria-label={`Explain ${meta.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedIdx(null);
                                setInfoIdx(isInfoOpen ? null : origIdx);
                              }}
                            >
                              ?
                            </button>
                          </div>

                          <div className="ec-card-art-window">
                            <ExplodingCatCardArt type={cardKey} />
                          </div>

                          <div className="ec-card-nameplate">
                            <span className="ec-card-name">{meta.name}</span>
                          </div>

                          <div className="ec-card-footer-box">
                            {meta.kind === 'cat' ? (
                              <span className={`ec-pair-pill ${pairReady ? 'is-ready' : ''}`}>
                                {pairReady ? `✓ Pair (${sameCount})` : `${sameCount} / 2 Pair`}
                              </span>
                            ) : (
                              <span className="ec-card-mini">{meta.mini}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
      )}

      {/* GAME LOG */}
      {log.length > 0 && !isDeadSpectating && (
        <div className="trail-box">
          <div className="trail-heading">Table Log</div>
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
