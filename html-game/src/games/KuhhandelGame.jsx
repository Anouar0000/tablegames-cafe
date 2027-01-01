import React, { useEffect, useMemo, useRef, useState } from 'react';
import { shuffleArray } from '../data/morePacks';
import { promoteSpectators, updateRoomPublic } from '../lib/roomStore';
import { PokerTableStage } from '../components/PokerTableStage';
import { PlayerAvatar } from '../components/PlayerAvatar';
import {
  ANIMAL_BY_ID,
  DONKEY_BONUSES,
  KUHHANDEL_ANIMALS,
  STARTING_MONEY_HAND,
  autoSelectPaymentIndices,
  computeKuhhandelScore,
  getAnimalCount,
  getValidTradesForPlayer,
  hasAnyValidTrade,
  normalizeList,
  sortMoney,
  sumMoney,
} from '../data/kuhhandelMeta';
import { playCardFlip, playDefuse, playNope, playVictory } from '../lib/soundFx';

export function KuhhandelAnimalCard({ animalId, count = null, compact = false, onClick = null, selected = false }) {
  const animal = ANIMAL_BY_ID[animalId] || KUHHANDEL_ANIMALS[0];
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick || undefined}
      className={[
        'kh-animal-card',
        `is-tier-${animal.tier}`,
        compact ? 'is-compact' : '',
        selected ? 'is-selected' : '',
        count === 4 ? 'is-quartet' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="kh-card-inner">
        <div className="kh-card-top">
          <span className="kh-card-val">{animal.value}</span>
          <span className="kh-card-tag">
            {count === 4 ? '★ SET' : animal.isDonkey ? 'PAYDAY' : 'ANIMAL'}
          </span>
        </div>
        <div className="kh-card-art">
          <span className="kh-card-emoji" role="img" aria-label={animal.name}>
            {animal.emoji}
          </span>
          {count !== null && (
            <span className={`kh-card-qty ${count === 4 ? 'is-full' : ''}`}>×{count}</span>
          )}
        </div>
        <div className="kh-card-nameplate">
          <span className="kh-card-name">{animal.name}</span>
        </div>
      </div>
    </Tag>
  );
}

