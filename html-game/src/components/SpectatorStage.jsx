import React, { useEffect, useRef, useState } from 'react';
import { GAMES_CATALOG } from '../data/englishPacks';
import { BLUFF_CARDS, GUESS_WHO_BOARDS } from '../data/morePacks';
import { BluffCardArt, ExplodingCatCardArt, LiarsCardArt, MysteryCupArt } from './TabletopArt';
import { PlayerAvatar } from './PlayerAvatar';
import { PokerTableStage } from './PokerTableStage';
import { EC_CARD_META } from '../data/explodingCatsMeta';
import {
  ANIMAL_BY_ID,
  KUHHANDEL_ANIMALS,
  computeKuhhandelScore,
  sortMoney,
  sumMoney,
} from '../data/kuhhandelMeta';
import { KuhhandelAnimalCard, MoneyBillCard } from '../games/KuhhandelGame';
import { DominoSnakeBoard, DominoTile } from '../games/DominoesGame';
import { DOMINO_TARGET_SCORE, getChainEnds, handPipTotal } from '../data/dominoesMeta';
import { getEscapeMap } from '../data/escapeMaps';
import { playBomb, playCardFlip, playDefuse, playNope, playVictory } from '../lib/soundFx';

function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((v) => v !== undefined && v !== null);
  return Object.values(val);
}

const CARD_SYMBOLS = {
  KING: { label: 'King', plural: 'Kings', symbol: '♔', badge: 'K' },
  QUEEN: { label: 'Queen', plural: 'Queens', symbol: '♕', badge: 'Q' },
  ACE: { label: 'Ace', plural: 'Aces', symbol: '⚜', badge: 'A' },
  JOKER: { label: 'Wild Joker', plural: 'Jokers', symbol: '★', badge: 'WILD' },
};

function bluffInfo(value) {
  return BLUFF_CARDS.find((c) => c.value === value) || { name: `Card ${value}`, value };
}

