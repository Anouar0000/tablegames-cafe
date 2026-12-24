import React from 'react';
import { GAMES_CATALOG } from '../data/englishPacks';
import { BLUFF_CARDS, GUESS_WHO_BOARDS } from '../data/morePacks';
import { ExplodingCatCardArt, LiarsCardArt, MysteryCupArt } from './TabletopArt';
import { EC_CARD_META } from '../games/ExplodingCatsGame';
import { getEscapeMap } from '../data/escapeMaps';

function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((v) => v !== undefined && v !== null);
  return Object.values(val);
}

const CARD_SYMBOLS = {
  KING: { label: 'King', symbol: '♔' },
  QUEEN: { label: 'Queen', symbol: '♕' },
  ACE: { label: 'Ace', symbol: '⚜' },
  JOKER: { label: 'Wild Joker', symbol: '★' },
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

export function SpectatorStage({ room }) {
  const game = room.game;
  const gameMeta = GAMES_CATALOG.find((g) => g.id === room.activeGame);
  const title = gameMeta?.title || 'Live Match';
  const players = room.players || {};
  const playerOrder = room.playerOrder || [];
  const nameOf = (pid) => players[pid]?.name || 'Player';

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

  const renderLiarsCafe = () => {
    const elimList = normalizeList(game.eliminated);
    const tableMeta = CARD_SYMBOLS[game.tableCard] || CARD_SYMBOLS.KING;
    return (
      <div className="stack-md">
        <div className="goblets-grid">
          {playerOrder.map((pid) => {
            const elim = elimList.includes(pid);
            const gob = game.goblets?.[pid] || { taken: 0 };
            const cardsLeft = normalizeList(game.hands?.[pid]).length;
            const active = game.phase === 'playing' && game.turnUid === pid;
            return (
              <div
                key={pid}
                className={`goblet-seat ${elim ? 'is-eliminated' : ''} ${
                  active ? 'is-active-turn' : ''
                }`}
              >
                <div className="secret-word-top">
                  <strong>{nameOf(pid)}</strong>
                  {elim ? (
                    <span className="pill pill-danger">☠ Out</span>
                  ) : (
                    <span className="muted-tiny">
                      {cardsLeft} card{cardsLeft === 1 ? '' : 's'} · 1 in {Math.max(1, 6 - gob.taken)}
                    </span>
                  )}
                </div>
                <div className="goblet-rack">
                  {[0, 1, 2, 3, 4, 5].map((i) => {
                    const isSipped = i < gob.taken;
                    const isCursed = elim && i === gob.taken - 1;
                    const cupState = isCursed ? 'cursed' : isSipped ? 'safe' : 'full';
                    return (
                      <span
                        key={i}
                        className={`goblet-slot ${
                          isCursed ? 'is-poison' : isSipped ? 'is-safe-drunk' : 'is-full'
                        }`}
                      >
                        <MysteryCupArt state={cupState} size={24} />
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {game.phase === 'playing' && (
          <div className="tavern-pile-card">
            <div className="pile-table-emblem">{tableMeta.symbol}</div>
            <div className="pile-table-info">
              <div className="display-title pile-title">{tableMeta.label}’s Table</div>
              <p className="muted-text">
                {game.lastPlay ? (
                  <>
                    <strong>{nameOf(game.lastPlay.by)}</strong> placed{' '}
                    <strong>{game.lastPlay.count}</strong> face-down ({game.pileCount} in pile) ·
                    Turn: <strong>{nameOf(game.turnUid)}</strong>
                  </>
                ) : (
                  <>
                    <strong>{nameOf(game.turnUid)}</strong> opens the table…
                  </>
                )}
              </p>
            </div>
          </div>
        )}

        {(game.phase === 'drink' ||
          game.phase === 'survived' ||
          game.phase === 'eliminated_continue' ||
          game.phase === 'finished') &&
          game.callOutcome && (
            <div className="reveal-panel">
              <div className="clue-spotlight">
                <span
                  className={`pill ${game.callOutcome.wasLying ? 'pill-danger' : 'pill-success'}`}
                >
                  {game.callOutcome.wasLying ? 'CAUGHT BLUFFING!' : 'ALL HONEST CARDS!'}
                </span>
                <h3 className="display-title reveal-word">
                  {nameOf(game.callOutcome.accusedUid)}’s Cards Flipped:
                </h3>
              </div>

              <div className="flipped-cards-row">
                {normalizeList(game.callOutcome.cards).map((c, idx) => {
                  const meta = CARD_SYMBOLS[c] || CARD_SYMBOLS.KING;
                  const valid = c === game.tableCard || c === 'JOKER';
                  return (
                    <div
                      key={`${c}-${idx}`}
                      style={{ animationDelay: `${idx * 110}ms` }}
                      className={`liar-card is-flipped ${valid ? 'is-valid-flip' : 'is-lie-flip'}`}
                    >
                      <LiarsCardArt cardKey={c} />
                      <span className="liar-card-name">{meta.label}</span>
                      <span className={`pill ${valid ? 'pill-success' : 'pill-danger'}`}>
                        {valid ? 'Truth ✓' : 'LIE! ✕'}
                      </span>
                    </div>
                  );
                })}
              </div>

              {game.phase === 'drink' && (
                <p className="muted-text center-text">
                  Holding breath… waiting for <strong>{nameOf(game.callOutcome.penalizedUid)}</strong>{' '}
                  to sip a mystery cup…
                </p>
              )}
              {game.phase === 'survived' && game.drinkOutcome && (
                <div className="drink-prompt-box">
                  <span className="pill pill-success">🍯 Safe Honey Tea — Survived!</span>
                  <p className="muted-text">
                    <strong>{nameOf(game.drinkOutcome.drinkerUid)}</strong> survived Cup #
                    {game.drinkOutcome.drinksTaken} of 6!
                  </p>
                </div>
              )}
              {game.phase === 'eliminated_continue' && game.drinkOutcome && (
                <div className="drink-prompt-box">
                  <span className="pill pill-danger">☠️ Cursed Espresso!</span>
                  <p className="muted-text">
                    <strong>{nameOf(game.drinkOutcome.drinkerUid)}</strong> is out!
                  </p>
                </div>
              )}
              {game.phase === 'finished' && (
                <div className="summary-box">
                  <span className="pill pill-warm">👑 Last Survivor!</span>
                  <h3 className="display-title summary-score">
                    {nameOf(game.winnerId)} Wins the Café!
                  </h3>
                </div>
              )}
            </div>
          )}

        {normalizeList(game.log).length > 0 && (
          <div className="trail-box">
            <div className="trail-heading">Café Table Log</div>
            <div className="compact-log">
              {normalizeList(game.log).map((line, i) => (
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

  const renderBluffCards = () => {
    const deck = normalizeList(game.deck);
    const faceUpRemoved = normalizeList(game.faceUpRemoved);
    const elimSet = new Set(normalizeList(game.eliminatedInRound));
    const protSet = new Set(normalizeList(game.protectedUids));
    return (
      <div className="stack-md">
        <div className="role-banner">
          <span>
            <strong>Deck Remaining:</strong> {deck.length} card{deck.length === 1 ? '' : 's'}
          </span>
          {faceUpRemoved.length > 0 && (
            <span>
              <strong>Removed Face-Up:</strong>{' '}
              {faceUpRemoved.map((v) => `${bluffInfo(v).name} (${v})`).join(', ')}
            </span>
          )}
        </div>

        <div className="bluff-table">
          {playerOrder.map((pid) => {
            const isOut = elimSet.has(pid);
            const isShielded = protSet.has(pid);
            const isTurn = game.phase === 'playing' && game.turnUid === pid;
            const pDiscards = normalizeList(game.discards?.[pid]);
            return (
              <div
                key={pid}
                className={`bluff-seat ${isOut ? 'is-eliminated' : ''} ${
                  isTurn ? 'is-active-turn' : ''
                }`}
              >
                <div className="bluff-seat-head">
                  <strong>{nameOf(pid)}</strong>
                  <div className="sub-actions">
                    <span className="pill pill-warm">{game.scores?.[pid] || 0} ★</span>
                    {isOut && <span className="pill pill-danger">Out</span>}
                    {!isOut && isShielded && <span className="pill pill-success">Shielded</span>}
                    {isTurn && <span className="pill pill-accent">Turn</span>}
                  </div>
                </div>
                <div className="muted-tiny">
                  Discarded:{' '}
                  {pDiscards.length > 0
                    ? pDiscards.map((v) => `${bluffInfo(v).name}(${v})`).join(', ')
                    : 'None'}
                </div>
              </div>
            );
          })}
        </div>

        {(game.phase === 'round_end' || game.phase === 'finished') && (
          <div className="waiting-box">
            <span className="pill pill-warm">
              {game.phase === 'finished'
                ? `👑 ${nameOf(game.matchWinnerId)} Wins the Match!`
                : game.roundWinnerId === 'tie'
                ? 'Round Tied!'
                : `${nameOf(game.roundWinnerId)} Wins Round ${game.round}!`}
            </span>
            {game.roundReason && <p className="muted-text">{game.roundReason}</p>}
          </div>
        )}

        {normalizeList(game.log).length > 0 && (
          <div className="trail-box">
            <div className="trail-heading">Round Log</div>
            <div className="compact-log">
              {normalizeList(game.log).map((line, i) => (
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
    return (
      <div className="stack-md">
        {game.phase === 'setup' ? (
          <div className="waiting-box">
            <p className="muted-text">Players are picking their secret 5-letter English words…</p>
          </div>
        ) : (
          <div className="duel-split">
            {[p1, p2].filter(Boolean).map((pid, idx) => {
              const rows = normalizeList(game.guessesByPlayer?.[pid]);
              const act = room.activity?.[pid]?.text || '';
              const m = act.match(/\((\d)\/5\)/);
              const typedDots = m ? Number(m[1]) : 0;
              const oppId = idx === 0 ? p2 : p1;
              return (
                <div key={pid} className={`duel-board-col ${idx === 1 ? 'is-secondary' : ''}`}>
                  <div className="secret-word-top">
                    <div className="trail-heading">
                      {nameOf(pid)} cracking {nameOf(oppId)} ({rows.length}/6)
                    </div>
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
                    {game.phase === 'playing' && rows.length < 6 && (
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

  const renderGuessWho = () => {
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

    return (
      <div className="stack-md">
        <div className="role-banner">
          <span>
            <strong>Board:</strong> {boardTitle}
          </span>
          {game.phase !== 'setup' && game.phase !== 'finished' && (
            <span>
              <strong>Turn:</strong> {nameOf(game.turnUid)}
            </span>
          )}
        </div>

        {game.pendingQuestion && game.phase === 'answering' && (
          <div className="clue-spotlight">
            <span className="muted-tiny">{nameOf(game.pendingQuestion.askerUid)} asked</span>
            <div className="clue-spotlight-text">“{game.pendingQuestion.text}”</div>
          </div>
        )}

        {boardItems.length > 0 && game.phase !== 'finished' && (
          <div className="gw-board">
            {boardItems.map((item) => (
              <div key={item.id || item.word} className="gw-card">
                <span className="gw-card-word">{item.word}</span>
                {item.themeTag && <span className="muted-tiny">{item.themeTag}</span>}
              </div>
            ))}
          </div>
        )}

        {qaLog.length > 0 && (
          <div className="trail-box">
            <div className="trail-heading">Questions &amp; Answers</div>
            <div className="compact-log">
              {qaLog.map((item, i) => (
                <div key={i} className="history-row">
                  <span>
                    <strong>{nameOf(item.askerUid || item.asker)}:</strong>{' '}
                    {item.text || item.question}
                  </span>
                  <span className="pill pill-soft">{item.answer}</span>
                </div>
              ))}
            </div>
          </div>
        )}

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
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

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

  const renderExplodingCats = () => {
    const deck = normalizeList(game.deck);
    const discardPile = normalizeList(game.discardPile);
    const elimList = normalizeList(game.eliminated);
    const bombs = deck.filter((c) => c === 'BOMB').length;
    const risk = deck.length > 0 ? Math.round((bombs / deck.length) * 100) : 0;
    const topDiscard = discardPile[discardPile.length - 1] || null;
    return (
      <div className="stack-md">
        <div className="ec-seats-grid">
          {playerOrder.map((pid) => {
            const isOut = elimList.includes(pid);
            const isTurn = game.phase === 'playing' && game.turnUid === pid;
            const handLen = normalizeList(game.hands?.[pid]).length;
            return (
              <div
                key={pid}
                className={`ec-seat-card ${isOut ? 'is-eliminated' : ''} ${
                  isTurn ? 'is-active-turn' : ''
                }`}
              >
                <div className="ec-seat-top">
                  <strong>{nameOf(pid)}</strong>
                  {isOut ? (
                    <span className="pill pill-danger">💥 Out</span>
                  ) : isTurn ? (
                    <span className="pill pill-warm">
                      {(game.turnsRemaining || 1) > 1 ? `${game.turnsRemaining}× Turn` : 'Turn'}
                    </span>
                  ) : null}
                </div>
                <span className="muted-tiny">
                  {isOut ? 'Exploded' : `${handLen} card${handLen === 1 ? '' : 's'}`}
                </span>
              </div>
            );
          })}
        </div>

        {game.phase === 'nope_window' && game.pendingAction && (
          <div
            className={`ec-nope-banner ${
              (game.pendingAction.nopeCount || 0) % 2 === 1 ? 'is-cancelled' : ''
            }`}
          >
            <span className="pill pill-warm">
              {game.pendingAction.nopeCount === 0
                ? '⏳ Chance to NOPE!'
                : (game.pendingAction.nopeCount || 0) % 2 === 1
                ? `🚫 NOPED ×${game.pendingAction.nopeCount}!`
                : `✅ YUP! (Noped ×${game.pendingAction.nopeCount})`}
            </span>
            <div className="display-title">
              <strong>{nameOf(game.pendingAction.by)}</strong> played{' '}
              <strong>
                {EC_CARD_META[game.pendingAction.cardType]?.name || game.pendingAction.cardType}
              </strong>
            </div>
          </div>
        )}

        <div className="ec-table-center">
          <div className="ec-deck-box">
            <div className="pile-deck-stack" aria-hidden="true">
              <span className="pile-stack-layer is-back" />
              <ExplodingCatCardArt type="BACK" />
              <span className="pile-count-badge">{deck.length}</span>
            </div>
            <div className="ec-deck-info">
              <div className="display-title pile-title">Draw Deck ({deck.length})</div>
              <p className="muted-tiny">
                {bombs} Exploding Cat{bombs === 1 ? '' : 's'} · <strong>{risk}%</strong> danger
              </p>
            </div>
          </div>
          <div className="ec-discard-box">
            <span className="muted-tiny">Last Played</span>
            {topDiscard ? (
              <div className="ec-discard-preview">
                <ExplodingCatCardArt type={topDiscard} />
                <strong>{EC_CARD_META[topDiscard]?.name || topDiscard}</strong>
              </div>
            ) : (
              <span className="muted-tiny">None yet</span>
            )}
          </div>
        </div>

        {game.phase === 'finished' && (
          <div className="summary-box">
            <span className="pill pill-warm">👑 Last Cat Standing!</span>
            <h3 className="display-title summary-score">{nameOf(game.winnerId)} Wins!</h3>
          </div>
        )}

        {normalizeList(game.log).length > 0 && (
          <div className="trail-box">
            <div className="trail-heading">Table Log</div>
            <div className="compact-log">
              {normalizeList(game.log).map((line, i) => (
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
      { label: '⚡ Power / Relays', done: Boolean(game.powerOn) },
      { label: '🔓 Symbol Lock & Tool', done: Boolean(game.drawerUnlocked && game.grinderSolved) },
      { label: '🗝️ Safe Cracked', done: Boolean(game.safeUnlocked) },
      { label: '🕰️ Clock Chimed', done: Boolean(game.clockSolved) },
      { label: '🚪 Dual Exit Doors', done: Boolean(game.doorAUnlocked && game.doorBUnlocked) },
    ];
    const doneCount = steps.filter((s) => s.done).length;

    return (
      <div className="spec-body">
        <div className="spec-summary-row">
          <span className="pill pill-warm">
            {game.phase === 'escaped' ? '🎉 Escaped!' : `${map.title} · ${doneCount}/5 Solved`}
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
        <span className="muted-tiny">
          {isMatchOver
            ? 'Match ended — you’ll join automatically next game!'
            : 'Spoiler-free · Auto-joins next game'}
        </span>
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
    </section>
  );
}