export function MoneyBillCard({ value, selected = false, disabled = false, onClick = null, mini = false }) {
  const v = Number(value || 0);
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      disabled={onClick ? disabled : undefined}
      onClick={onClick || undefined}
      className={[
        'kh-bill',
        `is-bill-${v}`,
        selected ? 'is-selected' : '',
        mini ? 'is-mini' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      title={v === 0 ? '0 Bluff Note — counts as 0 value!' : `${v} Cash Banknote`}
    >
      <span className="kh-bill-corner is-tl">{v}</span>
      <span className="kh-bill-center">{v === 0 ? '0' : v}</span>
      <span className="kh-bill-sub">{v === 0 ? 'BLUFF' : 'CASH'}</span>
      <span className="kh-bill-corner is-br">{v}</span>
    </Tag>
  );
}

function buildShuffledAnimalDeck() {
  const deck = [];
  for (const animal of KUHHANDEL_ANIMALS) {
    for (let i = 0; i < animal.copies; i += 1) {
      deck.push(animal.id);
    }
  }
  return shuffleArray(deck);
}

function findNextTurnUid(playerOrder, animals, deckLen, afterUid) {
  const startIdx = Math.max(0, playerOrder.indexOf(afterUid));
  for (let offset = 1; offset <= playerOrder.length; offset += 1) {
    const candidate = playerOrder[(startIdx + offset) % playerOrder.length];
    if (deckLen > 0) return candidate;
    if (getValidTradesForPlayer(animals, candidate, playerOrder).length > 0) {
      return candidate;
    }
  }
  return playerOrder[0];
}

function finalizeTurnOrFinish(g, playerOrder, players, lastTurnUid, nextLog) {
  const deck = normalizeList(g.deck);
  const animals = g.animals || {};
  const canContinue = deck.length > 0 || hasAnyValidTrade(animals, playerOrder);

  if (!canContinue) {
    let bestScore = -1;
    let winners = [];
    for (const pid of playerOrder) {
      const sc = computeKuhhandelScore(animals[pid]).total;
      if (sc > bestScore) {
        bestScore = sc;
        winners = [pid];
      } else if (sc === bestScore) {
        winners.push(pid);
      }
    }
    const winNames = winners.map((w) => players[w]?.name || 'Player').join(' & ');
    return {
      ...g,
      phase: 'finished',
      auction: null,
      trade: null,
      donkeyNotice: null,
      winnerIds: winners,
      log: [...nextLog, `🏆 Game Over! ${winNames} won with ${bestScore} pts!`].slice(-18),
    };
  }

  const nextUid = findNextTurnUid(playerOrder, animals, deck.length, lastTurnUid);
  return {
    ...g,
    phase: 'choose_action',
    turnUid: nextUid,
    auction: null,
    trade: null,
    donkeyNotice: null,
    log: nextLog.slice(-18),
  };
}

export function createInitialKuhhandelState(playerOrder) {
  const deck = buildShuffledAnimalDeck();
  const moneyHands = {};
  const animals = {};
  for (const pid of playerOrder) {
    moneyHands[pid] = [...STARTING_MONEY_HAND];
    animals[pid] = {};
  }
  const starter = shuffleArray(playerOrder)[0] || playerOrder[0];
  return {
    type: 'kuhhandel',
    matchId: `${Date.now()}-${Math.floor(Math.random() * 9999)}`,
    phase: 'choose_action',
    turnUid: starter,
    deck,
    donkeysRevealed: 0,
    donkeyNotice: null,
    moneyHands,
    animals,
    auction: null,
    trade: null,
    winnerIds: [],
    log: [
      `Kuhhandel started with ${playerOrder.length} players (40 animals in deck). Each player starts with 90 cash (two 0s, four 10s, one 50).`,
    ],
  };
}

export function KuhhandelGame({ room, uid, onExitToLobby, onActivity }) {
  const game = room.game;
  const [showRules, setShowRules] = useState(false);
  const [customBid, setCustomBid] = useState('');
  const [selectedBillIndices, setSelectedBillIndices] = useState([]);
  const [showTradePicker, setShowTradePicker] = useState(false);

  const playerOrder = room.playerOrder || [];
  const nameOf = (pid) => room.players?.[pid]?.name || 'Player';
  const deck = normalizeList(game.deck);
  const log = normalizeList(game.log);
  const animalsMap = game.animals || {};
  const myMoney = sortMoney(normalizeList(game.moneyHands?.[uid]));
  const myTotalCash = sumMoney(myMoney);

  const isMyTurn = game.phase === 'choose_action' && game.turnUid === uid;
  const myValidTrades = useMemo(
    () => getValidTradesForPlayer(animalsMap, uid, playerOrder),
    [animalsMap, uid, playerOrder]
  );

  const auction = game.auction || null;
  const trade = game.trade || null;

  const isAuctioneer = Boolean(auction && auction.auctioneerUid === uid);
  const passedUids = normalizeList(auction?.passedUids);
  const haveIPassed = passedUids.includes(uid);
  const amIHighBidder = Boolean(auction && auction.highBidderUid === uid);
  const canIBidNow = Boolean(
    game.phase === 'auction' &&
      auction &&
      !isAuctioneer &&
      !haveIPassed &&
      !amIHighBidder &&
      myTotalCash >= (auction.highBid || 0) + 10
  );

  const isMyPayment = game.phase === 'auction_pay' && auction?.payerUid === uid;
  const isMyTradeOffer = game.phase === 'trade_offer' && trade?.challengerUid === uid;
  const isMyTradeResponse = game.phase === 'trade_respond' && trade?.targetUid === uid;
  const canSelectBills = isMyPayment || isMyTradeOffer || isMyTradeResponse;

  // Reset local selections whenever phase / auction / trade round changes
  useEffect(() => {
    setSelectedBillIndices([]);
    setCustomBid('');
    if (game.phase !== 'choose_action') setShowTradePicker(false);
  }, [game.phase, game.turnUid, auction?.animalId, trade?.round, trade?.animalId]);

  // Auto-preselect optimal payment bills when it's your turn to pay an auction
  useEffect(() => {
    if (isMyPayment && auction?.highBid > 0) {
      setSelectedBillIndices(autoSelectPaymentIndices(myMoney, auction.highBid));
    }
  }, [isMyPayment, auction?.highBid, myMoney.length]);

  // Live sound effects
  const prevPhaseRef = useRef(game.phase);
  const prevBidRef = useRef(auction?.highBid || 0);
  const prevDonkeyRef = useRef(game.donkeysRevealed || 0);

  useEffect(() => {
    if ((game.donkeysRevealed || 0) > prevDonkeyRef.current) {
      playDefuse();
    }
    prevDonkeyRef.current = game.donkeysRevealed || 0;
  }, [game.donkeysRevealed]);

  useEffect(() => {
    if ((auction?.highBid || 0) > prevBidRef.current) {
      playCardFlip();
    }
    prevBidRef.current = auction?.highBid || 0;
  }, [auction?.highBid]);

  useEffect(() => {
    if (game.phase !== prevPhaseRef.current) {
      if (game.phase === 'finished') playVictory();
      else if (game.phase === 'trade_reveal') playNope();
      else if (game.phase === 'auction') playCardFlip();
      prevPhaseRef.current = game.phase;
    }
  }, [game.phase]);

  // Live tabletop presence status
  useEffect(() => {
    if (!onActivity) return;
    if (game.phase === 'finished') {
      onActivity(
        normalizeList(game.winnerIds).includes(uid) ? '🏆 Master Trader!' : 'Match finished'
      );
      return;
    }
    if (game.phase === 'choose_action') {
      onActivity(isMyTurn ? 'Choosing Auction or Cow Trade…' : `Waiting for ${nameOf(game.turnUid)}`);
    } else if (game.phase === 'auction') {
      if (isAuctioneer) onActivity('Running the auction 🔨');
      else if (amIHighBidder) onActivity(`Leading bid (${auction?.highBid})`);
      else if (haveIPassed) onActivity('Passed on auction');
      else onActivity('Deciding whether to bid…');
    } else if (game.phase === 'auction_decide') {
      onActivity(isAuctioneer ? 'Sell or Buy-Out?' : `Waiting on ${nameOf(auction?.auctioneerUid)}`);
    } else if (game.phase === 'auction_pay') {
      onActivity(isMyPayment ? 'Counting out banknotes…' : `Waiting for payment…`);
    } else if (game.phase === 'trade_offer') {
      onActivity(isMyTradeOffer ? 'Slipping secret cash…' : 'Watching a Cow Trade…');
    } else if (game.phase === 'trade_respond') {
      onActivity(isMyTradeResponse ? 'Accept or Counter-Bid?' : 'Holding breath on Cow Trade…');
    } else if (game.phase === 'trade_reveal') {
      onActivity('Cow Trade revealed!');
    }
  }, [
    onActivity,
    game.phase,
    game.turnUid,
    game.winnerIds,
    isMyTurn,
    isAuctioneer,
    amIHighBidder,
    haveIPassed,
    auction?.highBid,
    auction?.auctioneerUid,
    isMyPayment,
    isMyTradeOffer,
    isMyTradeResponse,
    uid,
  ]);

  const toggleBillIndex = (idx) => {
    if (!canSelectBills) return;
    setSelectedBillIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const selectedBillsSum = selectedBillIndices.reduce(
    (sum, idx) => sum + Number(myMoney[idx] || 0),
    0
  );

  // ---------------- ACTIONS ----------------

  const handleStartAuction = async () => {
    if (!isMyTurn || deck.length === 0) return;
    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'choose_action' || g.turnUid !== uid) return current;
      const curDeck = [...normalizeList(g.deck)];
      if (curDeck.length === 0) return current;

      const animalId = curDeck.shift();
      const animal = ANIMAL_BY_ID[animalId];
      const nextMoneyHands = {};
      for (const pid of current.playerOrder) {
        nextMoneyHands[pid] = sortMoney(normalizeList(g.moneyHands?.[pid]));
      }

      let nextDonkeys = Number(g.donkeysRevealed || 0);
      let donkeyNotice = null;
      const nextLog = [...normalizeList(g.log)];

      if (animal?.isDonkey) {
        const bonus = DONKEY_BONUSES[Math.min(nextDonkeys, DONKEY_BONUSES.length - 1)] || 500;
        nextDonkeys += 1;
        for (const pid of current.playerOrder) {
          nextMoneyHands[pid] = sortMoney([...nextMoneyHands[pid], bonus]);
        }
        donkeyNotice = { count: nextDonkeys, bonus, by: uid };
        nextLog.push(
          `🫏 Donkey #${nextDonkeys} flipped! Everyone receives a +${bonus} banknote!`
        );
      }

      nextLog.push(
        `🔨 ${current.players[uid]?.name || 'Player'} opened an auction for ${animal?.emoji || ''} ${
          animal?.name || animalId
        } (${animal?.value || 0} pts)!`
      );

      return {
        ...current,
        game: {
          ...g,
          phase: 'auction',
          deck: curDeck,
          donkeysRevealed: nextDonkeys,
          donkeyNotice,
          moneyHands: nextMoneyHands,
          auction: {
            animalId,
            auctioneerUid: uid,
            highBid: 0,
            highBidderUid: null,
            passedUids: [],
            winnerUid: null,
            payerUid: null,
            payeeUid: null,
            boughtByAuctioneer: false,
          },
          log: nextLog.slice(-18),
        },
      };
    });
  };

  const handlePlaceBid = async (bidAmount) => {
    const amount = Math.floor(Number(bidAmount) / 10) * 10;
    if (!canIBidNow || !auction || amount <= (auction.highBid || 0) || amount > myTotalCash) return;

    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'auction' || !g.auction) return current;
      const auc = g.auction;
      if (auc.auctioneerUid === uid || auc.highBidderUid === uid) return current;
      const passed = normalizeList(auc.passedUids);
      if (passed.includes(uid)) return current;
      const cash = sumMoney(g.moneyHands?.[uid]);
      if (amount <= (auc.highBid || 0) || amount > cash) return current;

      const othersExceptMeAndAuc = current.playerOrder.filter(
        (pid) => pid !== auc.auctioneerUid && pid !== uid
      );
      const everyoneElsePassed = othersExceptMeAndAuc.every((pid) => passed.includes(pid));
      const nextLog = [
        ...normalizeList(g.log),
        `💵 ${current.players[uid]?.name || 'Player'} bid ${amount}!`,
      ];

      return {
        ...current,
        game: {
          ...g,
          phase: everyoneElsePassed ? 'auction_decide' : 'auction',
          auction: {
            ...auc,
            highBid: amount,
            highBidderUid: uid,
          },
          log: nextLog.slice(-18),
        },
      };
    });
  };

  const handlePassAuction = async () => {
    if (game.phase !== 'auction' || !auction || isAuctioneer || haveIPassed || amIHighBidder) return;
    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'auction' || !g.auction) return current;
      const auc = g.auction;
      if (auc.auctioneerUid === uid || auc.highBidderUid === uid) return current;
      const passed = normalizeList(auc.passedUids);
      if (passed.includes(uid)) return current;

      const nextPassed = [...passed, uid];
      const eligibleBidders = current.playerOrder.filter((pid) => pid !== auc.auctioneerUid);
      const remainingActive = eligibleBidders.filter(
        (pid) => !nextPassed.includes(pid) && pid !== auc.highBidderUid
      );
      const nextLog = [
        ...normalizeList(g.log),
        `${current.players[uid]?.name || 'Player'} passed.`,
      ];

      // Nobody bid and everyone passed -> Auctioneer gets it FREE!
      if (!auc.highBidderUid && remainingActive.length === 0) {
        const nextAnimals = { ...(g.animals || {}) };
        const aucZoo = { ...(nextAnimals[auc.auctioneerUid] || {}) };
        aucZoo[auc.animalId] = (aucZoo[auc.animalId] || 0) + 1;
        nextAnimals[auc.auctioneerUid] = aucZoo;
        const animal = ANIMAL_BY_ID[auc.animalId];
        nextLog.push(
          `🎁 No bids! ${current.players[auc.auctioneerUid]?.name || 'Auctioneer'} got ${
            animal?.emoji || ''
          } ${animal?.name || auc.animalId} for FREE!`
        );
        return {
          ...current,
          game: finalizeTurnOrFinish(
            { ...g, animals: nextAnimals },
            current.playerOrder,
            current.players,
            auc.auctioneerUid,
            nextLog
          ),
        };
      }

      // Someone holds the high bid and everyone else passed -> Auctioneer decides Sell vs Buy-Out!
      if (auc.highBidderUid && remainingActive.length === 0) {
        return {
          ...current,
          game: {
            ...g,
            phase: 'auction_decide',
            auction: { ...auc, passedUids: nextPassed },
            log: nextLog.slice(-18),
          },
        };
      }

      return {
        ...current,
        game: {
          ...g,
          auction: { ...auc, passedUids: nextPassed },
          log: nextLog.slice(-18),
        },
      };
    });
  };

  const handleCloseAuctionGavel = async () => {
    if (game.phase !== 'auction' || !isAuctioneer || !auction?.highBidderUid) return;
    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'auction' || !g.auction || g.auction.auctioneerUid !== uid) {
        return current;
      }
      if (!g.auction.highBidderUid) return current;
      const nextLog = [
        ...normalizeList(g.log),
        `🔨 Going once… going twice… SOLD at ${g.auction.highBid} to ${
          current.players[g.auction.highBidderUid]?.name || 'Player'
        }!`,
      ];
      return {
        ...current,
        game: {
          ...g,
          phase: 'auction_decide',
          log: nextLog.slice(-18),
        },
      };
    });
  };

  const handleAuctioneerDecision = async (buyMyself) => {
    if (game.phase !== 'auction_decide' || !isAuctioneer || !auction) return;
    if (buyMyself && myTotalCash < auction.highBid) return;

    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'auction_decide' || !g.auction || g.auction.auctioneerUid !== uid) {
        return current;
      }
      const auc = g.auction;
      if (buyMyself && sumMoney(g.moneyHands?.[uid]) < auc.highBid) return current;

      const payerUid = buyMyself ? uid : auc.highBidderUid;
      const payeeUid = buyMyself ? auc.highBidderUid : uid;
      const winnerUid = buyMyself ? uid : auc.highBidderUid;
      const animal = ANIMAL_BY_ID[auc.animalId];

      const nextLog = [
        ...normalizeList(g.log),
        buyMyself
          ? `✋ ${current.players[uid]?.name} exercised Buy-Out! Paying ${auc.highBid} to ${
              current.players[auc.highBidderUid]?.name
            } to keep ${animal?.emoji || ''} ${animal?.name}!`
          : `💰 ${current.players[uid]?.name} sold ${animal?.emoji || ''} ${animal?.name} to ${
              current.players[auc.highBidderUid]?.name
            } for ${auc.highBid}!`,
      ];

      return {
        ...current,
        game: {
          ...g,
          phase: 'auction_pay',
          auction: {
            ...auc,
            winnerUid,
            payerUid,
            payeeUid,
            boughtByAuctioneer: buyMyself,
          },
          log: nextLog.slice(-18),
        },
      };
    });
  };

  const handleConfirmAuctionPayment = async () => {
    if (!isMyPayment || !auction || selectedBillsSum < auction.highBid) return;
    const pickedIndices = [...selectedBillIndices];
    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'auction_pay' || !g.auction || g.auction.payerUid !== uid) {
        return current;
      }
      const auc = g.auction;
      const payerHand = sortMoney(normalizeList(g.moneyHands?.[uid]));
      const pickedSet = new Set(pickedIndices);
      const paidCards = [];
      const remainingCards = [];
      payerHand.forEach((v, idx) => {
        if (pickedSet.has(idx)) paidCards.push(v);
        else remainingCards.push(v);
      });
      const paidSum = sumMoney(paidCards);
      if (paidSum < auc.highBid) return current;

      const payeeHand = sortMoney([...normalizeList(g.moneyHands?.[auc.payeeUid]), ...paidCards]);
      const nextMoneyHands = {
        ...(g.moneyHands || {}),
        [uid]: remainingCards,
        [auc.payeeUid]: payeeHand,
      };

      const nextAnimals = { ...(g.animals || {}) };
      const winZoo = { ...(nextAnimals[auc.winnerUid] || {}) };
      winZoo[auc.animalId] = (winZoo[auc.animalId] || 0) + 1;
      nextAnimals[auc.winnerUid] = winZoo;

      const animal = ANIMAL_BY_ID[auc.animalId];
      const overpayNote = paidSum > auc.highBid ? ` (overpaid ${paidSum}, no change!)` : '';
      const nextLog = [
        ...normalizeList(g.log),
        `✅ ${current.players[uid]?.name} paid ${paidCards.length} bill${
          paidCards.length === 1 ? '' : 's'
        }${overpayNote} → ${current.players[auc.winnerUid]?.name} took ${animal?.emoji || ''} ${
          animal?.name
        }!${winZoo[auc.animalId] >= 4 ? ` ★ QUARTET COMPLETE!` : ''}`,
      ];

      return {
        ...current,
        game: finalizeTurnOrFinish(
          { ...g, moneyHands: nextMoneyHands, animals: nextAnimals },
          current.playerOrder,
          current.players,
          auc.auctioneerUid,
          nextLog
        ),
      };
    });
  };

  // ---------------- COW TRADE (KUHHANDEL) ACTIONS ----------------

  const handleInitiateCowTrade = async (tradeSpec) => {
    if (!isMyTurn) return;
    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'choose_action' || g.turnUid !== uid) return current;
      const myC = getAnimalCount(g.animals, uid, tradeSpec.animalId);
      const theirC = getAnimalCount(g.animals, tradeSpec.targetUid, tradeSpec.animalId);
      if (myC < 1 || myC >= 4 || theirC < 1 || theirC >= 4) return current;
      const stakeCount = myC === 2 && theirC === 2 ? 2 : 1;
      const animal = ANIMAL_BY_ID[tradeSpec.animalId];

      const nextLog = [
        ...normalizeList(g.log),
        `🤝 COW TRADE! ${current.players[uid]?.name} challenged ${
          current.players[tradeSpec.targetUid]?.name
        } for ${stakeCount}× ${animal?.emoji || ''} ${animal?.name}!`,
      ];

      return {
        ...current,
        game: {
          ...g,
          phase: 'trade_offer',
          donkeyNotice: null,
          trade: {
            animalId: tradeSpec.animalId,
            challengerUid: uid,
            targetUid: tradeSpec.targetUid,
            stakeCount,
            round: 1,
            challengerOffer: null,
            targetOffer: null,
            resolution: null,
          },
          log: nextLog.slice(-18),
        },
      };
    });
  };

  const handleSubmitTradeOffer = async () => {
    if (!isMyTradeOffer || !trade) return;
    if (myMoney.length > 0 && selectedBillIndices.length === 0) return;
    const pickedIndices = [...selectedBillIndices];
    playCardFlip();

    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'trade_offer' || !g.trade || g.trade.challengerUid !== uid) {
        return current;
      }
      const hand = sortMoney(normalizeList(g.moneyHands?.[uid]));
      const pickedSet = new Set(pickedIndices);
      const offerCards = [];
      hand.forEach((v, idx) => {
        if (pickedSet.has(idx)) offerCards.push(v);
      });
      if (hand.length > 0 && offerCards.length === 0) return current;

      const nextLog = [
        ...normalizeList(g.log),
        `🃏 ${current.players[uid]?.name} laid ${offerCards.length} face-down card${
          offerCards.length === 1 ? '' : 's'
        } on the table…`,
      ];

      return {
        ...current,
        game: {
          ...g,
          phase: 'trade_respond',
          trade: {
            ...g.trade,
            challengerOffer: offerCards,
          },
          log: nextLog.slice(-18),
        },
      };
    });
  };

  const handleAcceptHiddenOffer = async () => {
    if (!isMyTradeResponse || !trade) return;
    playCardFlip();

    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'trade_respond' || !g.trade || g.trade.targetUid !== uid) {
        return current;
      }
      const tr = g.trade;
      const offerCards = normalizeList(tr.challengerOffer).map(Number);

      // Remove offer cards from challenger hand
      const chalHand = [...sortMoney(normalizeList(g.moneyHands?.[tr.challengerUid]))];
      for (const val of offerCards) {
        const idx = chalHand.indexOf(val);
        if (idx >= 0) chalHand.splice(idx, 1);
      }
      const targHand = sortMoney([...normalizeList(g.moneyHands?.[uid]), ...offerCards]);

      const nextMoneyHands = {
        ...(g.moneyHands || {}),
        [tr.challengerUid]: chalHand,
        [uid]: targHand,
      };

      const nextAnimals = { ...(g.animals || {}) };
      const chalZoo = { ...(nextAnimals[tr.challengerUid] || {}) };
      const targZoo = { ...(nextAnimals[uid] || {}) };
      chalZoo[tr.animalId] = (chalZoo[tr.animalId] || 0) + tr.stakeCount;
      targZoo[tr.animalId] = Math.max(0, (targZoo[tr.animalId] || 0) - tr.stakeCount);
      nextAnimals[tr.challengerUid] = chalZoo;
      nextAnimals[uid] = targZoo;

      const animal = ANIMAL_BY_ID[tr.animalId];
      const nextLog = [
        ...normalizeList(g.log),
        `🤲 ${current.players[uid]?.name} accepted the hidden offer (${offerCards.length} card${
          offerCards.length === 1 ? '' : 's'
        }) and handed ${tr.stakeCount}× ${animal?.emoji || ''} ${animal?.name} to ${
          current.players[tr.challengerUid]?.name
        }!`,
      ];

      return {
        ...current,
        game: {
          ...g,
          phase: 'trade_reveal',
          moneyHands: nextMoneyHands,
          animals: nextAnimals,
          trade: {
            ...tr,
            targetOffer: [],
            resolution: {
              accepted: true,
              challengerSum: sumMoney(offerCards),
              targetSum: 0,
              winnerUid: tr.challengerUid,
              wasTieBreakFree: false,
            },
          },
          log: nextLog.slice(-18),
        },
      };
    });
  };

  const handleSubmitCounterBid = async () => {
    if (!isMyTradeResponse || !trade) return;
    if (myMoney.length > 0 && selectedBillIndices.length === 0) return;
    const pickedIndices = [...selectedBillIndices];
    playCardFlip();

    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'trade_respond' || !g.trade || g.trade.targetUid !== uid) {
        return current;
      }
      const tr = g.trade;
      const chalOffer = normalizeList(tr.challengerOffer).map(Number);
      const targHandFull = sortMoney(normalizeList(g.moneyHands?.[uid]));
      const pickedSet = new Set(pickedIndices);
      const targOffer = [];
      targHandFull.forEach((v, idx) => {
        if (pickedSet.has(idx)) targOffer.push(v);
      });
      if (targHandFull.length > 0 && targOffer.length === 0) return current;

      const chalSum = sumMoney(chalOffer);
      const targSum = sumMoney(targOffer);
      const animal = ANIMAL_BY_ID[tr.animalId];

      // EXACT TIE ON ROUND 1 -> Both take cards back and bid a 2nd time!
      if (chalSum === targSum && tr.round === 1) {
        const nextLog = [
          ...normalizeList(g.log),
          `⚡ EXACT TIE on Cow Trade! ${current.players[tr.challengerUid]?.name} and ${
            current.players[uid]?.name
          } must bid again!`,
        ];
        return {
          ...current,
          game: {
            ...g,
            phase: 'trade_offer',
            trade: {
              ...tr,
              round: 2,
              challengerOffer: null,
              targetOffer: null,
              resolution: null,
            },
            log: nextLog.slice(-18),
          },
        };
      }

      // EXACT TIE ON ROUND 2 -> Challenger wins animal(s) for FREE! (no money lost)
      if (chalSum === targSum && tr.round >= 2) {
        const nextAnimals = { ...(g.animals || {}) };
        const chalZoo = { ...(nextAnimals[tr.challengerUid] || {}) };
        const targZoo = { ...(nextAnimals[uid] || {}) };
        chalZoo[tr.animalId] = (chalZoo[tr.animalId] || 0) + tr.stakeCount;
        targZoo[tr.animalId] = Math.max(0, (targZoo[tr.animalId] || 0) - tr.stakeCount);
        nextAnimals[tr.challengerUid] = chalZoo;
        nextAnimals[uid] = targZoo;

        const nextLog = [
          ...normalizeList(g.log),
          `⚡ SECOND TIE! By rule, ${current.players[tr.challengerUid]?.name} wins ${
            tr.stakeCount
          }× ${animal?.emoji || ''} ${animal?.name} for FREE!`,
        ];

        return {
          ...current,
          game: {
            ...g,
            phase: 'trade_reveal',
            animals: nextAnimals,
            trade: {
              ...tr,
              targetOffer: targOffer,
              resolution: {
                accepted: false,
                challengerSum: chalSum,
                targetSum: targSum,
                winnerUid: tr.challengerUid,
                wasTieBreakFree: true,
              },
            },
            log: nextLog.slice(-18),
          },
        };
      }

      // CLEAR WINNER -> Both players exchange their bid cards & keep the opponent's money!
      const chalRemaining = [...sortMoney(normalizeList(g.moneyHands?.[tr.challengerUid]))];
      for (const val of chalOffer) {
        const i = chalRemaining.indexOf(val);
        if (i >= 0) chalRemaining.splice(i, 1);
      }
      const targRemaining = [...targHandFull];
      for (const val of targOffer) {
        const i = targRemaining.indexOf(val);
        if (i >= 0) targRemaining.splice(i, 1);
      }

      const nextMoneyHands = {
        ...(g.moneyHands || {}),
        [tr.challengerUid]: sortMoney([...chalRemaining, ...targOffer]),
        [uid]: sortMoney([...targRemaining, ...chalOffer]),
      };

      const winnerUid = chalSum > targSum ? tr.challengerUid : uid;
      const loserUid = winnerUid === tr.challengerUid ? uid : tr.challengerUid;

      const nextAnimals = { ...(g.animals || {}) };
      const winZoo = { ...(nextAnimals[winnerUid] || {}) };
      const loseZoo = { ...(nextAnimals[loserUid] || {}) };
      winZoo[tr.animalId] = (winZoo[tr.animalId] || 0) + tr.stakeCount;
      loseZoo[tr.animalId] = Math.max(0, (loseZoo[tr.animalId] || 0) - tr.stakeCount);
      nextAnimals[winnerUid] = winZoo;
      nextAnimals[loserUid] = loseZoo;

      const nextLog = [
        ...normalizeList(g.log),
        `⚔️ BLUFF DUEL! ${current.players[winnerUid]?.name} outbid ${
          current.players[loserUid]?.name
        } and claimed ${tr.stakeCount}× ${animal?.emoji || ''} ${animal?.name}!${
          winZoo[tr.animalId] >= 4 ? ' ★ QUARTET COMPLETE!' : ''
        }`,
      ];

      return {
        ...current,
        game: {
          ...g,
          phase: 'trade_reveal',
          moneyHands: nextMoneyHands,
          animals: nextAnimals,
          trade: {
            ...tr,
            targetOffer: targOffer,
            resolution: {
              accepted: false,
              challengerSum: chalSum,
              targetSum: targSum,
              winnerUid,
              wasTieBreakFree: false,
            },
          },
          log: nextLog.slice(-18),
        },
      };
    });
  };

  const handleFinishTradeReveal = async () => {
    if (game.phase !== 'trade_reveal' || !trade) return;
    await updateRoomPublic(room.code, (current) => {
      const g = current?.game;
      if (!g || g.phase !== 'trade_reveal' || !g.trade) return current;
      return {
        ...current,
        game: finalizeTurnOrFinish(
          g,
          current.playerOrder,
          current.players,
          g.trade.challengerUid,
          normalizeList(g.log)
        ),
      };
    });
  };

  const handlePlayAgain = async () => {
    await updateRoomPublic(room.code, (current) => {
      const promoted = promoteSpectators(current);
      return {
        ...promoted,
        game: createInitialKuhhandelState(promoted.playerOrder),
      };
    });
  };

  const activeActorUid =
    game.phase === 'auction' || game.phase === 'auction_decide'
      ? auction?.auctioneerUid
      : game.phase === 'auction_pay'
      ? auction?.payerUid
      : game.phase === 'trade_offer'
      ? trade?.challengerUid
      : game.phase === 'trade_respond'
      ? trade?.targetUid
      : game.turnUid;

  const amIInvolvedInTrade = Boolean(
    trade && (trade.challengerUid === uid || trade.targetUid === uid)
  );

  // Completed quartets scoreboard for finished phase
  const finalStandings = useMemo(() => {
    if (game.phase !== 'finished') return [];
    return [...playerOrder]
      .map((pid) => ({
        pid,
        name: nameOf(pid),
        ...computeKuhhandelScore(animalsMap[pid]),
      }))
      .sort((a, b) => b.total - a.total);
  }, [game.phase, playerOrder, animalsMap]);

  const minNextBid = (auction?.highBid || 0) + 10;

  return (
    <section className="card game-stage kh-stage">
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="calm-game-name">Kuhhandel</span>
          <span className="pill pill-warm">🐄 {deck.length} Animals Left</span>
          <span className="pill pill-soft">
            🫏 Donkeys: {game.donkeysRevealed || 0}/4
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
          <strong>Kuhhandel / Cow Trade Rules (2nd Edition, 2–5 Players):</strong> Collect complete{' '}
          <strong>4-of-a-kind animal quartets</strong> (10 animals worth 10 to 1,000 pts). On your
          turn, either <strong>Auction</strong> the top animal card OR challenge someone who shares
          an animal to a secret <strong>Cow Trade</strong> (opponent cannot refuse!).
          <br />• <strong>Auctions:</strong> Highest bid wins — unless the Auctioneer exercises{' '}
          <strong>Buy-Out</strong> (pays the high bid to the high bidder to keep the animal!).{' '}
          <strong>No change</strong> is ever given. Flipping a <strong>Donkey (500)</strong>{' '}
          immediately deals bonus cash to everyone (50 / 100 / 200 / 500)!
          <br />• <strong>Cow Trade (Bluffing):</strong> Challenger lays any money cards face-down
          (including <strong>0-cards to bluff!</strong>). Opponent either takes the hidden offer or
          lays a counter-bid — both keep the opponent’s cash, and the higher bid takes the animal(s)
          (2-for-2 if both hold 2!). Tied bids repeat once; a 2nd tie gives Challenger the animal
          free!
          <br />• <strong>Scoring:</strong>{' '}
          <code>(Sum of completed quartet values) × (Number of quartets)</code>. Cash is worth 0 at
          the end!
        </div>
      )}

      {/* HOLD'EM GREEN ROUND POKER TABLE: OPEN BARNS AROUND THE RAIL + LIVE AUCTION / COW TRADE CENTER */}
      <PokerTableStage
        playerOrder={playerOrder}
        anchorUid={uid}
        railLabel="🐄 KUHHAΝDEL · AUCTION & BLUFF"
        className="is-kh-table"
        renderSeat={(pid, { origIdx, isAnchor }) => {
          const isTurn = game.phase !== 'finished' && activeActorUid === pid;
          const pMoneyCount = normalizeList(game.moneyHands?.[pid]).length;
          const pAnimals = animalsMap[pid] || {};
          const ownedList = KUHHANDEL_ANIMALS.filter((a) => Number(pAnimals[a.id] || 0) > 0);
          const isHigh = game.phase === 'auction' && auction?.highBidderUid === pid;
          const hasPassed = game.phase === 'auction' && passedUids.includes(pid);

          return (
            <div
              className={`poker-seat-pod is-kh-pod ${isTurn ? 'is-active-turn' : ''} ${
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
                    {isHigh ? (
                      <span className="poker-badge is-turn">Bid {auction.highBid}</span>
                    ) : hasPassed ? (
                      <span className="poker-badge is-danger">Pass</span>
                    ) : isTurn ? (
                      <span className="poker-badge is-turn">Turn</span>
                    ) : (
                      <span>💵 {pMoneyCount} bills</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="kh-seat-barn" title="Openly visible animal collection">
                {ownedList.length === 0 ? (
                  <span className="kh-seat-empty">No animals yet</span>
                ) : (
                  ownedList.map((a) => {
                    const cnt = Number(pAnimals[a.id] || 0);
                    return (
                      <span
                        key={a.id}
                        className={`kh-seat-animal-chip ${cnt >= 4 ? 'is-quartet' : ''}`}
                        title={`${a.name} (${a.value} pts) ×${cnt}`}
                      >
                        <span>{a.emoji}</span>
                        <strong>{cnt >= 4 ? '★4' : `×${cnt}`}</strong>
                      </span>
                    );
                  })
                )}
              </div>
            </div>
          );
        }}
      >
        {/* 1. CHOOSE ACTION PHASE */}
        {game.phase === 'choose_action' && (
          <div className="kh-felt-panel">
            <div className="kh-felt-deck-row">
              <div className="pile-deck-stack" aria-hidden="true">
                {deck.length > 0 ? (
                  <>
                    <span className="pile-stack-layer is-back" />
                    <span className="pile-stack-layer is-mid" />
                    <div className="kh-deck-back-face">🐄</div>
                    <span className="pile-count-badge">{deck.length}</span>
                  </>
                ) : (
                  <div className="pile-table-emblem">0</div>
                )}
              </div>

              <div className="kh-felt-info">
                <div className="display-title pile-title">
                  {isMyTurn ? 'Your Turn at the Market' : `${nameOf(game.turnUid)}’s Turn`}
                </div>
                <p className="muted-tiny" style={{ margin: '3px 0 8px' }}>
                  {deck.length > 0
                    ? `${deck.length} animal${deck.length === 1 ? '' : 's'} left in deck · ${
                        isMyTurn
                          ? 'Auction the next animal or challenge a Cow Trade!'
                          : `Waiting for ${nameOf(game.turnUid)} to choose…`
                      }`
                    : 'Deck empty! Players must finish remaining Cow Trades.'}
                </p>

                {isMyTurn && (
                  <div className="kh-action-btns">
                    {deck.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleStartAuction}
                      >
                        🔨 Auction Top Animal
                      </button>
                    )}
                    <button
                      type="button"
                      className={`btn ${showTradePicker ? 'btn-primary' : 'btn-secondary'}`}
                      disabled={myValidTrades.length === 0}
                      onClick={() => setShowTradePicker((v) => !v)}
                      title={
                        myValidTrades.length === 0
                          ? 'You need to share an animal type with another player first'
                          : 'Challenge an opponent to a secret bluffing trade'
                      }
                    >
                      🤝 Cow Trade ({myValidTrades.length})
                    </button>
                  </div>
                )}
              </div>
            </div>

            {isMyTurn && showTradePicker && myValidTrades.length > 0 && (
              <div className="kh-trade-picker">
                <div className="muted-tiny" style={{ marginBottom: 6 }}>
                  Pick an animal &amp; opponent to challenge (they cannot refuse!):
                </div>
                <div className="kh-trade-options">
                  {myValidTrades.map((t) => {
                    const a = ANIMAL_BY_ID[t.animalId];
                    return (
                      <button
                        key={`${t.animalId}-${t.targetUid}`}
                        type="button"
                        className="kh-trade-opt-btn"
                        onClick={() => handleInitiateCowTrade(t)}
                      >
                        <span>
                          {a.emoji} <strong>{a.name}</strong> ({a.value})
                        </span>
                        <span className="kh-trade-opt-vs">
                          vs {nameOf(t.targetUid)} ·{' '}
                          <strong>
                            {t.stakeCount === 2 ? '2-for-2!' : '1-for-1'}
                          </strong>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. LIVE OPEN AUCTION PHASE */}
        {game.phase === 'auction' && auction && (
          <div className="kh-felt-panel">
            {game.donkeyNotice && (
              <div className="kh-donkey-banner">
                🫏 <strong>DONKEY PAYDAY #{game.donkeyNotice.count}!</strong> Everyone received a{' '}
                <strong>+{game.donkeyNotice.bonus}</strong> banknote!
              </div>
            )}

            <div className="kh-auction-stage">
              <KuhhandelAnimalCard animalId={auction.animalId} />
              <div className="kh-auction-body">
                <span className="pill pill-warm">
                  🔨 Auctioneer: {nameOf(auction.auctioneerUid)}
                </span>
                <div className="kh-high-bid-box">
                  <span className="muted-tiny">Current Highest Bid</span>
                  <div className="kh-high-bid-val">
                    {auction.highBid > 0 ? (
                      <>
                        <strong>{auction.highBid}</strong>{' '}
                        <span className="kh-high-bidder">by {nameOf(auction.highBidderUid)}</span>
                      </>
                    ) : (
                      <span className="kh-no-bids">No bids yet (Free if all pass!)</span>
                    )}
                  </div>
                </div>

                {isAuctioneer ? (
                  <div className="kh-bid-controls">
                    {auction.highBidderUid ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleCloseAuctionGavel}
                      >
                        🔨 Going Once… SOLD at {auction.highBid}!
                      </button>
                    ) : (
                      <span className="muted-tiny">
                        Waiting for other players to bid or pass…
                      </span>
                    )}
                  </div>
                ) : amIHighBidder ? (
                  <span className="pill pill-success">✓ You hold the highest bid ({auction.highBid})!</span>
                ) : haveIPassed ? (
                  <span className="muted-tiny">You passed on this auction.</span>
                ) : (
                  <div className="kh-bid-controls">
                    <div className="kh-quick-bids">
                      {[10, 20, 50, 100].map((inc) => {
                        const nextVal = (auction.highBid || 0) + inc;
                        const canAfford = nextVal <= myTotalCash;
                        return (
                          <button
                            key={inc}
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={!canAfford}
                            onClick={() => handlePlaceBid(nextVal)}
                          >
                            Bid {nextVal}
                          </button>
                        );
                      })}
                    </div>
                    <div className="kh-bid-bottom-row">
                      <input
                        type="number"
                        className="input kh-bid-input"
                        step={10}
                        min={minNextBid}
                        max={myTotalCash}
                        placeholder={`≥ ${minNextBid}`}
                        value={customBid}
                        onChange={(e) => setCustomBid(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={
                          !canIBidNow ||
                          Number(customBid) < minNextBid ||
                          Number(customBid) > myTotalCash
                        }
                        onClick={() => handlePlaceBid(Number(customBid))}
                      >
                        Bid
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={handlePassAuction}
                      >
                        Pass
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 3. AUCTIONEER BUY-OUT DECISION */}
        {game.phase === 'auction_decide' && auction && (
          <div className="kh-felt-panel">
            <div className="kh-auction-stage">
              <KuhhandelAnimalCard animalId={auction.animalId} />
              <div className="kh-auction-body">
                <span className="pill pill-warm">⚖️ Auctioneer’s Right</span>
                <div className="display-title pile-title" style={{ fontSize: 18 }}>
                  High Bid: {auction.highBid} by {nameOf(auction.highBidderUid)}
                </div>
                {isAuctioneer ? (
                  <div className="kh-action-btns">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleAuctioneerDecision(false)}
                    >
                      💰 Sell for {auction.highBid}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={myTotalCash < auction.highBid}
                      onClick={() => handleAuctioneerDecision(true)}
                      title={
                        myTotalCash < auction.highBid
                          ? `You need at least ${auction.highBid} cash to Buy-Out`
                          : `Pay ${auction.highBid} to ${nameOf(auction.highBidderUid)} and keep this animal!`
                      }
                    >
                      ✋ Buy It Myself ({auction.highBid})
                    </button>
                  </div>
                ) : (
                  <p className="muted-tiny">
                    Waiting for <strong>{nameOf(auction.auctioneerUid)}</strong> to sell or buy it
                    themselves…
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 4. AUCTION PAYMENT (NO CHANGE!) */}
        {game.phase === 'auction_pay' && auction && (
          <div className="kh-felt-panel">
            <div className="kh-auction-stage">
              <KuhhandelAnimalCard animalId={auction.animalId} />
              <div className="kh-auction-body">
                <span className="pill pill-accent">💵 Payment (No Change!)</span>
                <p className="muted-tiny" style={{ margin: '4px 0' }}>
                  <strong>{nameOf(auction.payerUid)}</strong> owes{' '}
                  <strong>{auction.highBid}</strong> to <strong>{nameOf(auction.payeeUid)}</strong>{' '}
                  → <strong>{nameOf(auction.winnerUid)}</strong> gets{' '}
                  <strong>{ANIMAL_BY_ID[auction.animalId]?.name}</strong>.
                </p>
                {isMyPayment ? (
                  <div className="stack-xs">
                    <div className="kh-pay-meter">
                      Selected: <strong>{selectedBillsSum}</strong> / Required:{' '}
                      <strong>{auction.highBid}</strong>
                      {selectedBillsSum > auction.highBid && (
                        <span className="kh-overpay-tag">
                          (+{selectedBillsSum - auction.highBid} overpay)
                        </span>
                      )}
                    </div>
                    <div className="kh-action-btns">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={selectedBillsSum < auction.highBid}
                        onClick={handleConfirmAuctionPayment}
                      >
                        Pay {selectedBillsSum} ({selectedBillIndices.length} bill
                        {selectedBillIndices.length === 1 ? '' : 's'})
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          setSelectedBillIndices(autoSelectPaymentIndices(myMoney, auction.highBid))
                        }
                      >
                        ✨ Auto-Pick
                      </button>
                    </div>
                    <span className="muted-tiny">Tap bills in your hand below to adjust.</span>
                  </div>
                ) : (
                  <span className="muted-tiny">
                    Waiting for {nameOf(auction.payerUid)} to hand over banknotes…
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 5. COW TRADE — CHALLENGER SECRET OFFER */}
        {game.phase === 'trade_offer' && trade && (
          <div className="kh-felt-panel">
            <div className="kh-auction-stage">
              <KuhhandelAnimalCard animalId={trade.animalId} count={trade.stakeCount} />
              <div className="kh-auction-body">
                <span className="pill pill-warm">
                  🤝 Cow Trade {trade.round === 2 ? '· ⚡ TIE-BREAKER ROUND 2' : ''}
                </span>
                <div className="display-title pile-title" style={{ fontSize: 17 }}>
                  {nameOf(trade.challengerUid)} vs {nameOf(trade.targetUid)} (
                  {trade.stakeCount === 2 ? '2-for-2!' : '1-for-1'})
                </div>
                {isMyTradeOffer ? (
                  <div className="stack-xs">
                    <p className="muted-tiny" style={{ margin: 0 }}>
                      Select secret banknotes from your hand below (include <strong>0-cards</strong>{' '}
                      to bluff!).
                    </p>
                    <div className="kh-pay-meter">
                      Secret Offer: <strong>{selectedBillIndices.length} card(s)</strong> · Total:{' '}
                      <strong>{selectedBillsSum}</strong>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={myMoney.length > 0 && selectedBillIndices.length === 0}
                      onClick={handleSubmitTradeOffer}
                    >
                      🃏 Lay {selectedBillIndices.length} Card
                      {selectedBillIndices.length === 1 ? '' : 's'} Face-Down
                    </button>
                  </div>
                ) : (
                  <p className="muted-tiny">
                    <strong>{nameOf(trade.challengerUid)}</strong> is secretly stacking banknotes
                    face-down…
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 6. COW TRADE — TARGET ACCEPT OR COUNTER-BID */}
        {game.phase === 'trade_respond' && trade && (
          <div className="kh-felt-panel">
            <div className="kh-auction-stage">
              <KuhhandelAnimalCard animalId={trade.animalId} count={trade.stakeCount} />
              <div className="kh-auction-body">
                <span className="pill pill-warm">
                  🃏 {normalizeList(trade.challengerOffer).length} Face-Down Card
                  {normalizeList(trade.challengerOffer).length === 1 ? '' : 's'} Offered
                </span>
                <div className="kh-facedown-pile" aria-hidden="true">
                  {Array.from({
                    length: Math.max(1, Math.min(normalizeList(trade.challengerOffer).length, 7)),
                  }).map((_, i) => (
                    <span key={i} className="kh-facedown-bill">
                      ?
                    </span>
                  ))}
                </div>
                {isMyTradeResponse ? (
                  <div className="stack-xs">
                    <p className="muted-tiny" style={{ margin: 0 }}>
                      Accept <strong>{nameOf(trade.challengerUid)}’s</strong> hidden offer, OR
                      select bills below to Counter-Bid!
                    </p>
                    <div className="kh-action-btns">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleAcceptHiddenOffer}
                      >
                        🤲 Accept Offer &amp; Give {trade.stakeCount}×{' '}
                        {ANIMAL_BY_ID[trade.animalId]?.name}
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={myMoney.length > 0 && selectedBillIndices.length === 0}
                        onClick={handleSubmitCounterBid}
                      >
                        ⚔️ Counter-Bid ({selectedBillIndices.length} · {selectedBillsSum})
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="muted-tiny">
                    Waiting for <strong>{nameOf(trade.targetUid)}</strong> to accept the hidden
                    offer or counter-bid…
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 7. COW TRADE — DRAMATIC REVEAL */}
        {game.phase === 'trade_reveal' && trade?.resolution && (
          <div className="kh-felt-panel">
            <div className="kh-auction-stage">
              <KuhhandelAnimalCard animalId={trade.animalId} count={trade.stakeCount} />
              <div className="kh-auction-body">
                <span className="pill pill-success">
                  {trade.resolution.accepted
                    ? '🤲 Offer Accepted!'
                    : trade.resolution.wasTieBreakFree
                    ? '⚡ 2nd Tie — Won Free!'
                    : '⚔️ Bluff Duel Resolved!'}
                </span>
                <div className="display-title pile-title" style={{ fontSize: 18 }}>
                  {nameOf(trade.resolution.winnerUid)} won {trade.stakeCount}×{' '}
                  {ANIMAL_BY_ID[trade.animalId]?.name}!
                </div>

                {amIInvolvedInTrade ? (
                  <div className="kh-secret-reveal-box">
                    <span className="muted-tiny">Secret Bid Totals (Only Traders See):</span>
                    <div className="kh-secret-reveal-nums">
                      <span>
                        {nameOf(trade.challengerUid)}:{' '}
                        <strong>{trade.resolution.challengerSum}</strong>
                      </span>
                      {!trade.resolution.accepted && (
                        <span>
                          {nameOf(trade.targetUid)}: <strong>{trade.resolution.targetSum}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="muted-tiny">
                    Exact bid amounts remain secret between {nameOf(trade.challengerUid)} &amp;{' '}
                    {nameOf(trade.targetUid)}!
                  </p>
                )}

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleFinishTradeReveal}
                >
                  Continue →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 8. FINAL SCOREBOARD */}
        {game.phase === 'finished' && (
          <div className="poker-center-summary">
            <span className="pill pill-warm">🏆 Final Market Scores</span>
            <h3 className="display-title summary-score">
              {normalizeList(game.winnerIds).includes(uid)
                ? 'You Win Kuhhandel!'
                : `${normalizeList(game.winnerIds).map(nameOf).join(' & ')} Win!`}
            </h3>
            <div className="kh-scoreboard-list">
              {finalStandings.map((row, idx) => (
                <div
                  key={row.pid}
                  className={`kh-score-row ${idx === 0 ? 'is-winner' : ''}`}
                >
                  <div>
                    <strong>
                      #{idx + 1} {row.name}
                    </strong>
                    <div className="muted-tiny">
                      {row.quartets.length > 0
                        ? `${row.quartets.map((q) => `${q.emoji}${q.value}`).join(' + ')} = ${
                            row.baseSum
                          } × ${row.multiplier}`
                        : 'No completed quartets'}
                    </div>
                  </div>
                  <strong className="kh-score-total">{row.total} pts</strong>
                </div>
              ))}
            </div>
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
      </PokerTableStage>

      {/* YOUR SECRET MONEY HAND (Tactile Vintage Banknotes) */}
      {game.phase !== 'finished' && (
        <div className="kh-money-tray">
          <div className="secret-word-top">
            <span className="trail-heading">
              Your Secret Cash ({myMoney.length} bill{myMoney.length === 1 ? '' : 's'} · Total:{' '}
              <strong>{myTotalCash}</strong>)
              {canSelectBills ? ' — Tap bills to select' : ' — Hidden from opponents'}
            </span>
            {canSelectBills && selectedBillIndices.length > 0 && (
              <span className="pill pill-warm">
                Selected: {selectedBillsSum} ({selectedBillIndices.length})
              </span>
            )}
          </div>
          <div className="kh-bills-row">
            {myMoney.length === 0 ? (
              <span className="muted-tiny">No banknotes left — wait for a Donkey payday or trade!</span>
            ) : (
              myMoney.map((val, idx) => (
                <MoneyBillCard
                  key={`${val}-${idx}`}
                  value={val}
                  selected={selectedBillIndices.includes(idx)}
                  disabled={!canSelectBills}
                  onClick={canSelectBills ? () => toggleBillIndex(idx) : null}
                />
              ))
            )}
          </div>
        </div>
      )}

      {/* MARKET LEDGER / TABLE LOG */}
      {log.length > 0 && (
        <div className="trail-box">
          <div className="trail-heading">Market Ledger</div>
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
