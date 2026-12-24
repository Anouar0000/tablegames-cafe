import React, { useEffect, useMemo, useState } from 'react';
import { ALL_TABOO_WORDS } from '../data/englishPacks';
import { pickFreshOne } from '../lib/freshPicker';
import {
  loadPlayerSecret,
  mergeWordsIntoWordbook,
  promoteSpectators,
  savePlayerSecret,
  updateRoomPublic,
} from '../lib/roomStore';

const MAX_CLUES = 4;

function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((v) => v !== undefined && v !== null);
  return Object.values(val);
}

export function createInitialTabooState(playerOrder, difficulty) {
  const isParty = playerOrder.length > 2;
  const totalRounds = isParty ? playerOrder.length * 2 : 6;
  const scores = {};
  for (const pid of playerOrder) scores[pid] = 0;

  return {
    type: 'taboo',
    difficulty,
    isParty,
    round: 1,
    totalRounds,
    score: 0,
    scores,
    explainerIdx: 0,
    explainerId: playerOrder[0],
    phase: 'preparing',
    category: '',
    clues: [],
    guesses: [],
    pendingGuess: null, // { by, name, text }
    revealedCard: null,
    roundWinnerId: null,
    roundWon: false,
    roundPoints: 0,
    usedIds: [],
    history: [],
  };
}