function SpectatorItemDisplay({ item }) {
  if (!item) return null;
  const song = item.kind === 'song' ? item.songMeta : null;
  return (
    <div className="media-item-box">
      {item.pair && (
        <div className="muted-tiny">
          1 · <strong>{item.pair.left?.word}</strong> ↔ 50 ·{' '}
          <strong>{item.pair.right?.word}</strong>
        </div>
      )}
      {item.title && <div className="media-item-title">{item.title}</div>}
      {item.note && <p className="media-item-note">{item.note}</p>}
      {item.kind === 'photo' && item.imageData && (
        <div className="media-photo-wrap">
          <img src={item.imageData} alt={item.title || 'Shared photo'} className="media-photo" />
        </div>
      )}
      {item.kind === 'song' && song && (
        <div className="media-song-wrap">
          {song.embedUrl ? (
            <iframe
              src={song.embedUrl}
              title={item.title || song.label}
              className={`song-embed ${song.provider === 'spotify' ? 'is-spotify' : 'is-youtube'}`}
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
            />
          ) : song.linkUrl ? (
            <a
              href={song.linkUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary btn-sm"
            >
              Open Song Link ↗
            </a>
          ) : (
            <div className="song-text-pill">♪ {song.label}</div>
          )}
        </div>
      )}
    </div>
  );
}

function SpectatorScaleBar({ secretRating, finalGuess, personalRating, leftWord, rightWord, ownerName, guesserName }) {
  const toPct = (n) => ((Math.max(1, Math.min(50, n)) - 1) / 49) * 100;
  return (
    <div className="compare-bar-wrap">
      <div className="compare-bar-labels muted-tiny">
        <span>1 · {leftWord}</span>
        <span>50 · {rightWord}</span>
      </div>
      <div className="compare-lanes">
        {typeof secretRating === 'number' && (
          <div className="compare-lane">
            <span className="lane-tag">{ownerName}</span>
            <div className="lane-rail">
              <span className="lane-dot dot-secret" style={{ left: `${toPct(secretRating)}%` }}>
                {secretRating}
              </span>
            </div>
          </div>
        )}
        {typeof finalGuess === 'number' && (
          <div className="compare-lane">
            <span className="lane-tag">Guess</span>
            <div className="lane-rail">
              <span className="lane-dot dot-guess" style={{ left: `${toPct(finalGuess)}%` }}>
                {finalGuess}
              </span>
            </div>
          </div>
        )}
        {typeof personalRating === 'number' && (
          <div className="compare-lane">
            <span className="lane-tag">{guesserName}</span>
            <div className="lane-rail">
              <span className="lane-dot dot-personal" style={{ left: `${toPct(personalRating)}%` }}>
                {personalRating}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const NOPE_WINDOW_MS = 5500;

export function ExplodingCatsSpectator({
  room,
  game,
  playerOrder,
  players,
  nameOf,
  currentUid = '',
  disableSounds = false,
  eliminatedView = false,
}) {
  const [peekHands, setPeekHands] = useState(false);
  const [nopeMsLeft, setNopeMsLeft] = useState(NOPE_WINDOW_MS);

  const deck = normalizeList(game.deck);
  const discardPile = normalizeList(game.discardPile);
  const elimList = normalizeList(game.eliminated);
  const log = normalizeList(game.log);
  const aliveCount = playerOrder.filter((pid) => !elimList.includes(pid)).length;
  const bombs = deck.filter((c) => c === 'BOMB').length;
  const lastPlacedBombNotice = game.lastPlacedBombNotice || null;
  const pa = game.phase === 'nope_window' ? game.pendingAction : null;
  const isCancelled = Boolean(pa && (pa.nopeCount || 0) % 2 === 1);
  const recentDiscards = discardPile.slice(-5).reverse();
  const top3Deck = deck.slice(0, 3);
  const dirLabel = (game.direction || 1) >= 0 ? '↻ Clockwise' : '↺ Counter-Clockwise';

  // Live ticking countdown for the Nope! reaction window
  useEffect(() => {
    if (game.phase !== 'nope_window' || !pa?.expiresAt) {
      setNopeMsLeft(NOPE_WINDOW_MS);
      return undefined;
    }
    const tick = () => setNopeMsLeft(Math.max(0, pa.expiresAt - Date.now()));
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [game.phase, pa?.id, pa?.nopeCount, pa?.expiresAt]);

  // Live sound cues for spectators so the match feels alive!
  const prevDiscardLenRef = useRef(discardPile.length);
  const prevElimLenRef = useRef(elimList.length);
  const prevPhaseRef = useRef(game.phase);
  const prevNopeRef = useRef(pa?.nopeCount || 0);

  useEffect(() => {
    if (discardPile.length > prevDiscardLenRef.current) {
      playCardFlip();
    }
    prevDiscardLenRef.current = discardPile.length;
  }, [discardPile.length]);

  useEffect(() => {
    if (!disableSounds && elimList.length > prevElimLenRef.current) playBomb();
    prevElimLenRef.current = elimList.length;
  }, [elimList.length, disableSounds]);

  useEffect(() => {
    if (!disableSounds) {
      if (game.phase === 'defuse' && prevPhaseRef.current !== 'defuse') playDefuse();
      else if (game.phase === 'finished' && prevPhaseRef.current !== 'finished') playVictory();
    }
    prevPhaseRef.current = game.phase;
  }, [game.phase, disableSounds]);

  useEffect(() => {
    const curNope = pa?.nopeCount || 0;
    if (!disableSounds && curNope > prevNopeRef.current) playNope();
    prevNopeRef.current = curNope;
  }, [pa?.nopeCount, disableSounds]);

  const nopePct = Math.max(0, Math.min(100, Math.round((nopeMsLeft / NOPE_WINDOW_MS) * 100)));
  const activeActorUid =
    game.phase === 'nope_window'
      ? pa?.by
      : game.phase === 'defuse'
      ? game.pendingDefuse?.uid
      : game.phase === 'favor'
      ? game.pendingFavor?.targetUid
      : game.turnUid;

  const sortHand = (cards) =>
    [...cards].sort(
      (a, b) => (EC_CARD_META[a]?.sortRank ?? 99) - (EC_CARD_META[b]?.sortRank ?? 99)
    );

  if (game.phase === 'setup') {
    return (
      <div className="waiting-box">
        <span className="pill pill-warm">💣 Exploding Cats Setup</span>
        <p className="muted-text">
          Players are choosing table rules…{' '}
          <strong>
            Open Bomb Placement: {game.publicBombPlacement ? 'ON 👁' : 'OFF (Classic)'}
          </strong>
        </p>
      </div>
    );
  }

  return (
    <div className="stack-md ec-spec-wrap">
      {/* Broadcast Control Strip (or Eliminated-Player Seated Spectator Banner) */}
      {eliminatedView ? (
        <div className="ec-dead-spec-banner">
          <div className="ec-dead-spec-copy">
            <div className="ec-dead-spec-top">
              <span className="pill pill-danger">💥 You Exploded!</span>
              <strong>Spectating Live · Still Seated</strong>
            </div>
            <span className="muted-tiny">
              Watching the remaining {aliveCount} survivor{aliveCount === 1 ? '' : 's'} — you stay
              at the table for the next match.
            </span>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${peekHands ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setPeekHands((v) => !v)}
            title="Toggle broadcaster view to inspect remaining players' hands & top 3 deck cards"
          >
            {peekHands ? '🔒 Hide Hands' : '👁 Peek Hands'}
          </button>
        </div>
      ) : (
        <div className="ec-spec-toolbar">
          <div className="ec-spec-pills">
            <span className="pill pill-soft">{dirLabel}</span>
            <span className="pill pill-soft">
              {aliveCount} / {playerOrder.length} Alive
            </span>
            <span className="pill pill-warm">
              💣 {bombs} Bomb{bombs === 1 ? '' : 's'} left
            </span>
            {game.publicBombPlacement && (
              <span className="pill pill-accent">👁 Open Bombs</span>
            )}
          </div>
          <button
            type="button"
            className={`btn btn-sm ${peekHands ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setPeekHands((v) => !v)}
            title="Toggle broadcaster view to inspect every player's hand & top 3 deck cards"
          >
            {peekHands ? '🔒 Hide Hands' : '👁 Peek Hands'}
          </button>
        </div>
      )}

      {/* LIVE ACTION SPOTLIGHT — What Players Are Doing Right Now */}
      {game.phase === 'nope_window' && pa && (
        <div className={`ec-spec-spotlight is-nope ${isCancelled ? 'is-cancelled' : ''}`}>
          <div className="ec-spec-spot-card">
            <ExplodingCatCardArt type={pa.cardType} />
            {pa.isPair && <span className="ec-spec-pair-badge">2× PAIR</span>}
          </div>
          <div className="ec-spec-spot-body">
            <div className="ec-spec-spot-badges">
              <span className={`pill ${isCancelled ? 'pill-danger' : 'pill-warm'}`}>
                {pa.nopeCount === 0
                  ? '⏳ NOPE! WINDOW OPEN'
                  : isCancelled
                  ? `🚫 NOPED ×${pa.nopeCount}!`
                  : `✅ YUP! (Noped ×${pa.nopeCount})`}
              </span>
              <span className="muted-tiny">{(nopeMsLeft / 1000).toFixed(1)}s</span>
            </div>
            <div className="display-title ec-spec-spot-title">
              {nameOf(pa.by)} played {pa.isPair ? '2× ' : ''}
              {EC_CARD_META[pa.cardType]?.name || pa.cardType}
              {pa.targetUid ? ` → ${nameOf(pa.targetUid)}` : ''}
            </div>
            <p className="muted-tiny">
              {pa.lastNoperUid
                ? `${nameOf(pa.lastNoperUid)} slammed a Nope! ${
                    isCancelled ? 'Action will be cancelled unless someone Yups!' : 'Action is back ON!'
                  }`
                : 'Other players have seconds left to slam a Nope! card…'}
            </p>
            <div className="ec-nope-timer-track">
              <div className="ec-nope-timer-fill" style={{ width: `${nopePct}%` }} />
            </div>
          </div>
        </div>
      )}

      {game.phase === 'defuse' && game.pendingDefuse && (
        <div className="ec-spec-spotlight is-defuse">
          <div className="ec-spec-dual-cards">
            <div className="ec-spec-spot-card">
              <ExplodingCatCardArt type="BOMB" />
            </div>
            <div className="ec-spec-spot-card">
              <ExplodingCatCardArt type="DEFUSE" />
            </div>
          </div>
          <div className="ec-spec-spot-body">
            <span className="pill pill-success">🧶 EXPLODING CAT DEFUSED!</span>
            <div className="display-title ec-spec-spot-title">
              {nameOf(game.pendingDefuse.uid)} survived a Bomb!
            </div>
            <p className="muted-tiny">
              Secretly choosing where to slip the Exploding Cat back inside the draw deck…
            </p>
          </div>
        </div>
      )}

      {game.phase === 'favor' && game.pendingFavor && (
        <div className="ec-spec-spotlight is-favor">
          <div className="ec-spec-spot-card">
            <ExplodingCatCardArt type="FAVOR" />
          </div>
          <div className="ec-spec-spot-body">
            <span className="pill pill-warm">🎁 FAVOR IN PROGRESS</span>
            <div className="display-title ec-spec-spot-title">
              {nameOf(game.pendingFavor.requesterUid)} demanded a card from{' '}
              {nameOf(game.pendingFavor.targetUid)}
            </div>
            <p className="muted-tiny">
              Waiting for <strong>{nameOf(game.pendingFavor.targetUid)}</strong> to hand over 1
              card…
            </p>
          </div>
        </div>
      )}

      {game.phase === 'playing' && game.turnUid && (
        <div className="ec-spec-live-turn">
          <div className="ec-spec-turn-left">
            <PlayerAvatar
              name={nameOf(game.turnUid)}
              avatar={players[game.turnUid]?.avatar || ''}
              className={`seat-tone-${Math.max(0, playerOrder.indexOf(game.turnUid)) % 8}`}
              iconSize={19}
            />
            <div>
              <div className="ec-spec-turn-title">
                <strong>{nameOf(game.turnUid)}’s Turn</strong>
                {(game.turnsRemaining || 1) > 1 && (
                  <span className="pill pill-danger">⚡ {game.turnsRemaining}× Attack Turns</span>
                )}
              </div>
              <div className="muted-tiny">
                {room.activity?.[game.turnUid]?.text || 'Deciding whether to play a card or draw…'}
              </div>
            </div>
          </div>
          {game.peekInfo?.viewerUid && (
            <span className="pill pill-warm">
              🔮 {nameOf(game.peekInfo.viewerUid)} peeked at top 3!
            </span>
          )}
        </div>
      )}

      {game.phase === 'finished' && (
        <div className="summary-box">
          <span className="pill pill-warm">👑 Last Cat Standing!</span>
          <h3 className="display-title summary-score">{nameOf(game.winnerId)} Wins!</h3>
        </div>
      )}

      {/* HOLD'EM GREEN ROUND POKER TABLE: SEATS + DRAW DECK + RECENT PLAYS */}
      <PokerTableStage
        playerOrder={playerOrder}
        anchorUid={currentUid}
        railLabel={(game.direction || 1) >= 0 ? '↻ CLOCKWISE' : '↺ REVERSED'}
        className="is-ec-table is-spec-table"
        renderSeat={(pid, { origIdx, isAnchor }) => {
          const isOut = elimList.includes(pid);
          const isTurn = game.phase !== 'finished' && activeActorUid === pid && !isOut;
          const hand = normalizeList(game.hands?.[pid]);
          const fanCount = Math.min(hand.length, 5);
          return (
            <div
              className={`poker-seat-pod ${isOut ? 'is-eliminated' : ''} ${
                isTurn ? 'is-active-turn' : ''
              } ${isAnchor ? 'is-me' : ''}`}
            >
              <div className="poker-seat-top">
                <PlayerAvatar
                  name={nameOf(pid)}
                  avatar={players[pid]?.avatar || ''}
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
                    ) : isTurn ? (
                      <span className="poker-badge is-turn">
                        {game.phase === 'defuse'
                          ? '🧶 Defusing'
                          : game.phase === 'favor'
                          ? '🎁 Favor'
                          : (game.turnsRemaining || 1) > 1
                          ? `⚡ ${game.turnsRemaining}×`
                          : 'Active'}
                      </span>
                    ) : (
                      <span>
                        {hand.length} card{hand.length === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {!isOut && hand.length > 0 && (
                <div className="poker-mini-fan" aria-hidden="true">
                  {Array.from({ length: fanCount }).map((_, cIdx) => (
                    <img
                      key={cIdx}
                      src="/cards/ec/back.jpg"
                      alt=""
                      className="poker-mini-card"
                      draggable={false}
                    />
                  ))}
                  <span className="poker-mini-count">{hand.length}</span>
                </div>
              )}
            </div>
          );
        }}
      >
        <div className="ec-table-center ec-spec-felt is-on-felt">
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
                {bombs} Exploding Cat{bombs === 1 ? '' : 's'} left in deck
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
            </div>
          </div>

          <div className="ec-discard-box ec-spec-recent-box">
            <span className="muted-tiny">Recent Cards Played</span>
            {recentDiscards.length > 0 ? (
              <div className="ec-spec-discard-trail">
                {recentDiscards.slice(0, 3).map((cardType, idx) => {
                  const meta = EC_CARD_META[cardType] || {
                    name: cardType,
                    tag: 'CARD',
                    mini: '',
                    tone: 'action',
                    kind: 'action',
                  };
                  return (
                    <div
                      key={`${cardType}-${idx}`}
                      className={`ec-card is-table-card is-table-mini is-tone-${meta.tone} is-kind-${meta.kind} ${
                        idx === 0 ? 'is-latest' : ''
                      }`}
                      title={meta.name}
                    >
                      <div className="ec-card-inner-frame">
                        <div className="ec-card-top-bar">
                          <span className="ec-card-crest" />
                          <span className="ec-card-ribbon">{meta.tag}</span>
                          <span className="ec-card-crest" />
                        </div>
                        <div className="ec-card-art-window">
                          <ExplodingCatCardArt type={cardType} />
                        </div>
                        <div className="ec-card-nameplate">
                          <span className="ec-card-name">{meta.name}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <span className="muted-tiny">No cards played yet</span>
            )}
          </div>
        </div>
      </PokerTableStage>

      {/* BROADCASTER TOP-3 DECK PREVIEW (only when Peek Hands is toggled ON) */}
      {peekHands && top3Deck.length > 0 && (
        <div className="ec-spec-peek-deck">
          <div className="ec-spec-peek-head">
            <span>🔮 Broadcaster Deck Vision — Next {top3Deck.length} Cards on Top</span>
            <span className="muted-tiny">Top → Down</span>
          </div>
          <div className="ec-spec-peek-row">
            {top3Deck.map((cardType, i) => {
              const meta = EC_CARD_META[cardType];
              return (
                <div
                  key={`${cardType}-${i}`}
                  className={`ec-spec-mini-card is-kind-${meta?.kind || 'action'} ${
                    cardType === 'BOMB' ? 'is-bomb-alert' : ''
                  }`}
                >
                  <div className="ec-spec-mini-bar">#{i + 1} · {meta?.tag || ''}</div>
                  <ExplodingCatCardArt type={cardType} />
                  <span className="ec-spec-mini-name">{meta?.name || cardType}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* BROADCASTER OPEN HANDS PANEL (shown when Peek Hands is ON) */}
      {peekHands && (
        <div className="ec-spec-seats is-open-hands">
          {playerOrder.map((pid, idx) => {
            const isOut = elimList.includes(pid);
            const isTurn = game.phase !== 'finished' && activeActorUid === pid && !isOut;
            const hand = normalizeList(game.hands?.[pid]);
            const sortedHand = sortHand(hand);
            if (isOut) return null;

            return (
              <div
                key={pid}
                className={`ec-seat-card ec-spec-seat ${isTurn ? 'is-active-turn' : ''}`}
              >
                <div className="ec-spec-seat-head">
                  <div className="ec-spec-seat-who">
                    <PlayerAvatar
                      name={nameOf(pid)}
                      avatar={players[pid]?.avatar || ''}
                      className={`seat-tone-${idx % 8}`}
                      iconSize={17}
                    />
                    <div className="ec-spec-seat-meta">
                      <strong>
                        {nameOf(pid)}
                        {currentUid && pid === currentUid ? ' (You)' : ''}
                      </strong>
                      <span className="muted-tiny">
                        {hand.length} card{hand.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                  {isTurn && <span className="pill pill-warm">Active</span>}
                </div>

                <div className="ec-spec-open-hand">
                  {sortedHand.length === 0 ? (
                    <span className="muted-tiny">No cards in hand</span>
                  ) : (
                    sortedHand.map((cardType, cIdx) => {
                      const meta = EC_CARD_META[cardType];
                      return (
                        <div
                          key={`${cardType}-${cIdx}`}
                          className={`ec-spec-mini-card is-compact is-kind-${meta?.kind || 'action'}`}
                          title={`${meta?.name}: ${meta?.short || ''}`}
                        >
                          <div className="ec-spec-mini-bar">{meta?.tag || ''}</div>
                          <ExplodingCatCardArt type={cardType} />
                          <span className="ec-spec-mini-name">{meta?.name || cardType}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Compact Recent Activity Recap */}
      {log.length > 0 && (
        <div className="trail-box">
          <div className="trail-heading">Recent Table Feed</div>
          <div className="compact-log">
            {log.slice(-6).map((line, i) => (
              <div key={i} className="muted-tiny">
                • {line}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function LiarsCafeSpectator({
  room,
  game,
  playerOrder,
  players,
  nameOf,
  currentUid = '',
  disableSounds = false,
  eliminatedView = false,
}) {
  const [peekHands, setPeekHands] = useState(false);

  const elimList = normalizeList(game.eliminated);
  const log = normalizeList(game.log);
  const aliveCount = playerOrder.filter((pid) => !elimList.includes(pid)).length;
  const tableMeta = CARD_SYMBOLS[game.tableCard] || CARD_SYMBOLS.KING;
  const lastPlay = game.lastPlay || null;
  const lastPlayedCards = normalizeList(lastPlay?.cards);
  const lastPlayWasLie =
    lastPlayedCards.length > 0 &&
    !lastPlayedCards.every((c) => c === game.tableCard || c === 'JOKER');

  // Live sound cues for spectators
  const prevPileRef = useRef(game.pileCount || 0);
  const prevPhaseRef = useRef(game.phase);

  useEffect(() => {
    if ((game.pileCount || 0) > prevPileRef.current) {
      playCardFlip();
    }
    prevPileRef.current = game.pileCount || 0;
  }, [game.pileCount]);

  useEffect(() => {
    if (game.phase !== prevPhaseRef.current) {
      if (!disableSounds) {
        if (game.phase === 'drink') playNope();
        else if (game.phase === 'survived') playDefuse();
        else if (game.phase === 'eliminated_continue') playBomb();
        else if (game.phase === 'finished') {
          playBomb();
          setTimeout(() => playVictory(), 320);
        }
      }
      prevPhaseRef.current = game.phase;
    }
  }, [game.phase, disableSounds]);

  const activeActorUid =
    game.phase === 'drink'
      ? game.callOutcome?.penalizedUid
      : game.phase === 'playing'
      ? game.turnUid
      : null;

  return (
    <div className="stack-md lc-spec-wrap">
      {/* Broadcast Control Strip (or Eliminated-Player Seated Spectator Banner) */}
      {eliminatedView ? (
        <div className="ec-dead-spec-banner">
          <div className="ec-dead-spec-copy">
            <div className="ec-dead-spec-top">
              <span className="pill pill-danger">☠ Cursed Espresso!</span>
              <strong>Spectating Live · Still Seated</strong>
            </div>
            <span className="muted-tiny">
              Watching the remaining {aliveCount} survivor{aliveCount === 1 ? '' : 's'} — you stay
              at the table for the next match.
            </span>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${peekHands ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setPeekHands((v) => !v)}
            title="Toggle broadcaster view to see every player's hand & whether the last play is a bluff"
          >
            {peekHands ? '🔒 Hide Hands' : '👁 Peek Hands & Bluffs'}
          </button>
        </div>
      ) : (
        <div className="ec-spec-toolbar">
          <div className="ec-spec-pills">
            <span className="pill pill-warm">
              {tableMeta.symbol} {tableMeta.label}’s Table
            </span>
            <span className="pill pill-soft">
              Round {game.round} · {aliveCount} / {playerOrder.length} Alive
            </span>
            <span className="pill pill-soft">{game.pileCount || 0} in pile</span>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${peekHands ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setPeekHands((v) => !v)}
            title="Toggle broadcaster view to see every player's hand & whether the last play is a bluff"
          >
            {peekHands ? '🔒 Hide Hands' : '👁 Peek Hands & Bluffs'}
          </button>
        </div>
      )}

      {/* LIVE TURN / DRINK SPOTLIGHT */}
      {game.phase === 'playing' && game.turnUid && (
        <div className="ec-spec-live-turn">
          <div className="ec-spec-turn-left">
            <PlayerAvatar
              name={nameOf(game.turnUid)}
              avatar={players[game.turnUid]?.avatar || ''}
              className={`seat-tone-${Math.max(0, playerOrder.indexOf(game.turnUid)) % 8}`}
              iconSize={19}
            />
            <div>
              <div className="ec-spec-turn-title">
                <strong>{nameOf(game.turnUid)}’s Turn</strong>
                {lastPlay && lastPlay.by !== game.turnUid && (
                  <span className="pill pill-soft">Can play or call LIAR!</span>
                )}
              </div>
              <div className="muted-tiny">
                {room.activity?.[game.turnUid]?.text || 'Eyeing the table…'}
              </div>
            </div>
          </div>
          {peekHands && lastPlay && (
            <span className={`pill ${lastPlayWasLie ? 'pill-danger' : 'pill-success'}`}>
              {lastPlayWasLie ? '🎭 Last Play: BLUFFING!' : '✓ Last Play: Honest'}
            </span>
          )}
        </div>
      )}

      {/* HOLD'EM GREEN ROUND POKER TABLE: SEATS + 6-CUP RACKS + CENTER PILE / REVEAL */}
      <PokerTableStage
        playerOrder={playerOrder}
        anchorUid={currentUid}
        railLabel={`${tableMeta.symbol} ${tableMeta.label.toUpperCase()}’S TABLE`}
        className="is-liars-table is-spec-table"
        renderSeat={(pid, { origIdx, isAnchor }) => {
          const isOut = elimList.includes(pid);
          const gob = game.goblets?.[pid] || { taken: 0 };
          const remaining = Math.max(1, 6 - gob.taken);
          const hand = normalizeList(game.hands?.[pid]);
          const isActive = activeActorUid === pid && !isOut;

          return (
            <div
              className={`poker-seat-pod is-cups-pod ${isOut ? 'is-eliminated' : ''} ${
                isActive ? 'is-active-turn' : ''
              } ${isAnchor ? 'is-me' : ''}`}
            >
              <div className="poker-seat-top">
                <PlayerAvatar
                  name={nameOf(pid)}
                  avatar={players[pid]?.avatar || ''}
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
                      <span className="poker-badge is-danger">☠ Out</span>
                    ) : game.phase === 'drink' && game.callOutcome?.penalizedUid === pid ? (
                      <span className="poker-badge is-attack">☕ Sipping!</span>
                    ) : isActive ? (
                      <span className="poker-badge is-turn">Active · {hand.length}c</span>
                    ) : (
                      <span>
                        {hand.length}c · 1/{remaining}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="poker-cup-rack" aria-label={`${nameOf(pid)} mystery cups`}>
                {[0, 1, 2, 3, 4, 5].map((i) => {
                  const isSipped = i < gob.taken;
                  const isCursed = isOut && i === gob.taken - 1;
                  const cupState = isCursed ? 'cursed' : isSipped ? 'safe' : 'full';
                  return (
                    <span
                      key={i}
                      className={`poker-cup-dot ${
                        isCursed ? 'is-poison' : isSipped ? 'is-safe' : 'is-full'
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
          <div className="tavern-pile-card lc-spec-felt is-on-felt">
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
                {lastPlay ? (
                  <>
                    <strong>{nameOf(lastPlay.by)}</strong> claimed{' '}
                    <strong>
                      “{lastPlay.count}{' '}
                      {lastPlay.count === 1 ? tableMeta.label : tableMeta.plural}!”
                    </strong>{' '}
                    ({game.pileCount} total)
                  </>
                ) : (
                  <>
                    No cards yet — <strong>{nameOf(game.turnUid)}</strong> opens!
                  </>
                )}
              </p>

              {lastPlay && (
                <div className="lc-spec-lastplay-strip">
                  {peekHands
                    ? lastPlayedCards.map((c, i) => {
                        const meta = CARD_SYMBOLS[c] || CARD_SYMBOLS.KING;
                        const isValid = c === game.tableCard || c === 'JOKER';
                        return (
                          <div
                            key={`${c}-${i}`}
                            className={`lc-spec-mini-card ${
                              c === 'JOKER'
                                ? 'is-joker'
                                : isValid
                                ? 'is-truth'
                                : 'is-bluff'
                            }`}
                          >
                            <div className="lc-spec-mini-top">
                              <span>{meta.badge}</span>
                              <span>{c === 'JOKER' ? 'WILD' : isValid ? '✓' : 'LIE'}</span>
                            </div>
                            <LiarsCardArt cardKey={c} />
                            <span className="lc-spec-mini-label">{meta.label}</span>
                          </div>
                        );
                      })
                    : Array.from({ length: lastPlay.count || 1 }).map((_, i) => (
                        <div key={i} className="lc-spec-back-card" aria-hidden="true">
                          <LiarsCardArt cardKey="BACK" />
                        </div>
                      ))}
                </div>
              )}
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
                <strong>{nameOf(game.callOutcome.callerUid)}</strong> called LIAR on{' '}
                <strong>{nameOf(game.callOutcome.accusedUid)}</strong>!
              </div>
              <div className="flipped-cards-row is-compact-felt">
                {normalizeList(game.callOutcome.cards).map((c, idx) => {
                  const meta = CARD_SYMBOLS[c] || CARD_SYMBOLS.KING;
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
                <span className="pill pill-danger">
                  ☕ {nameOf(game.callOutcome.penalizedUid)} sipping Cup #
                  {(game.goblets?.[game.callOutcome.penalizedUid]?.taken || 0) + 1} (1 in{' '}
                  {Math.max(1, 6 - (game.goblets?.[game.callOutcome.penalizedUid]?.taken || 0))})…
                </span>
              )}

              {game.phase === 'survived' && game.drinkOutcome && (
                <span className="pill pill-success">
                  🍯 {nameOf(game.drinkOutcome.drinkerUid)} survived Cup #
                  {game.drinkOutcome.drinksTaken}!
                </span>
              )}

              {game.phase === 'eliminated_continue' && game.drinkOutcome && (
                <span className="pill pill-danger">
                  ☠️ {nameOf(game.drinkOutcome.drinkerUid)} hit the Cursed Espresso!
                </span>
              )}

              {game.phase === 'finished' && (
                <span className="pill pill-warm">
                  👑 {nameOf(game.winnerId)} Wins the Café!
                </span>
              )}
            </div>
          )
        )}
      </PokerTableStage>

      {/* BROADCASTER OPEN HANDS (when Peek Hands & Bluffs is toggled ON) */}
      {peekHands && (
        <div className="ec-spec-seats is-open-hands">
          {playerOrder.map((pid, idx) => {
            const isOut = elimList.includes(pid);
            const hand = normalizeList(game.hands?.[pid]);
            const isActive = activeActorUid === pid && !isOut;
            if (isOut) return null;

            return (
              <div
                key={pid}
                className={`goblet-seat ec-spec-seat ${isActive ? 'is-active-turn' : ''}`}
              >
                <div className="ec-spec-seat-head">
                  <div className="ec-spec-seat-who">
                    <PlayerAvatar
                      name={nameOf(pid)}
                      avatar={players[pid]?.avatar || ''}
                      className={`seat-tone-${idx % 8}`}
                      iconSize={17}
                    />
                    <div className="ec-spec-seat-meta">
                      <strong>
                        {nameOf(pid)}
                        {currentUid && pid === currentUid ? ' (You)' : ''}
                      </strong>
                      <span className="muted-tiny">{hand.length} cards</span>
                    </div>
                  </div>
                  {isActive && <span className="pill pill-warm">Active</span>}
                </div>

                {hand.length === 0 ? (
                  <span className="muted-tiny">Hand empty (all cards played)</span>
                ) : (
                  <div className="ec-spec-open-hand">
                    {hand.map((c, cIdx) => {
                      const meta = CARD_SYMBOLS[c] || CARD_SYMBOLS.KING;
                      const isTruth = c === game.tableCard || c === 'JOKER';
                      return (
                        <div
                          key={`${c}-${cIdx}`}
                          className={`lc-spec-mini-card ${
                            c === 'JOKER' ? 'is-joker' : isTruth ? 'is-truth' : 'is-bluff'
                          }`}
                        >
                          <div className="lc-spec-mini-top">
                            <span>{meta.badge}</span>
                            <span>{c === 'JOKER' ? 'WILD' : isTruth ? '✓' : 'BLUFF'}</span>
                          </div>
                          <LiarsCardArt cardKey={c} />
                          <span className="lc-spec-mini-label">{meta.label}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Compact Recent Activity Recap */}
      {log.length > 0 && (
        <div className="trail-box">
          <div className="trail-heading">Recent Table Feed</div>
          <div className="compact-log">
            {log.slice(-6).map((line, i) => (
              <div key={i} className="muted-tiny">
                • {line}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function BluffCardsSpectator({
  room,
  game,
  playerOrder,
  players,
  nameOf,
  currentUid = '',
  disableSounds = false,
  eliminatedView = false,
}) {
  const [peekHands, setPeekHands] = useState(false);

  const deck = normalizeList(game.deck);
  const faceUpRemoved = normalizeList(game.faceUpRemoved);
  const elimList = normalizeList(game.eliminatedInRound);
  const elimSet = new Set(elimList);
  const protSet = new Set(normalizeList(game.protectedUids));
  const log = normalizeList(game.log);
  const aliveCount = playerOrder.filter((pid) => !elimSet.has(pid)).length;
  const totalDiscards = playerOrder.reduce(
    (sum, pid) => sum + normalizeList(game.discards?.[pid]).length,
    0
  );
  const showOpenHands = peekHands || game.phase === 'round_end' || game.phase === 'finished';

  // Live sound cues for spectators
  const prevDiscardsRef = useRef(totalDiscards);
  const prevElimRef = useRef(elimList.length);
  const prevPhaseRef = useRef(game.phase);

  useEffect(() => {
    if (totalDiscards > prevDiscardsRef.current) playCardFlip();
    prevDiscardsRef.current = totalDiscards;
  }, [totalDiscards]);

  useEffect(() => {
    if (elimList.length > prevElimRef.current) playBomb();
    prevElimRef.current = elimList.length;
  }, [elimList.length]);

  useEffect(() => {
    if (
      !disableSounds &&
      (game.phase === 'round_end' || game.phase === 'finished') &&
      prevPhaseRef.current !== game.phase
    ) {
      playVictory();
    }
    prevPhaseRef.current = game.phase;
  }, [game.phase, disableSounds]);

  const latestEvent = log[log.length - 1] || '';

  return (
    <div className="stack-md bc-spec-wrap">
      {/* Broadcast Control Strip (or Eliminated-Player Seated Spectator Banner) */}
      {eliminatedView ? (
        <div className="ec-dead-spec-banner">
          <div className="ec-dead-spec-copy">
            <div className="ec-dead-spec-top">
              <span className="pill pill-danger">⚔ Out This Round</span>
              <strong>Spectating Live · Still Seated</strong>
            </div>
            <span className="muted-tiny">
              Watching the remaining {aliveCount} player{aliveCount === 1 ? '' : 's'} finish Round{' '}
              {game.round} — you’ll be dealt back in next round.
            </span>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${peekHands ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setPeekHands((v) => !v)}
            title="Toggle broadcaster view to reveal every player's secret Royal Court card & the burned card"
          >
            {peekHands ? '🔒 Hide Hands' : '👁 Peek Hands'}
          </button>
        </div>
      ) : (
        <div className="ec-spec-toolbar">
          <div className="ec-spec-pills">
            <span className="pill pill-warm">Round {game.round} · First to 3 ★</span>
            <span className="pill pill-soft">
              {aliveCount} / {playerOrder.length} Alive
            </span>
            <span className="pill pill-soft">
              {deck.length} left in deck
            </span>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${peekHands ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setPeekHands((v) => !v)}
            title="Toggle broadcaster view to reveal every player's secret Royal Court card & the burned card"
          >
            {peekHands ? '🔒 Hide Hands' : '👁 Peek Hands'}
          </button>
        </div>
      )}

      {/* LIVE TURN / ROUND RESULT SPOTLIGHT */}
      {game.phase === 'playing' && game.turnUid && (
        <div className="ec-spec-live-turn">
          <div className="ec-spec-turn-left">
            <PlayerAvatar
              name={nameOf(game.turnUid)}
              avatar={players[game.turnUid]?.avatar || ''}
              className={`seat-tone-${Math.max(0, playerOrder.indexOf(game.turnUid)) % 8}`}
              iconSize={19}
            />
            <div>
              <div className="ec-spec-turn-title">
                <strong>{nameOf(game.turnUid)}’s Turn</strong>
                <span className="pill pill-soft">Holding 2 cards — playing 1</span>
              </div>
              <div className="muted-tiny">
                {room.activity?.[game.turnUid]?.text || 'Choosing a Royal Court card to play…'}
              </div>
            </div>
          </div>
          {game.peekInfo?.viewerUid && (
            <span className="pill pill-warm">
              🔎 {nameOf(game.peekInfo.viewerUid)} spied on {game.peekInfo.targetName}!
            </span>
          )}
        </div>
      )}

      {(game.phase === 'round_end' || game.phase === 'finished') && (
        <div className="summary-box">
          <span className="pill pill-warm">
            {game.phase === 'finished'
              ? `👑 ${nameOf(game.matchWinnerId)} Wins the Royal Court!`
              : game.roundWinnerId === 'tie'
              ? '🤝 Round Tied!'
              : `★ ${nameOf(game.roundWinnerId)} Wins Round ${game.round}!`}
          </span>
          {game.roundReason && <p className="muted-text">{game.roundReason}</p>}
        </div>
      )}

      {/* HOLD'EM GREEN ROUND POKER TABLE: ROYAL COURT SEATS + CENTER DECK */}
      <PokerTableStage
        playerOrder={playerOrder}
        anchorUid={currentUid}
        railLabel={`ROUND ${game.round} · FIRST TO 3 ★`}
        className="is-bluff-table is-spec-table"
        renderSeat={(pid, { origIdx, isAnchor }) => {
          const isOut = elimSet.has(pid);
          const isShielded = protSet.has(pid);
          const isTurn = game.phase === 'playing' && game.turnUid === pid;
          const discards = normalizeList(game.discards?.[pid]);
          const tokens = game.scores?.[pid] || 0;
          const lastDiscard = discards[discards.length - 1];

          return (
            <div
              className={`poker-seat-pod ${isOut ? 'is-eliminated' : ''} ${
                isTurn ? 'is-active-turn' : ''
              } ${isAnchor ? 'is-me' : ''}`}
            >
              <div className="poker-seat-top">
                <PlayerAvatar
                  name={nameOf(pid)}
                  avatar={players[pid]?.avatar || ''}
                  className={`poker-seat-avatar seat-tone-${origIdx % 8}`}
                  iconSize={15}
                />
                <div className="poker-seat-meta">
                  <div className="poker-seat-name">
                    <span>{nameOf(pid)}</span>
                    {isAnchor && <span className="poker-you-dot">You</span>}
                  </div>
                  <div className="poker-seat-sub">
                    <span className="poker-stars">
                      {'★'.repeat(Math.min(3, tokens))}
                      {'☆'.repeat(Math.max(0, 3 - tokens))}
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
              {discards.length > 0 && (
                <div className="poker-discard-line">
                  Last: <strong>{bluffInfo(lastDiscard).name} ({lastDiscard})</strong>
                </div>
              )}
            </div>
          );
        }}
      >
        <div className="ec-table-center bc-spec-felt is-on-felt">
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
                {deck.length === 0
                  ? 'Empty — highest card wins!'
                  : '1 secret card burned face-down'}
              </p>
              {latestEvent && <div className="bc-spec-latest-line">“{latestEvent}”</div>}
            </div>
          </div>

          {(faceUpRemoved.length > 0 || (showOpenHands && game.burnedHidden)) && (
            <div className="ec-discard-box bc-spec-aside-box">
              <span className="muted-tiny">
                {faceUpRemoved.length > 0 ? 'Set Aside Face-Up' : 'Secret Burned Card'}
              </span>
              <div className="bc-spec-mini-row">
                {faceUpRemoved.map((v, i) => {
                  const info = bluffInfo(v);
                  return (
                    <div key={`fu-${v}-${i}`} className="bc-spec-mini-card">
                      <div className="bc-spec-mini-top">
                        <span>{v}</span>
                        <span>OUT</span>
                      </div>
                      <BluffCardArt value={v} />
                      <span className="bc-spec-mini-name">{info.name}</span>
                    </div>
                  );
                })}
                {showOpenHands && game.burnedHidden && (
                  <div className="bc-spec-mini-card is-burned" title="Hidden burned card for this round">
                    <div className="bc-spec-mini-top">
                      <span>{game.burnedHidden}</span>
                      <span>BURN</span>
                    </div>
                    <BluffCardArt value={game.burnedHidden} />
                    <span className="bc-spec-mini-name">{bluffInfo(game.burnedHidden).name}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </PokerTableStage>

      {/* BROADCASTER OPEN HANDS & FULL DISCARD TRAILS (when Peek Hands or Round End) */}
      {showOpenHands && (
        <div className="ec-spec-seats is-open-hands">
        {playerOrder.map((pid, idx) => {
          const isOut = elimSet.has(pid);
          const isShielded = protSet.has(pid);
          const isTurn = game.phase === 'playing' && game.turnUid === pid;
          const hand = normalizeList(game.hands?.[pid]);
          const discards = normalizeList(game.discards?.[pid]);
          const tokens = game.scores?.[pid] || 0;
          const actText = room.activity?.[pid]?.text || '';

          return (
            <div
              key={pid}
              className={`bluff-seat ec-spec-seat ${isOut ? 'is-eliminated' : ''} ${
                isTurn ? 'is-active-turn' : ''
              }`}
            >
              <div className="ec-spec-seat-head">
                <div className="ec-spec-seat-who">
                  <PlayerAvatar
                    name={nameOf(pid)}
                    avatar={players[pid]?.avatar || ''}
                    className={`seat-tone-${idx % 8}`}
                    iconSize={17}
                  />
                  <div className="ec-spec-seat-meta">
                    <strong>
                      {nameOf(pid)}
                      {currentUid && pid === currentUid ? ' (You)' : ''}
                    </strong>
                    <span className="muted-tiny">
                      {isOut
                        ? 'Eliminated this round'
                        : isShielded
                        ? '🛡 Protected by Shield'
                        : actText || `${hand.length} card${hand.length === 1 ? '' : 's'} in hand`}
                    </span>
                  </div>
                </div>
                <div className="sub-actions">
                  <span className="pill pill-warm" title={`${tokens} of 3 tokens`}>
                    {'★'.repeat(Math.min(3, tokens))}
                    {'☆'.repeat(Math.max(0, 3 - tokens))}
                  </span>
                  {isOut && <span className="pill pill-danger">Out</span>}
                  {!isOut && isShielded && <span className="pill pill-success">🛡</span>}
                  {isTurn && <span className="pill pill-accent">Turn</span>}
                </div>
              </div>

              {/* Player Hand (Fanned Backs OR Open Royal Court Cards) */}
              {!isOut && (
                <div className="bc-spec-seat-section">
                  <span className="bc-spec-sublabel">In Hand</span>
                  {showOpenHands ? (
                    <div className="bc-spec-mini-row">
                      {hand.length === 0 ? (
                        <span className="muted-tiny">Empty</span>
                      ) : (
                        hand.map((v, cIdx) => {
                          const info = bluffInfo(v);
                          return (
                            <div
                              key={`h-${v}-${cIdx}`}
                              className={`bc-spec-mini-card is-hand ${v === 8 ? 'is-crown' : ''}`}
                              title={`${info.name} (${v}): ${info.desc || ''}`}
                            >
                              <div className="bc-spec-mini-top">
                                <span>{v}</span>
                                <span>{v === 8 ? '👑' : 'HAND'}</span>
                              </div>
                              <BluffCardArt value={v} />
                              <span className="bc-spec-mini-name">{info.name}</span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  ) : (
                    <div className="ec-spec-card-fan" aria-label={`${hand.length} face-down cards`}>
                      {Array.from({ length: hand.length }).map((_, cIdx) => (
                        <div key={cIdx} className="lc-spec-fan-card" aria-hidden="true">
                          <LiarsCardArt cardKey="BACK" />
                        </div>
                      ))}
                      <span className="ec-spec-fan-more">
                        {hand.length} card{hand.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Visual Played / Discarded Trail */}
              <div className="bc-spec-seat-section">
                <span className="bc-spec-sublabel">Played ({discards.length})</span>
                {discards.length === 0 ? (
                  <span className="muted-tiny">None yet</span>
                ) : (
                  <div className="bc-spec-mini-row">
                    {discards.map((v, dIdx) => {
                      const info = bluffInfo(v);
                      return (
                        <div
                          key={`d-${v}-${dIdx}`}
                          className={`bc-spec-mini-card is-discard ${
                            dIdx === discards.length - 1 ? 'is-latest' : ''
                          }`}
                          title={`${info.name} (${v})`}
                        >
                          <div className="bc-spec-mini-top">
                            <span>{v}</span>
                            <span>#{dIdx + 1}</span>
                          </div>
                          <BluffCardArt value={v} />
                          <span className="bc-spec-mini-name">{info.name}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        </div>
      )}

      {/* Compact Recent Activity Recap */}
      {log.length > 0 && (
        <div className="trail-box">
          <div className="trail-heading">Recent Court Feed</div>
          <div className="compact-log">
            {log.slice(-6).map((line, i) => (
              <div key={i} className="muted-tiny">
                • {line}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function KuhhandelSpectator({ room, game, playerOrder, players, nameOf }) {
  const [peekMoney, setPeekMoney] = useState(false);

  const deck = normalizeList(game.deck);
  const log = normalizeList(game.log);
  const animalsMap = game.animals || {};
  const auction = game.auction || null;
  const trade = game.trade || null;
  const passedUids = normalizeList(auction?.passedUids);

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

  const standings =
    game.phase === 'finished'
      ? [...playerOrder]
          .map((pid) => ({ pid, name: nameOf(pid), ...computeKuhhandelScore(animalsMap[pid]) }))
          .sort((a, b) => b.total - a.total)
      : [];

  return (
    <div className="stack-md kh-spec-wrap">
      <div className="ec-spec-toolbar">
        <div className="ec-spec-pills">
          <span className="pill pill-warm">🐄 {deck.length} Animals Left</span>
          <span className="pill pill-soft">🫏 Donkeys: {game.donkeysRevealed || 0}/4</span>
        </div>
        <button
          type="button"
          className={`btn btn-sm ${peekMoney ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setPeekMoney((v) => !v)}
          title="Toggle broadcaster view to inspect every player's cash & secret Cow Trade offers"
        >
          {peekMoney ? '🔒 Hide Cash & Bids' : '👁 Peek Cash & Bids'}
        </button>
      </div>

      <PokerTableStage
        playerOrder={playerOrder}
        railLabel="🐄 KUHHANDEL · LIVE MARKET"
        className="is-kh-table is-spec-table"
        renderSeat={(pid, { origIdx }) => {
          const isTurn = game.phase !== 'finished' && activeActorUid === pid;
          const hand = sortMoney(normalizeList(game.moneyHands?.[pid]));
          const pAnimals = animalsMap[pid] || {};
          const ownedList = KUHHANDEL_ANIMALS.filter((a) => Number(pAnimals[a.id] || 0) > 0);
          const isHigh = game.phase === 'auction' && auction?.highBidderUid === pid;
          const hasPassed = game.phase === 'auction' && passedUids.includes(pid);
          return (
            <div className={`poker-seat-pod is-kh-pod ${isTurn ? 'is-active-turn' : ''}`}>
              <div className="poker-seat-top">
                <PlayerAvatar
                  name={nameOf(pid)}
                  avatar={players[pid]?.avatar || ''}
                  className={`poker-seat-avatar seat-tone-${origIdx % 8}`}
                  iconSize={15}
                />
                <div className="poker-seat-meta">
                  <div className="poker-seat-name">
                    <span>{nameOf(pid)}</span>
                  </div>
                  <div className="poker-seat-sub">
                    {isHigh ? (
                      <span className="poker-badge is-turn">Bid {auction.highBid}</span>
                    ) : hasPassed ? (
                      <span className="poker-badge is-danger">Pass</span>
                    ) : peekMoney ? (
                      <span className="poker-badge is-safe">💵 {sumMoney(hand)}</span>
                    ) : (
                      <span>💵 {hand.length} bills</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="kh-seat-barn">
                {ownedList.length === 0 ? (
                  <span className="kh-seat-empty">No animals yet</span>
                ) : (
                  ownedList.map((a) => {
                    const cnt = Number(pAnimals[a.id] || 0);
                    return (
                      <span
                        key={a.id}
                        className={`kh-seat-animal-chip ${cnt >= 4 ? 'is-quartet' : ''}`}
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
        {game.phase === 'finished' ? (
          <div className="poker-center-summary">
            <span className="pill pill-warm">🏆 Final Market Scores</span>
            <h3 className="display-title summary-score">
              {normalizeList(game.winnerIds).map(nameOf).join(' & ')} Win!
            </h3>
            <div className="kh-scoreboard-list">
              {standings.map((row, idx) => (
                <div key={row.pid} className={`kh-score-row ${idx === 0 ? 'is-winner' : ''}`}>
                  <strong>
                    #{idx + 1} {row.name}
                  </strong>
                  <strong className="kh-score-total">{row.total} pts</strong>
                </div>
              ))}
            </div>
          </div>
        ) : auction ? (
          <div className="kh-felt-panel">
            {game.donkeyNotice && (
              <div className="kh-donkey-banner">
                🫏 <strong>DONKEY PAYDAY #{game.donkeyNotice.count}!</strong> Everyone got +
                {game.donkeyNotice.bonus}!
              </div>
            )}
            <div className="kh-auction-stage">
              <KuhhandelAnimalCard animalId={auction.animalId} compact />
              <div className="kh-auction-body">
                <span className="pill pill-warm">
                  🔨 Auctioneer: {nameOf(auction.auctioneerUid)}
                </span>
                <div className="kh-high-bid-val">
                  {auction.highBid > 0 ? (
                    <>
                      <strong>{auction.highBid}</strong>{' '}
                      <span className="kh-high-bidder">by {nameOf(auction.highBidderUid)}</span>
                    </>
                  ) : (
                    <span className="kh-no-bids">Open for bids…</span>
                  )}
                </div>
                <span className="muted-tiny">
                  {game.phase === 'auction_decide'
                    ? `${nameOf(auction.auctioneerUid)} deciding Sell vs Buy-Out…`
                    : game.phase === 'auction_pay'
                    ? `${nameOf(auction.payerUid)} paying ${auction.highBid} to ${nameOf(
                        auction.payeeUid
                      )}…`
                    : 'Live bidding in progress…'}
                </span>
              </div>
            </div>
          </div>
        ) : trade ? (
          <div className="kh-felt-panel">
            <div className="kh-auction-stage">
              <KuhhandelAnimalCard animalId={trade.animalId} count={trade.stakeCount} compact />
              <div className="kh-auction-body">
                <span className="pill pill-warm">
                  🤝 Cow Trade ({trade.stakeCount === 2 ? '2-for-2!' : '1-for-1'})
                </span>
                <div className="display-title pile-title" style={{ fontSize: 16 }}>
                  {nameOf(trade.challengerUid)} vs {nameOf(trade.targetUid)}
                </div>
                {peekMoney && trade.challengerOffer && (
                  <span className="pill pill-accent">
                    👁 Offer: {sumMoney(trade.challengerOffer)} (
                    {normalizeList(trade.challengerOffer).join(' + ') || '0'})
                  </span>
                )}
                {trade.resolution && (
                  <span className="pill pill-success">
                    Winner: {nameOf(trade.resolution.winnerUid)}!
                    {peekMoney &&
                      ` (${trade.resolution.challengerSum} vs ${trade.resolution.targetSum})`}
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="kh-felt-panel">
            <div className="display-title pile-title">{nameOf(game.turnUid)}’s Turn</div>
            <p className="muted-tiny" style={{ margin: '4px 0 0' }}>
              Deciding between Auctioning the next animal ({deck.length} left) or starting a Cow
              Trade…
            </p>
          </div>
        )}
      </PokerTableStage>

      {peekMoney && (
        <div className="ec-spec-seats is-open-hands">
          {playerOrder.map((pid, idx) => {
            const hand = sortMoney(normalizeList(game.moneyHands?.[pid]));
            return (
              <div key={pid} className="ec-seat-card ec-spec-seat">
                <div className="ec-spec-seat-head">
                  <div className="ec-spec-seat-who">
                    <PlayerAvatar
                      name={nameOf(pid)}
                      avatar={players[pid]?.avatar || ''}
                      className={`seat-tone-${idx % 8}`}
                      iconSize={16}
                    />
                    <strong>{nameOf(pid)}</strong>
                  </div>
                  <span className="pill pill-warm">Total: {sumMoney(hand)}</span>
                </div>
                <div className="kh-bills-row">
                  {hand.length === 0 ? (
                    <span className="muted-tiny">No banknotes</span>
                  ) : (
                    hand.map((v, i) => <MoneyBillCard key={`${v}-${i}`} value={v} mini />)
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {log.length > 0 && (
        <div className="trail-box">
          <div className="trail-heading">Market Ledger</div>
          <div className="compact-log">
            {log.slice(-6).map((line, i) => (
              <div key={i} className="muted-tiny">
                • {line}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function DominoesSpectator({ game, playerOrder, players, nameOf }) {
  const [peekHands, setPeekHands] = useState(false);

  const boneyard = normalizeList(game.boneyard);
  const chain = normalizeList(game.chain);
  const log = normalizeList(game.log);
  const ends = getChainEnds(chain);
  const targetScore = game.targetScore || DOMINO_TARGET_SCORE;

  return (
    <div className="stack-md dom-spec-wrap">
      <div className="ec-spec-toolbar">
        <div className="ec-spec-pills">
          <span className="pill pill-warm">
            Round {game.round} · First to {targetScore}
          </span>
          <span className="pill pill-soft">🎲 Boneyard: {boneyard.length}</span>
          {ends && (
            <span className="pill pill-soft">
              Ends: {ends.leftEnd} ↔ {ends.rightEnd}
            </span>
          )}
        </div>
        <button
          type="button"
          className={`btn btn-sm ${peekHands ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setPeekHands((v) => !v)}
          title="Toggle broadcaster view to see every player's dominoes"
        >
          {peekHands ? '🔒 Hide Dominoes' : '👁 Peek Dominoes'}
        </button>
      </div>

      <PokerTableStage
        playerOrder={playerOrder}
        railLabel="🁣 DOUBLE-SIX DOMINOES"
        className="is-dom-table is-spec-table"
        renderSeat={(pid, { origIdx }) => {
          const isTurn = game.phase === 'playing' && game.turnUid === pid;
          const hand = normalizeList(game.hands?.[pid]);
          const score = Number(game.scores?.[pid] || 0);
          return (
            <div className={`poker-seat-pod ${isTurn ? 'is-active-turn' : ''}`}>
              <div className="poker-seat-top">
                <PlayerAvatar
                  name={nameOf(pid)}
                  avatar={players[pid]?.avatar || ''}
                  className={`poker-seat-avatar seat-tone-${origIdx % 8}`}
                  iconSize={15}
                />
                <div className="poker-seat-meta">
                  <div className="poker-seat-name">
                    <span>{nameOf(pid)}</span>
                  </div>
                  <div className="poker-seat-sub">
                    <span className="poker-stars">{score} pts</span>
                    {isTurn ? (
                      <span className="poker-badge is-turn">Turn</span>
                    ) : (
                      <span>· {hand.length} tiles</span>
                    )}
                  </div>
                </div>
              </div>
              {hand.length > 0 && (
                <div className="dom-seat-backs" aria-hidden="true">
                  {Array.from({ length: Math.min(hand.length, 7) }).map((_, i) => (
                    <span key={i} className="dom-mini-back" />
                  ))}
                  {hand.length > 7 && <span className="poker-mini-count">+{hand.length - 7}</span>}
                </div>
              )}
            </div>
          );
        }}
      >
        <div className="dom-felt-board is-full-felt">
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
                Waiting for <strong>{nameOf(game.turnUid)}</strong> to open the chain…
              </span>
            )}
          </div>
          <DominoSnakeBoard
            chain={chain}
            originIdx={
              typeof game.originIdx === 'number' ? game.originIdx : Math.floor(chain.length / 2)
            }
            lastPlayedId={game.lastPlayedId}
            ends={ends}
            emptyMessage="No tiles played yet"
          />
          {(game.phase === 'round_end' || game.phase === 'finished') && (
            <div className="dom-choice-bar">
              <span>{game.roundReason}</span>
            </div>
          )}
        </div>
      </PokerTableStage>

      {peekHands && (
        <div className="ec-spec-seats is-open-hands">
          {playerOrder.map((pid, idx) => {
            const hand = normalizeList(game.hands?.[pid]);
            return (
              <div key={pid} className="ec-seat-card ec-spec-seat">
                <div className="ec-spec-seat-head">
                  <div className="ec-spec-seat-who">
                    <PlayerAvatar
                      name={nameOf(pid)}
                      avatar={players[pid]?.avatar || ''}
                      className={`seat-tone-${idx % 8}`}
                      iconSize={16}
                    />
                    <strong>{nameOf(pid)}</strong>
                  </div>
                  <span className="pill pill-warm">
                    {hand.length} tiles · {handPipTotal(hand)} pips
                  </span>
                </div>
                <div className="dom-hand-row">
                  {hand.length === 0 ? (
                    <span className="muted-tiny">Empty hand!</span>
                  ) : (
                    hand.map((t) => (
                      <DominoTile key={t.id} left={t.a} right={t.b} orientation="vertical" mini />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {log.length > 0 && (
        <div className="trail-box">
          <div className="trail-heading">Domino Table Log</div>
          <div className="compact-log">
            {log.slice(-6).map((line, i) => (
              <div key={i} className="muted-tiny">
                • {line}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function GuessWhoSpectator({ room, game, playerOrder, players, nameOf }) {
  const [crossedKeys, setCrossedKeys] = useState([]);

  useEffect(() => {
    setCrossedKeys([]);
  }, [game.matchId, game.boardId, game.mode]);

  const isFree = game.mode === 'free';
  const dealtBoard = normalizeList(game.boardItems);
  const boardItems = isFree
    ? []
    : dealtBoard.length > 0
    ? dealtBoard
    : game.boardId === 'all'
    ? normalizeList(game.mixedItems)
    : (GUESS_WHO_BOARDS.find((b) => b.id === game.boardId)?.items || GUESS_WHO_BOARDS[0].items).slice(0, 16);
  const boardTitle = isFree
    ? 'Free “Who Am I?”'
    : game.boardId === 'all'
    ? 'All Themes Mix'
    : GUESS_WHO_BOARDS.find((b) => b.id === game.boardId)?.title || 'Guess Who';
  const qaLog = normalizeList(game.qaLog);

  const toggleCross = (key) => {
    setCrossedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const answerPillClass = (ans) => {
    const low = String(ans || '').toLowerCase();
    if (low.startsWith('yes')) return 'pill-success';
    if (low.startsWith('no')) return 'pill-danger';
    return 'pill-warm';
  };

  const pendingQ = game.pendingQuestion;
  const pendingGuess = game.pendingFinalGuess;
  const remainingCount = Math.max(0, boardItems.length - crossedKeys.length);

  return (
    <div className="stack-md gw-spec-wrap">
      {/* Top Broadcast Strip */}
      <div className="ec-spec-toolbar">
        <div className="ec-spec-pills">
          <span className="pill pill-warm">🔍 {boardTitle}</span>
          <span className="pill pill-soft">
            {qaLog.length} {qaLog.length === 1 ? 'exchange' : 'exchanges'}
          </span>
          {boardItems.length > 0 && game.phase !== 'finished' && (
            <span className="pill pill-soft">
              {remainingCount} / {boardItems.length} left
            </span>
          )}
        </div>
        {crossedKeys.length > 0 && game.phase !== 'finished' && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setCrossedKeys([])}
          >
            ↺ Reset Marks
          </button>
        )}
      </div>

      {/* SETUP PHASE: Show who has sealed their secret */}
      {game.phase === 'setup' && (
        <div className="ec-spec-seats">
          {playerOrder.map((pid, idx) => {
            const isReady = Boolean(game.ready?.[pid]);
            return (
              <div key={pid} className={`ec-seat-card ec-spec-seat ${isReady ? 'is-active-turn' : ''}`}>
                <div className="ec-spec-seat-head">
                  <div className="ec-spec-seat-who">
                    <PlayerAvatar
                      name={nameOf(pid)}
                      avatar={players[pid]?.avatar || ''}
                      className={`seat-tone-${idx % 8}`}
                      iconSize={17}
                    />
                    <div className="ec-spec-seat-meta">
                      <strong>{nameOf(pid)}</strong>
                      <span className="muted-tiny">
                        {isReady
                          ? 'Secret sealed & ready!'
                          : room.activity?.[pid]?.text || 'Choosing a secret card…'}
                      </span>
                    </div>
                  </div>
                  <span className={`pill ${isReady ? 'pill-success' : 'pill-soft'}`}>
                    {isReady ? '✓ Ready' : 'Picking…'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* LIVE ASKING TURN SPOTLIGHT */}
      {game.phase === 'asking' && game.turnUid && (
        <div className="ec-spec-live-turn">
          <div className="ec-spec-turn-left">
            <PlayerAvatar
              name={nameOf(game.turnUid)}
              avatar={players[game.turnUid]?.avatar || ''}
              className={`seat-tone-${Math.max(0, playerOrder.indexOf(game.turnUid)) % 8}`}
              iconSize={19}
            />
            <div>
              <div className="ec-spec-turn-title">
                <strong>{nameOf(game.turnUid)}’s Turn to Ask</strong>
              </div>
              <div className="muted-tiny">
                {room.activity?.[game.turnUid]?.text || 'Thinking of a Yes/No question…'}
              </div>
            </div>
          </div>
          <span className="pill pill-warm">Asking…</span>
        </div>
      )}

      {/* LIVE QUESTION SPOTLIGHT (ANSWERING PHASE) */}
      {game.phase === 'answering' && pendingQ && (
        <div className="ec-spec-spotlight is-favor">
          <PlayerAvatar
            name={nameOf(pendingQ.askerUid)}
            avatar={players[pendingQ.askerUid]?.avatar || ''}
            className={`seat-tone-${Math.max(0, playerOrder.indexOf(pendingQ.askerUid)) % 8}`}
            iconSize={22}
          />
          <div className="ec-spec-spot-body">
            <span className="pill pill-warm">❓ {nameOf(pendingQ.askerUid)} asked</span>
            <div className="display-title ec-spec-spot-title">
              “{pendingQ.question || pendingQ.text}”
            </div>
            <p className="muted-tiny">
              Waiting for{' '}
              <strong>
                {nameOf(playerOrder.find((id) => id !== pendingQ.askerUid) || pendingQ.askerUid)}
              </strong>{' '}
              to answer Yes / No…
            </p>
          </div>
        </div>
      )}

      {/* LIVE FINAL GUESS SPOTLIGHT */}
      {(game.phase === 'checking_guess' || game.phase === 'confirm_guess') && pendingGuess && (
        <div className="ec-spec-spotlight is-defuse">
          <PlayerAvatar
            name={nameOf(pendingGuess.by)}
            avatar={players[pendingGuess.by]?.avatar || ''}
            className={`seat-tone-${Math.max(0, playerOrder.indexOf(pendingGuess.by)) % 8}`}
            iconSize={22}
          />
          <div className="ec-spec-spot-body">
            <span className="pill pill-warm">🎯 FINAL GUESS!</span>
            <div className="display-title ec-spec-spot-title">
              {nameOf(pendingGuess.by)} guessed: “{pendingGuess.word}”
            </div>
            <p className="muted-tiny">Checking if it matches the secret pick…</p>
          </div>
        </div>
      )}

      {/* FREE MODE PUBLIC CATEGORY HINTS */}
      {isFree && game.categoryHints && Object.keys(game.categoryHints).length > 0 && game.phase !== 'finished' && (
        <div className="ec-spec-seats">
          {playerOrder.map((pid) => {
            const hint = game.categoryHints?.[pid];
            if (!hint) return null;
            return (
              <div key={pid} className="ec-seat-card">
                <span className="muted-tiny">{nameOf(pid)}’s Public Hint</span>
                <strong>{hint}</strong>
              </div>
            );
          })}
        </div>
      )}

      {/* PROPER 4x4 PLAY-ALONG GRID BOARD (Never one word per line!) */}
      {boardItems.length > 0 && game.phase !== 'finished' && (
        <div className="stack-sm">
          <div className="wd-spec-letters-head">
            <span className="bc-spec-sublabel">Mystery Board (tap cards to cross off along!)</span>
          </div>
          <div className="gw-grid">
            {boardItems.map((item) => {
              const key = item.id || item.word;
              const isCrossed = crossedKeys.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleCross(key)}
                  className={`gw-tile gw-spec-tile ${isCrossed ? 'is-crossed' : ''}`}
                  title={isCrossed ? 'Tap to unmark' : 'Tap to cross out while watching'}
                >
                  <span className="gw-word">{item.word}</span>
                  {item.themeTag && <span className="gw-spec-tag">{item.themeTag}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SPLIT-SCREEN QUESTIONS & ANSWERS PER PLAYER */}
      {qaLog.length > 0 && (
        <div className="reveal-compare-grid">
          {playerOrder.slice(0, 2).map((pid, idx) => {
            const pEntries = qaLog.filter((item) => (item.askerUid || item.asker) === pid);
            const targetId = playerOrder.find((id) => id !== pid) || pid;
            return (
              <div key={pid} className="trail-box">
                <div className="secret-word-top" style={{ marginBottom: 10 }}>
                  <div className="ec-spec-seat-who">
                    <PlayerAvatar
                      name={nameOf(pid)}
                      avatar={players[pid]?.avatar || ''}
                      className={`seat-tone-${idx % 8}`}
                      iconSize={15}
                    />
                    <div className="trail-heading" style={{ marginBottom: 0 }}>
                      {nameOf(pid)} asking {nameOf(targetId)}
                    </div>
                  </div>
                  <span className="pill pill-soft">{pEntries.length}</span>
                </div>

                {pEntries.length === 0 ? (
                  <p className="muted-tiny" style={{ margin: 0 }}>
                    No questions asked yet…
                  </p>
                ) : (
                  <div className="qa-log">
                    {pEntries.map((item, i) => {
                      if (item.type === 'guess') {
                        return (
                          <div key={item.id || i} className="qa-row">
                            <div className="qa-answer">
                              <span>🎯 Final Guess:</span>
                              <strong>“{item.word}”</strong>
                              <span className={`pill ${item.correct ? 'pill-success' : 'pill-danger'}`}>
                                {item.correct ? '✓ Correct!' : '✕ Wrong'}
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div key={item.id || i} className="qa-row">
                          <div>“{item.question || item.text}”</div>
                          <div className="qa-answer">
                            <span className={`pill ${answerPillClass(item.answer)}`}>
                              {item.answer}
                            </span>
                            {item.note && <span className="muted-tiny">— “{item.note}”</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* VICTORY REVEAL */}
      {game.phase === 'finished' && (
        <div className="summary-box">
          <span className="pill pill-warm">👑 {nameOf(game.winnerId)} Wins!</span>
          <div className="reveal-compare-grid">
            {playerOrder.map((pid) => {
              const sec = game.revealedSecrets?.[pid];
              if (!sec) return null;
              return (
                <div key={pid} className="reveal-item-card">
                  <span className="muted-tiny">{nameOf(pid)}’s Secret Pick</span>
                  <div className="media-item-title">{sec.word}</div>
                  {sec.imageData && (
                    <div className="media-photo-wrap">
                      <img src={sec.imageData} alt={sec.word} className="media-photo" />
                    </div>
                  )}
                  {sec.def && <p className="muted-tiny">{sec.def}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function SpectatorStage({ room, uid, onToggleSpectator }) {
  const game = room.game;
  const gameMeta = GAMES_CATALOG.find((g) => g.id === room.activeGame);
  const title = gameMeta?.title || 'Live Match';
  const players = room.players || {};
  const playerOrder = room.playerOrder || [];
  const nameOf = (pid) => players[pid]?.name || 'Player';
  const isVoluntarySpec = Boolean(uid && players[uid]?.voluntarySpectator);

  const isMatchOver =
    game?.phase === 'finished' ||
    game?.phase === 'won' ||
    game?.phase === 'escaped' ||
    game?.phase === 'lost_trap' ||
    game?.phase === 'lost_turns';

  const renderTasteScale = () => {
    const isParty = Boolean(game.isParty || playerOrder.length > 2);
    const hostUid = game.hostUid || playerOrder[0];
    const activeGuessers = isParty ? playerOrder.filter((pid) => pid !== hostUid) : playerOrder;

    return (
      <div className="stack-md">
        <div className="role-banner">
          {playerOrder.map((pid) => (
            <span key={pid}>
              <strong>{nameOf(pid)}:</strong> {game.scores?.[pid] || 0} pts
              {isParty && pid === hostUid ? ' (Host)' : ''}
            </span>
          ))}
        </div>

        {game.phase === 'picking' && (
          <div className="waiting-box">
            <p className="muted-text">
              {isParty
                ? `${nameOf(hostUid)} is picking a scale, item & secret 1–50 rating…`
                : 'Players are choosing their scales, items & secret 1–50 ratings…'}
            </p>
          </div>
        )}

        {game.phase === 'playing' && (
          <div className="stack-md">
            {isParty ? (
              <div className="focus-pane">
                <span className="muted-tiny">{nameOf(hostUid)}’s Host Card</span>
                <SpectatorItemDisplay item={game.items?.[hostUid]} />
              </div>
            ) : (
              <div className="reveal-compare-grid">
                {playerOrder.map((pid) => (
                  <div key={pid} className="reveal-item-card">
                    <span className="muted-tiny">{nameOf(pid)}’s Card</span>
                    <SpectatorItemDisplay item={game.items?.[pid]} />
                  </div>
                ))}
              </div>
            )}

            <div className="reveal-compare-grid">
              {activeGuessers.map((gUid) => {
                const ownerUid = isParty
                  ? hostUid
                  : playerOrder.find((id) => id !== gUid) || gUid;
                const track = game.tracks?.[gUid] || {};
                const gs = normalizeList(track.guesses);
                const reacts = normalizeList(track.reactions);
                return (
                  <div key={gUid} className="trail-box">
                    <div className="secret-word-top">
                      <strong>
                        {nameOf(gUid)} guessing {nameOf(ownerUid)}
                      </strong>
                      <span className="pill pill-soft">
                        {track.status === 'done'
                          ? `✓ +${track.points || 0} pts`
                          : track.status === 'reacting'
                          ? 'Awaiting reaction'
                          : `Try ${gs.length + 1}/3`}
                      </span>
                    </div>
                    {gs.length === 0 ? (
                      <p className="muted-tiny">Thinking on Guess #1…</p>
                    ) : (
                      <div className="timeline-box">
                        {gs.map((g) => {
                          const r = reacts.find((x) => x.attempt === g.attempt);
                          return (
                            <div key={g.attempt} className="timeline-row">
                              <div className="timeline-guess">
                                <span className="muted-tiny">Guess {g.attempt}</span>
                                <strong>{g.value}</strong>
                              </div>
                              {r && (
                                <div className="timeline-react">
                                  {r.chip && <span className="pill pill-soft">{r.chip}</span>}
                                  {r.text && <span>“{r.text}”</span>}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {(game.phase === 'reveal' || game.phase === 'finished') && (
          <div className="stack-md">
            <div className="reveal-compare-grid">
              {activeGuessers.map((gUid) => {
                const ownerUid = isParty
                  ? hostUid
                  : playerOrder.find((id) => id !== gUid) || gUid;
                const item = game.items?.[ownerUid];
                const track = game.tracks?.[gUid] || {};
                const gs = normalizeList(track.guesses);
                const finalGuess = gs[gs.length - 1]?.value;
                return (
                  <div key={gUid} className="reveal-item-card">
                    <div className="secret-word-top">
                      <span className="muted-tiny">{nameOf(ownerUid)}’s Card</span>
                      <span className="pill pill-success">
                        {nameOf(gUid)} +{track.points || 0} pts
                      </span>
                    </div>
                    <SpectatorItemDisplay item={item} />
                    <div className="reveal-sub-headline">{track.resultLabel}</div>
                    <SpectatorScaleBar
                      secretRating={track.secretRating}
                      finalGuess={finalGuess}
                      personalRating={track.personalRating}
                      leftWord={item?.pair?.left?.word || '1'}
                      rightWord={item?.pair?.right?.word || '50'}
                      ownerName={nameOf(ownerUid)}
                      guesserName={nameOf(gUid)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderLiarsCafe = () => (
    <LiarsCafeSpectator
      room={room}
      game={game}
      playerOrder={playerOrder}
      players={players}
      nameOf={nameOf}
    />
  );

  const renderBluffCards = () => (
    <BluffCardsSpectator
      room={room}
      game={game}
      playerOrder={playerOrder}
      players={players}
      nameOf={nameOf}
    />
  );

  const renderSecretWord = () => {
    const clues = normalizeList(game.clues);
    const guesses = normalizeList(game.guesses);
    const isParty = Boolean(game.isParty || playerOrder.length > 2);
    return (
      <div className="stack-md">
        <div className="role-banner">
          {isParty ? (
            playerOrder.map((pid) => (
              <span key={pid}>
                <strong>{nameOf(pid)}:</strong> {game.scores?.[pid] || 0} pts
              </span>
            ))
          ) : (
            <span>
              <strong>Team Score:</strong> {game.score || 0} pts
            </span>
          )}
          <span>
            <strong>Explainer:</strong> {nameOf(game.explainerId)}
          </span>
          {game.category && (
            <span>
              <strong>Category:</strong> {game.category}
            </span>
          )}
        </div>

        {clues.length > 0 ? (
          <div className="trail-box">
            <div className="trail-heading">Clues &amp; Guesses</div>
            <ol className="clue-list">
              {clues.map((clue, idx) => {
                const text = typeof clue === 'string' ? clue : clue?.text;
                const guessesAfter = guesses.filter((g) => g.afterClue === idx + 1);
                return (
                  <li key={idx} className="clue-item">
                    <div className="clue-line">
                      <span className="clue-num">Clue {idx + 1}</span>
                      <span className="clue-text">“{text}”</span>
                    </div>
                    {guessesAfter.map((g, gi) => (
                      <div
                        key={gi}
                        className={`guess-pill ${g.correct ? 'is-right' : 'is-wrong'}`}
                      >
                        {g.name || 'Guesser'} guessed: <strong>{g.text}</strong>{' '}
                        {g.correct ? '✓' : '✕'}
                      </div>
                    ))}
                  </li>
                );
              })}
            </ol>
          </div>
        ) : (
          <div className="waiting-box">
            <p className="muted-text">
              Waiting for <strong>{nameOf(game.explainerId)}</strong> to write Clue #1…
            </p>
          </div>
        )}

        {game.phase === 'reveal' && game.revealedCard && (
          <div className="reveal-panel">
            <div className="clue-spotlight">
              <span className={`pill ${game.roundWon ? 'pill-success' : 'pill-soft'}`}>
                {game.roundWon
                  ? `${game.roundWinnerId ? `${nameOf(game.roundWinnerId)} got it! ` : 'Correct! '}+${game.roundPoints} pts`
                  : 'Word Revealed'}
              </span>
              <h3 className="display-title reveal-word">{game.revealedCard.word}</h3>
              <p className="word-def">{game.revealedCard.def}</p>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderWordDuel = () => {
    const p1 = playerOrder[0];
    const p2 = playerOrder[1];
    const ALPHABET_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
    const statusRank = { absent: 1, present: 2, correct: 3 };

    const buildLetterMap = (rows) => {
      const map = {};
      for (const row of rows) {
        const letters = String(row.word || '').toUpperCase().split('');
        const statuses = normalizeList(row.statuses);
        letters.forEach((ch, idx) => {
          const st = statuses[idx] || 'absent';
          if (!map[ch] || statusRank[st] > statusRank[map[ch]]) {
            map[ch] = st;
          }
        });
      }
      return map;
    };

    return (
      <div className="stack-md">
        {game.phase === 'setup' ? (
          <div className="waiting-box">
            <p className="muted-text">Players are picking their secret 5-letter English words…</p>
          </div>
        ) : (
          <div className="duel-columns is-equal">
            {[p1, p2].filter(Boolean).map((pid, idx) => {
              const rows = normalizeList(game.guessesByPlayer?.[pid]);
              const letterMap = buildLetterMap(rows);
              const vals = Object.values(letterMap);
              const correctCnt = vals.filter((v) => v === 'correct').length;
              const presentCnt = vals.filter((v) => v === 'present').length;
              const absentCnt = vals.filter((v) => v === 'absent').length;
              const act = room.activity?.[pid]?.text || '';
              const m = act.match(/\((\d)\/5\)/);
              const typedDots = m ? Number(m[1]) : 0;
              const oppId = idx === 0 ? p2 : p1;
              return (
                <div key={pid} className={`duel-board-col ${idx === 1 ? 'is-secondary' : ''}`}>
                  <div className="secret-word-top">
                    <div className="ec-spec-seat-who">
                      <PlayerAvatar
                        name={nameOf(pid)}
                        avatar={players[pid]?.avatar || ''}
                        className={`seat-tone-${idx % 8}`}
                        iconSize={16}
                      />
                      <div className="trail-heading" style={{ marginBottom: 0 }}>
                        {nameOf(pid)} cracking {nameOf(oppId)}
                      </div>
                    </div>
                    <span className="pill pill-soft">{rows.length} / 8</span>
                  </div>
                  <div className="duel-grid">
                    {rows.map((row, rIdx) => (
                      <div key={rIdx} className="duel-row">
                        {String(row.word || '')
                          .split('')
                          .map((ch, cIdx) => (
                            <span
                              key={cIdx}
                              className={`letter-tile is-${normalizeList(row.statuses)[cIdx] || 'absent'}`}
                            >
                              {ch}
                            </span>
                          ))}
                      </div>
                    ))}
                    {game.phase === 'playing' && rows.length < 8 && (
                      <div className="duel-row">
                        {[0, 1, 2, 3, 4].map((slot) => (
                          <span
                            key={slot}
                            className={`letter-tile is-live-slot ${
                              slot < typedDots ? 'is-typed' : ''
                            }`}
                          >
                            {slot < typedDots ? '•' : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Per-player Letters Tracker for Spectators */}
                  <div className="wd-spec-letters-box">
                    <div className="wd-spec-letters-head">
                      <span className="bc-spec-sublabel">Letters Used</span>
                      <span className="muted-tiny">
                        {vals.length === 0
                          ? 'No guesses yet'
                          : `✓ ${correctCnt} · ↔ ${presentCnt} · ✕ ${absentCnt}`}
                      </span>
                    </div>
                    <div className="keyboard-tracker wd-spec-kb" aria-label={`${nameOf(pid)} used letters`}>
                      {ALPHABET_ROWS.map((kbRow) => (
                        <div key={kbRow} className="kb-row">
                          {kbRow.split('').map((ch) => (
                            <span
                              key={ch}
                              className={`kb-key is-${letterMap[ch] || 'unused'}`}
                            >
                              {ch}
                            </span>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {game.phase === 'finished' && (
          <div className="summary-box">
            <span className="pill pill-warm">
              {game.isDraw ? 'Honorable Draw!' : `${nameOf(game.winnerId)} Cracked It First!`}
            </span>
            <div className="duel-reveal-cards">
              {[p1, p2].filter(Boolean).map((pid) => {
                const rev = game.revealedSecrets?.[pid];
                if (!rev) return null;
                return (
                  <div key={pid} className="wordbook-item">
                    <strong>
                      {nameOf(pid)}’s Word: {rev.word}
                    </strong>
                    {rev.def && <p className="wordbook-def">{rev.def}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderGuessWho = () => (
    <GuessWhoSpectator
      room={room}
      game={game}
      playerOrder={playerOrder}
      players={players}
      nameOf={nameOf}
    />
  );

  const renderWordGrid = () => {
    const words = normalizeList(game.words);

    // 4P 2v2 Codenames Spectator View (5×5 board, revealed colors only!)
    if (game.mode === 'teams') {
      const roles = normalizeList(game.teamKey);
      const revealed = normalizeList(game.revealedIndices);
      const redTotal = roles.filter((r) => r === 'red').length;
      const blueTotal = roles.filter((r) => r === 'blue').length;
      const redLeft = roles.filter((r, i) => r === 'red' && !revealed.includes(i)).length;
      const blueLeft = roles.filter((r, i) => r === 'blue' && !revealed.includes(i)).length;
      const redTeam = game.teams?.red || {};
      const blueTeam = game.teams?.blue || {};

      return (
        <div className="stack-md">
          <div className="wg-teams-bar">
            <div className={`wg-team-pill is-red ${game.activeTeam === 'red' ? 'is-turn' : ''}`}>
              <strong>Crimson</strong> ({redLeft}/{redTotal} left) · Clue:{' '}
              {nameOf(redTeam.clueGiver)} · Guess: {nameOf(redTeam.guesser)}
            </div>
            <div className={`wg-team-pill is-blue ${game.activeTeam === 'blue' ? 'is-turn' : ''}`}>
              <strong>Sapphire</strong> ({blueLeft}/{blueTotal} left) · Clue:{' '}
              {nameOf(blueTeam.clueGiver)} · Guess: {nameOf(blueTeam.guesser)}
            </div>
          </div>

          {game.phase === 'team_setup' ? (
            <div className="waiting-box">
              <p className="muted-text">Teams are choosing Clue Givers &amp; Guessers…</p>
            </div>
          ) : (
            <>
              {game.currentClue && game.phase === 'guess' && (
                <div className="clue-spotlight">
                  <span className="muted-tiny">
                    {game.activeTeam === 'red' ? 'Crimson' : 'Sapphire'} Clue
                  </span>
                  <div className="clue-spotlight-text">
                    “{game.currentClue.word}” —{' '}
                    {game.currentClue.number === 99 ? '∞' : game.currentClue.number}
                  </div>
                </div>
              )}

              {game.lastNote && <div className="notice-strip">{game.lastNote}</div>}

              <div
                className={`wg-grid ${
                  words.length <= 9 ? 'wg-grid-3' : words.length >= 25 ? 'wg-grid-5' : ''
                }`}
              >
                {words.map((item, idx) => {
                  const isRev = revealed.includes(idx) || game.phase === 'finished';
                  const role = roles[idx] || 'neutral';
                  return (
                    <div
                      key={item.word + idx}
                      className={`wg-tile wg-team-tile ${isRev ? `is-rev-${role}` : 'is-unrevealed'}`}
                    >
                      <span className="wg-word wg-word-plaque">
                        {isRev && role === 'assassin' ? `☠ ${item.word}` : item.word}
                      </span>
                    </div>
                  );
                })}
              </div>

              {game.phase === 'finished' && (
                <div className="summary-box">
                  <span className="pill pill-warm">
                    👑 {game.winnerTeam === 'red' ? 'Crimson' : 'Sapphire'} Team Wins!
                  </span>
                  {game.winReason && <p className="muted-text">{game.winReason}</p>}
                </div>
              )}

              {normalizeList(game.log).length > 0 && (
                <div className="trail-box">
                  <div className="trail-heading">Board Log</div>
                  <div className="compact-log">
                    {normalizeList(game.log)
                      .slice(-8)
                      .map((line, i) => (
                        <div key={i} className="muted-tiny">
                          • {line}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      );
    }

    const p1 = playerOrder[0];
    const p2 = playerOrder[1];
    const p1Found = normalizeList(game.foundByKey?.[p1]);
    const p2Found = normalizeList(game.foundByKey?.[p2]);
    const p1Neutral = normalizeList(game.neutralByKey?.[p1]);
    const p2Neutral = normalizeList(game.neutralByKey?.[p2]);
    const totalTargets = (game.targetsPerPlayer || (words.length >= 25 ? 6 : 4)) * 2;

    if (game.phase === 'coop_setup') {
      return (
        <div className="waiting-box">
          <p className="muted-text">Players are choosing the Word Grid board size…</p>
        </div>
      );
    }

    return (
      <div className="stack-md">
        <div className="role-banner">
          <span>
            <strong>Clue Giver:</strong> {nameOf(game.clueGiverId)}
          </span>
          <span>
            <strong>Turns Left:</strong> {game.turnsLeft} · <strong>Found:</strong>{' '}
            {p1Found.length + p2Found.length} / {totalTargets}
          </span>
        </div>

        {game.currentClue && game.phase === 'guess' && (
          <div className="clue-spotlight">
            <span className="muted-tiny">{nameOf(game.clueGiverId)}’s clue</span>
            <div className="clue-spotlight-text">
              “{game.currentClue.word}” — {game.currentClue.number}
            </div>
          </div>
        )}

        {game.lastNote && <div className="notice-strip">{game.lastNote}</div>}

        <div
          className={`wg-grid ${
            words.length <= 9 ? 'wg-grid-3' : words.length >= 25 ? 'wg-grid-5' : ''
          }`}
        >
          {words.map((item, idx) => {
            const p1Trap =
              game.trapHitIndex === idx &&
              (game.trapOwnerId ? game.trapOwnerId === p1 : game.clueGiverId === p1);
            const p2Trap =
              game.trapHitIndex === idx &&
              (game.trapOwnerId ? game.trapOwnerId === p2 : game.clueGiverId === p2);

            const leftColor = p1Trap
              ? 'trap'
              : p1Found.includes(idx)
              ? 'found'
              : p1Neutral.includes(idx)
              ? 'neutral'
              : 'none';
            const rightColor = p2Trap
              ? 'trap'
              : p2Found.includes(idx)
              ? 'found'
              : p2Neutral.includes(idx)
              ? 'neutral'
              : 'none';

            const isSplit = leftColor !== 'none' && rightColor !== 'none' && leftColor !== rightColor;
            const solidColor = !isSplit ? (leftColor !== 'none' ? leftColor : rightColor) : 'none';

            return (
              <div
                key={item.word + idx}
                className={[
                  'wg-tile',
                  'wg-color-tile',
                  isSplit ? `is-split left-${leftColor} right-${rightColor}` : `solid-${solidColor}`,
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <span className="wg-word wg-word-plaque">{item.word}</span>
              </div>
            );
          })}
        </div>

        <div className="wg-legend muted-tiny">
          <span>
            <span className="key-dot dot-found-green" /> Found green
          </span>
          <span>
            <span className="key-dot dot-neutral" /> Neutral
          </span>
          <span>
            <span className="key-dot dot-trap" /> Trap
          </span>
          <span>
            · Split card = Left ({nameOf(p1)}) / Right ({nameOf(p2)})
          </span>
        </div>

        {normalizeList(game.log).length > 0 && (
          <div className="trail-box">
            <div className="trail-heading">Board Log</div>
            <div className="compact-log">
              {normalizeList(game.log)
                .slice(-8)
                .map((line, i) => (
                  <div key={i} className="muted-tiny">
                    • {line}
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderExplodingCats = () => (
    <ExplodingCatsSpectator
      room={room}
      game={game}
      playerOrder={playerOrder}
      players={players}
      nameOf={nameOf}
    />
  );

  const renderCafeEscape = () => {
    const map = getEscapeMap(game.mapId);
    if (game.phase === 'setup') {
      return (
        <div className="spec-body">
          <div className="spec-summary-row">
            <span className="pill pill-warm">🗺 Choosing Escape Chapter…</span>
            <span className="pill pill-soft">Selected: {map.title}</span>
          </div>
        </div>
      );
    }

    const nameA = nameOf(game.roles?.roomA);
    const nameB = nameOf(game.roles?.roomB);
    const invA = normalizeList(game.inventory?.roomA);
    const invB = normalizeList(game.inventory?.roomB);
    const steps = [
      { label: '✨ Hidden Tools Found', done: Boolean(game.pickedA && game.pickedB) },
      { label: '⚡ Power / Grid', done: Boolean(game.powerOn) },
      {
        label:
          map.id === 'cafe'
            ? '⚖️ Bean Scale'
            : map.id === 'clockmaker'
            ? '⌚ 3 Pocket Watches'
            : '📺 CCTV Loop',
        done: Boolean(game.extraSolved),
      },
      { label: '🔓 Mechanism & Tool', done: Boolean(game.drawerUnlocked && game.grinderSolved) },
      { label: '🗝️ Safe Cracked', done: Boolean(game.safeUnlocked) },
      { label: '🕰️ Clock Chimed', done: Boolean(game.clockSolved) },
      { label: '🚪 Dual Exit Doors', done: Boolean(game.doorAUnlocked && game.doorBUnlocked) },
    ];
    const doneCount = steps.filter((s) => s.done).length;

    return (
      <div className="spec-body">
        <div className="spec-summary-row">
          <span className="pill pill-warm">
            {game.phase === 'escaped' ? '🎉 Escaped!' : `${map.title} · ${doneCount}/7 Solved`}
          </span>
          <span className="pill pill-soft">⇄ {game.hatchCount || 0} Transfers</span>
        </div>

        <div className="ec-seats-grid">
          <div className="ec-seat-card">
            <div className="ec-seat-top">
              <strong>{map.roomA.short}</strong>
              <span className="muted-tiny">{nameA}</span>
            </div>
            <div className="muted-tiny">
              Pocket:{' '}
              {invA.length === 0
                ? 'Empty'
                : invA.map((id) => `${map.items[id]?.icon || ''} ${map.items[id]?.name || id}`).join(', ')}
            </div>
          </div>
          <div className="ec-seat-card">
            <div className="ec-seat-top">
              <strong>{map.roomB.short}</strong>
              <span className="muted-tiny">{nameB}</span>
            </div>
            <div className="muted-tiny">
              Pocket:{' '}
              {invB.length === 0
                ? 'Empty'
                : invB.map((id) => `${map.items[id]?.icon || ''} ${map.items[id]?.name || id}`).join(', ')}
            </div>
          </div>
        </div>

        <div className="spec-card-box">
          <div className="muted-tiny" style={{ fontWeight: 700, marginBottom: 6 }}>
            Escape Checklist
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {steps.map((s) => (
              <span key={s.label} className={`pill ${s.done ? 'pill-success' : 'pill-soft'}`}>
                {s.done ? '✓ ' : ''}
                {s.label}
              </span>
            ))}
          </div>
        </div>

        {normalizeList(game.log).length > 0 && (
          <div className="spec-card-box">
            <div className="muted-tiny" style={{ fontWeight: 700, marginBottom: 4 }}>
              Discovery Log
            </div>
            <div className="compact-log">
              {normalizeList(game.log)
                .slice(-6)
                .map((line, i) => (
                  <div key={i} className="muted-tiny">
                    • {line}
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="card game-stage spectator-stage">
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="pill pill-warm">👁 Watching Live</span>
          <span className="calm-game-name">{title}</span>
          {game?.round ? <span className="pill pill-soft">Round {game.round}</span> : null}
        </div>
        <div className="stage-actions">
          {onToggleSpectator && (
            <button
              type="button"
              className={`btn btn-sm ${isVoluntarySpec ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onToggleSpectator(!isVoluntarySpec)}
              title={
                isVoluntarySpec
                  ? 'Queue yourself to take a seat when this match ends'
                  : 'Stay in Spectator mode even after this match ends'
              }
            >
              {isVoluntarySpec ? '🪑 Join Next Game' : '✓ Joining Next · Stay Spectator'}
            </button>
          )}
          {!onToggleSpectator && (
            <span className="muted-tiny">
              {isMatchOver
                ? 'Match ended — you’ll join automatically next game!'
                : 'Live table view'}
            </span>
          )}
        </div>
      </div>

      {game?.type === 'spectrum' && renderTasteScale()}
      {game?.type === 'liars-tavern' && renderLiarsCafe()}
      {game?.type === 'exploding-cats' && renderExplodingCats()}
      {game?.type === 'cafe-escape' && renderCafeEscape()}
      {game?.type === 'bluff-cards' && renderBluffCards()}
      {game?.type === 'taboo' && renderSecretWord()}
      {game?.type === 'word-duel' && renderWordDuel()}
      {game?.type === 'guess-who' && renderGuessWho()}
      {game?.type === 'word-grid' && renderWordGrid()}
      {game?.type === 'kuhhandel' && (
        <KuhhandelSpectator
          room={room}
          game={game}
          playerOrder={playerOrder}
          players={players}
          nameOf={nameOf}
        />
      )}
      {game?.type === 'dominoes' && (
        <DominoesSpectator
          game={game}
          playerOrder={playerOrder}
          players={players}
          nameOf={nameOf}
        />
      )}
    </section>
  );
}