function normalizeAnswer(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isCorrectGuess(guess, targetWord) {
  const g = normalizeAnswer(guess);
  const t = normalizeAnswer(targetWord);
  if (!g || !t) return false;
  if (g === t) return true;
  if (g === `${t}s` || g === `${t}es` || `${g}s` === t) return true;
  return false;
}

function findForbiddenViolations(draft, card) {
  if (!draft || !card) return [];
  const wordsInDraft = normalizeAnswer(draft).split(' ').filter(Boolean);
  const banned = [card.word, ...(card.forbidden || [])];
  const hits = [];

  for (const ban of banned) {
    const cleanBan = normalizeAnswer(ban);
    if (!cleanBan) continue;
    const hit = wordsInDraft.some(
      (token) =>
        token === cleanBan ||
        (cleanBan.length >= 4 && token.startsWith(cleanBan)) ||
        (token.length >= 4 && cleanBan.startsWith(token))
    );
    if (hit) hits.push(ban);
  }
  return hits;
}

export function SecretWordGame({ room, uid, onExitToLobby, onActivity }) {
  const game = room.game;
  const [secretCard, setSecretCard] = useState(null);
  const [clueDraft, setClueDraft] = useState('');
  const [guessDraft, setGuessDraft] = useState('');
  const [showRules, setShowRules] = useState(false);

  const playerOrder = room.playerOrder;
  const isParty = Boolean(game.isParty || playerOrder.length > 2);
  const isExplainer = game.explainerId === uid;
  const explainerName = room.players[game.explainerId]?.name || 'Player 1';
  const myName = room.players[uid]?.name || 'You';
  const guesserUids = playerOrder.filter((pid) => pid !== game.explainerId);

  const clues = normalizeList(game.clues);
  const guesses = normalizeList(game.guesses);
  const usedIds = normalizeList(game.usedIds);
  const history = normalizeList(game.history);

  const guessesOnLatestClue = guesses.filter((g) => g.afterClue === clues.length);
  const iAlreadyGuessedThisClue = guessesOnLatestClue.some((g) => g.by === uid);

  useEffect(() => {
    if (!onActivity) return;
    if (game.phase === 'explaining') {
      onActivity(isExplainer ? `Writing Clue #${clues.length + 1}…` : `Waiting for ${explainerName}’s clue`);
    } else if (game.phase === 'guessing') {
      onActivity(
        isExplainer
          ? 'Watching players guess…'
          : iAlreadyGuessedThisClue
          ? 'Waiting for next clue'
          : 'Guessing the secret word…'
      );
    } else if (game.phase === 'reveal') {
      onActivity('Word revealed!');
    } else if (game.phase === 'finished') {
      onActivity('Viewing scores');
    }
  }, [onActivity, game.phase, isExplainer, clues.length, explainerName, iAlreadyGuessedThisClue]);

  // Restore secret card if Explainer refreshed
  useEffect(() => {
    let active = true;
    if (!isExplainer) {
      setSecretCard(null);
      return;
    }
    loadPlayerSecret(room.code, uid).then((saved) => {
      if (!active) return;
      if (saved && saved.game === 'taboo' && saved.round === game.round) {
        setSecretCard(saved.card);
      } else {
        setSecretCard(null);
      }
    });
    return () => {
      active = false;
    };
  }, [room.code, uid, isExplainer, game.round]);

  // Step 1: Explainer draws a secret word card
  useEffect(() => {
    if (game.phase !== 'preparing' || !isExplainer) return;

    let cancelled = false;
    (async () => {
      const card = pickFreshOne(ALL_TABOO_WORDS, (c) => c.id, 'secret_words', usedIds);
      await savePlayerSecret(room.code, uid, { game: 'taboo', round: game.round, card });
      if (cancelled) return;
      setSecretCard(card);
      setClueDraft('');

      await updateRoomPublic(room.code, (current) => {
        if (!current?.game || current.game.phase !== 'preparing' || current.game.round !== game.round) {
          return current;
        }
        return {
          ...current,
          game: {
            ...current.game,
            phase: 'explaining',
            category: card.category,
            clues: [],
            guesses: [],
            pendingGuess: null,
            revealedCard: null,
            roundWinnerId: null,
            roundWon: false,
            roundPoints: 0,
            usedIds: [...normalizeList(current.game.usedIds), card.id],
          },
        };
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [game.phase, game.round, isExplainer, room.code, uid]);

  // Step 2: Explainer checks incoming guess or forfeit
  const resolvePendingAction = async () => {
    let card = secretCard;
    if (!card) {
      const saved = await loadPlayerSecret(room.code, uid);
      card = saved?.card || null;
    }
    if (!card) return;

    if (game.phase === 'forfeiting') {
      await updateRoomPublic(room.code, (current) => {
        if (!current?.game || current.game.phase !== 'forfeiting' || current.game.round !== game.round) {
          return current;
        }
        return {
          ...current,
          wordbook: mergeWordsIntoWordbook(current.wordbook, [
            { word: card.word, def: card.def, example: card.example, level: card.level || 'English' },
          ]),
          game: {
            ...current.game,
            phase: 'reveal',
            revealedCard: card,
            roundWinnerId: null,
            roundWon: false,
            roundPoints: 0,
            history: [
              ...normalizeList(current.game.history),
              {
                round: current.game.round,
                word: card.word,
                cluesUsed: normalizeList(current.game.clues).length,
                won: false,
                winnerName: '',
                points: 0,
              },
            ],
          },
        };
      });
      return;
    }

    if (game.phase === 'checking' && game.pendingGuess) {
      const pg =
        typeof game.pendingGuess === 'string'
          ? { by: guesserUids[0], name: room.players[guesserUids[0]]?.name || 'Guesser', text: game.pendingGuess }
          : game.pendingGuess;
      const matched = isCorrectGuess(pg.text, card.word);
      const cluesUsed = clues.length;
      const earned = matched ? Math.max(1, MAX_CLUES + 1 - cluesUsed) : 0;

      await updateRoomPublic(room.code, (current) => {
        if (!current?.game || current.game.phase !== 'checking' || current.game.round !== game.round) {
          return current;
        }
        const nextGuesses = [
          ...normalizeList(current.game.guesses),
          { by: pg.by, name: pg.name, text: pg.text, correct: matched, afterClue: cluesUsed },
        ];
        const allGuessers = current.playerOrder.filter((p) => p !== current.game.explainerId);
        const guessedThisClue = new Set(
          nextGuesses.filter((g) => g.afterClue === cluesUsed).map((g) => g.by)
        );
        const everyoneTriedThisClue = allGuessers.every((pid) => guessedThisClue.has(pid));
        const outOfClues = !matched && cluesUsed >= MAX_CLUES && everyoneTriedThisClue;

        if (matched || outOfClues) {
          const nextScores = { ...(current.game.scores || {}) };
          if (matched && current.game.isParty) {
            nextScores[pg.by] = (nextScores[pg.by] || 0) + earned;
            nextScores[current.game.explainerId] =
              (nextScores[current.game.explainerId] || 0) + 2;
          }
          return {
            ...current,
            wordbook: mergeWordsIntoWordbook(current.wordbook, [
              { word: card.word, def: card.def, example: card.example, level: card.level || 'English' },
            ]),
            game: {
              ...current.game,
              phase: 'reveal',
              guesses: nextGuesses,
              pendingGuess: null,
              revealedCard: card,
              roundWinnerId: matched ? pg.by : null,
              roundWon: matched,
              roundPoints: earned,
              score: current.game.score + earned,
              scores: nextScores,
              history: [
                ...normalizeList(current.game.history),
                {
                  round: current.game.round,
                  word: card.word,
                  cluesUsed,
                  won: matched,
                  winnerName: matched ? pg.name : '',
                  points: earned,
                },
              ],
            },
          };
        }

        return {
          ...current,
          game: {
            ...current.game,
            phase: everyoneTriedThisClue ? 'explaining' : 'guessing',
            guesses: nextGuesses,
            pendingGuess: null,
          },
        };
      });
    }
  };

  useEffect(() => {
    if (isExplainer && (game.phase === 'checking' || game.phase === 'forfeiting')) {
      resolvePendingAction();
    }
  }, [game.phase, isExplainer, game.round, secretCard]);

  const violations = useMemo(
    () => findForbiddenViolations(clueDraft, secretCard),
    [clueDraft, secretCard]
  );

  const handleSendClue = async (e) => {
    e.preventDefault();
    const clean = clueDraft.trim().slice(0, 120);
    if (!clean || violations.length > 0) return;
    setClueDraft('');
    await updateRoomPublic(room.code, (current) => ({
      ...current,
      game: {
        ...current.game,
        clues: [...normalizeList(current.game.clues), clean],
        phase: 'guessing',
      },
    }));
  };

  const handleSubmitGuess = async (e) => {
    e.preventDefault();
    const clean = guessDraft.trim().slice(0, 40);
    if (!clean || iAlreadyGuessedThisClue) return;
    setGuessDraft('');
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'guessing') return current;
      return {
        ...current,
        game: {
          ...current.game,
          pendingGuess: { by: uid, name: myName, text: clean },
          phase: 'checking',
        },
      };
    });
  };

  const handleAskAnotherClue = async () => {
    await updateRoomPublic(room.code, (current) => ({
      ...current,
      game: {
        ...current.game,
        phase: 'explaining',
      },
    }));
  };

  const handleGiveUp = async () => {
    await updateRoomPublic(room.code, (current) => ({
      ...current,
      game: {
        ...current.game,
        phase: 'forfeiting',
      },
    }));
  };

  const handleNextRound = async () => {
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game) return current;
      if (current.game.round >= current.game.totalRounds) {
        return {
          ...current,
          game: { ...current.game, phase: 'finished' },
        };
      }
      const nextIdx = ((current.game.explainerIdx || 0) + 1) % current.playerOrder.length;
      return {
        ...current,
        game: {
          ...current.game,
          round: current.game.round + 1,
          explainerIdx: nextIdx,
          explainerId: current.playerOrder[nextIdx],
          phase: 'preparing',
          category: '',
          clues: [],
          guesses: [],
          pendingGuess: null,
          revealedCard: null,
          roundWinnerId: null,
          roundWon: false,
          roundPoints: 0,
        },
      };
    });
  };

  const handlePlayAgain = async () => {
    await updateRoomPublic(room.code, (current) => {
      const promoted = promoteSpectators(current);
      return {
        ...promoted,
        game: createInitialTabooState(promoted.playerOrder, promoted.difficulty),
      };
    });
  };

  const maxScore = game.totalRounds * MAX_CLUES;
  const potentialPts = Math.max(1, MAX_CLUES + 1 - Math.max(1, clues.length));

  return (
    <section className="card game-stage">
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="calm-game-name">Secret Word</span>
          <span className="pill pill-soft">
            Round {Math.min(game.round, game.totalRounds)} / {game.totalRounds}
          </span>
          {!isParty && <span className="pill pill-warm">Team Score: {game.score}</span>}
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

      {isParty && (
        <div className="role-banner">
          {playerOrder.map((pid) => (
            <span key={pid}>
              <strong>{room.players[pid]?.name}:</strong> {game.scores?.[pid] || 0} pts
            </span>
          ))}
        </div>
      )}

      {showRules && (
        <div className="rules-box">
          <strong>Quick Rules ({isParty ? '3–4P Race' : '2P Co-op'}):</strong> The Explainer gets a
          secret English word and 3 forbidden words. Write up to 4 English clues without using any
          forbidden word.{' '}
          {isParty
            ? 'All other players race to guess it first (+4/+3/+2/+1 pts, and the Explainer gets +2!).'
            : 'Guessing on Clue 1 earns 4 pts, Clue 2 = 3 pts, Clue 3 = 2 pts, Clue 4 = 1 pt.'}
        </div>
      )}

      {game.phase === 'finished' ? (
        <div className="summary-box">
          <span className="pill pill-warm">Match Complete</span>
          {!isParty ? (
            <h3 className="display-title summary-score">
              {game.score} / {maxScore} pts
            </h3>
          ) : (
            <div className="history-list">
              {[...playerOrder]
                .sort((a, b) => (game.scores?.[b] || 0) - (game.scores?.[a] || 0))
                .map((pid, idx) => (
                  <div key={pid} className="history-row">
                    <strong>
                      #{idx + 1} {room.players[pid]?.name}
                    </strong>
                    <span className="pill pill-warm">{game.scores?.[pid] || 0} pts</span>
                  </div>
                ))}
            </div>
          )}

          <div className="history-list">
            {history.map((item) => (
              <div key={item.round} className="history-row">
                <div>
                  <div className="history-pair">
                    <strong>R{item.round}:</strong> {item.word}
                  </div>
                  <div className="muted-tiny">
                    {item.won
                      ? `${item.winnerName ? `${item.winnerName} guessed` : 'Guessed'} in ${
                          item.cluesUsed
                        } clue${item.cluesUsed === 1 ? '' : 's'}`
                      : 'Revealed after clues'}
                  </div>
                </div>
                <span className={`pill ${item.won ? 'pill-success' : 'pill-soft'}`}>
                  +{item.points}
                </span>
              </div>
            ))}
          </div>

          <div className="summary-actions">
            <button type="button" className="btn btn-primary" onClick={handlePlayAgain}>
              Play Again
            </button>
            <button type="button" className="btn btn-secondary" onClick={onExitToLobby}>
              Café Lounge
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="role-banner">
            <span>
              <strong>Explainer:</strong> {explainerName} {isExplainer ? '(You)' : ''}
            </span>
            <span>
              <strong>Guessers:</strong>{' '}
              {guesserUids.map((pid) => room.players[pid]?.name).join(', ')}
            </span>
          </div>

          {game.phase === 'preparing' ? (
            <div className="waiting-box">
              <p>Drawing a secret English word…</p>
            </div>
          ) : (
            <>
              {isExplainer && secretCard && game.phase !== 'reveal' && (
                <div className="secret-word-card">
                  <div className="secret-word-top">
                    <span className="pill pill-soft">{secretCard.category}</span>
                    <span className="muted-tiny">
                      Clues used: {clues.length} / {MAX_CLUES} · Worth {potentialPts} pts
                    </span>
                  </div>
                  <h3 className="display-title secret-word-title">{secretCard.word}</h3>
                  <p className="secret-word-def">{secretCard.def}</p>
                  <div className="forbidden-row">
                    <span className="muted-tiny">Do NOT use:</span>
                    {secretCard.forbidden.map((word) => (
                      <span key={word} className="pill pill-danger">
                        ✕ {word}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {!isExplainer && game.phase !== 'reveal' && (
                <div className="guesser-header-card">
                  <span className="pill pill-soft">Category: {game.category}</span>
                  <span className="muted-tiny">
                    Clue {Math.min(clues.length, MAX_CLUES)} of {MAX_CLUES} · Worth{' '}
                    {potentialPts} pts
                  </span>
                </div>
              )}

              {(clues.length > 0 || guesses.length > 0) && (
                <div className="trail-box">
                  <div className="trail-heading">Clues &amp; Guesses</div>
                  <ol className="clue-list">
                    {clues.map((clue, idx) => {
                      const guessesAfter = guesses.filter((g) => g.afterClue === idx + 1);
                      return (
                        <li key={idx} className="clue-item">
                          <div className="clue-line">
                            <span className="clue-num">Clue {idx + 1}</span>
                            <span className="clue-text">“{clue}”</span>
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
              )}

              {game.phase === 'explaining' && isExplainer && (
                <form className="action-panel" onSubmit={handleSendClue}>
                  <p className="action-prompt">
                    Write Clue #{clues.length + 1} in English (avoid the secret &amp; forbidden
                    words):
                  </p>
                  <div className="inline-form">
                    <input
                      type="text"
                      className={`input ${violations.length > 0 ? 'input-error' : ''}`}
                      placeholder="Describe it in a simple sentence or phrase..."
                      value={clueDraft}
                      maxLength={120}
                      onChange={(e) => setClueDraft(e.target.value)}
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={!clueDraft.trim() || violations.length > 0}
                    >
                      Send Clue
                    </button>
                  </div>
                  {violations.length > 0 && (
                    <p className="error-text">
                      Careful! Your clue uses a forbidden word:{' '}
                      <strong>{violations.join(', ')}</strong>
                    </p>
                  )}
                </form>
              )}

              {game.phase === 'explaining' && !isExplainer && (
                <div className="waiting-box">
                  <p>
                    Waiting for <strong>{explainerName}</strong> to write Clue #
                    {clues.length + 1}…
                  </p>
                </div>
              )}

              {game.phase === 'guessing' && !isExplainer && (
                iAlreadyGuessedThisClue ? (
                  <div className="waiting-box">
                    <p className="muted-text">
                      Waiting for the other guessers or {explainerName}’s next clue…
                    </p>
                  </div>
                ) : (
                  <form className="action-panel" onSubmit={handleSubmitGuess}>
                    <p className="action-prompt">
                      What English word is {explainerName} describing?
                    </p>
                    <div className="inline-form">
                      <input
                        type="text"
                        className="input"
                        placeholder="Type one word..."
                        value={guessDraft}
                        maxLength={40}
                        onChange={(e) => setGuessDraft(e.target.value)}
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={!guessDraft.trim()}
                      >
                        Guess
                      </button>
                    </div>
                    <div className="sub-actions">
                      {clues.length < MAX_CLUES && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={handleAskAnotherClue}
                        >
                          Ask for another clue ({MAX_CLUES - clues.length} left)
                        </button>
                      )}
                      <button type="button" className="btn btn-ghost btn-sm" onClick={handleGiveUp}>
                        Stuck — Reveal Word
                      </button>
                    </div>
                  </form>
                )
              )}

              {game.phase === 'guessing' && isExplainer && (
                <div className="waiting-box">
                  <p>Waiting for guessers to answer Clue #{clues.length}…</p>
                  {clues.length < MAX_CLUES && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleAskAnotherClue}
                    >
                      Give Next Clue Now
                    </button>
                  )}
                </div>
              )}

              {(game.phase === 'checking' || game.phase === 'forfeiting') && (
                <div className="waiting-box">
                  <p>Checking answer…</p>
                  {isExplainer && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={resolvePendingAction}
                    >
                      Continue
                    </button>
                  )}
                </div>
              )}

              {game.phase === 'reveal' && game.revealedCard && (
                <div className="reveal-panel">
                  <div className="clue-spotlight">
                    <span className={`pill ${game.roundWon ? 'pill-success' : 'pill-soft'}`}>
                      {game.roundWon
                        ? `${
                            game.roundWinnerId
                              ? `${room.players[game.roundWinnerId]?.name} got it! `
                              : 'Correct! '
                          }+${game.roundPoints} pts`
                        : 'Word Revealed'}
                    </span>
                    <h3 className="display-title reveal-word">{game.revealedCard.word}</h3>
                    <p className="word-def">{game.revealedCard.def}</p>
                    <blockquote className="word-example">
                      “{game.revealedCard.example}”
                    </blockquote>
                  </div>
                  <button type="button" className="btn btn-primary" onClick={handleNextRound}>
                    {game.round >= game.totalRounds
                      ? 'See Final Score'
                      : 'Next Round (Rotate Explainer)'}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
