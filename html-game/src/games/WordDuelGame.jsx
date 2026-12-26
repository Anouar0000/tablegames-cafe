import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ALL_FIVE_LETTER_WORDS } from '../data/morePacks';
import { pickFreshOne } from '../lib/freshPicker';
import { lookupEnglishWord } from '../lib/dictionaryLookup';
import {
  loadPlayerSecret,
  mergeWordsIntoWordbook,
  savePlayerSecret,
  updateRoomPublic,
} from '../lib/roomStore';

const ALPHABET_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
const MAX_GUESSES = 8;

async function safeLookupWord(word, timeoutMs = 2200) {
  try {
    return await Promise.race([
      lookupEnglishWord(word).catch(() => null),
      new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
  } catch {
    return null;
  }
}

let cachedValidWordSet = null;
async function getValidWordSet() {
  if (cachedValidWordSet) return cachedValidWordSet;
  const mod = await import('../data/validFiveLetterWords');
  const set = new Set(mod.VALID_FIVE_LETTER_SET);
  for (const item of ALL_FIVE_LETTER_WORDS) {
    if (item?.word) set.add(item.word.toUpperCase());
  }
  cachedValidWordSet = set;
  return set;
}

export function createInitialWordDuelState(playerOrder, difficulty) {
  const p1 = playerOrder[0];
  const p2 = playerOrder[1] || p1;
  return {
    type: 'word-duel',
    matchId: 'wd-' + Date.now(),
    difficulty,
    phase: 'setup',
    ready: {},
    guessesByPlayer: {
      [p1]: [],
      [p2]: [],
    },
    pendingByPlayer: {
      [p1]: null,
      [p2]: null,
    },
    exhausted: {},
    revealedSecrets: {},
    winnerId: null,
    isDraw: false,
  };
}

function evaluateGuess(guessRaw, targetRaw) {
  const guess = guessRaw.toUpperCase().split('');
  const target = targetRaw.toUpperCase().split('');
  const result = ['absent', 'absent', 'absent', 'absent', 'absent'];
  const remaining = {};

  for (let i = 0; i < 5; i += 1) {
    if (guess[i] === target[i]) {
      result[i] = 'correct';
    } else {
      remaining[target[i]] = (remaining[target[i]] || 0) + 1;
    }
  }

  for (let i = 0; i < 5; i += 1) {
    if (result[i] === 'correct') continue;
    const ch = guess[i];
    if (remaining[ch] > 0) {
      result[i] = 'present';
      remaining[ch] -= 1;
    }
  }
  return result;
}

function pickRandomFiveLetter(excludeWord = '') {
  return pickFreshOne(
    ALL_FIVE_LETTER_WORDS,
    (item) => item.word,
    'word_duel_5',
    excludeWord ? [excludeWord] : []
  );
}

function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  return Object.values(val);
}

export function WordDuelGame({ room, uid, onExitToLobby, onActivity }) {
  const game = room.game;
  const [suggested, setSuggested] = useState(() => pickRandomFiveLetter());
  const [customWord, setCustomWord] = useState('');
  const [setupError, setSetupError] = useState('');
  const [mySecret, setMySecret] = useState(null);
  const [guessDraft, setGuessDraft] = useState('');
  const [guessError, setGuessError] = useState('');
  const [showRules, setShowRules] = useState(false);
  const [pendingStalled, setPendingStalled] = useState(false);
  const evaluatingRef = useRef(false);
  const revealingRef = useRef(false);

  // Pre-warm lazy 12,653-word English dictionary as soon as Word Duel opens
  useEffect(() => {
    getValidWordSet().catch(() => {});
  }, []);

  const opponentId = room.playerOrder.find((id) => id !== uid) || uid;
  const myName = room.players[uid]?.name || 'You';
  const oppName = room.players[opponentId]?.name || 'Friend';

  const myGuesses = normalizeList(game.guessesByPlayer?.[uid]);
  const oppGuesses = normalizeList(game.guessesByPlayer?.[opponentId]);
  const isMyReady = Boolean(game.ready?.[uid]);
  const isOppReady = Boolean(game.ready?.[opponentId]);
  const myPending = game.pendingByPlayer?.[uid] || null;
  const oppPending = game.pendingByPlayer?.[opponentId] || null;
  const amIOut = myGuesses.length >= MAX_GUESSES || Boolean(game.exhausted?.[uid]);
  const canIGuess = game.phase === 'playing' && !myPending && !amIOut;

  // Reset local inputs on new match
  useEffect(() => {
    setSuggested(pickRandomFiveLetter());
    setCustomWord('');
    setSetupError('');
    setGuessDraft('');
    setGuessError('');
  }, [game.matchId]);

  // Restore secret on refresh
  useEffect(() => {
    let active = true;
    loadPlayerSecret(room.code, uid).then((saved) => {
      if (!active) return;
      if (saved && saved.game === 'word-duel' && saved.matchId === game.matchId) {
        setMySecret(saved);
      } else {
        setMySecret(null);
      }
    });
    return () => {
      active = false;
    };
  }, [room.code, uid, game.matchId]);

  // Broadcast live non-spoiler racing activity to the side-by-side seats
  useEffect(() => {
    if (!onActivity) return;
    if (game.phase === 'setup') {
      onActivity(isMyReady ? 'Secret word sealed ✓' : 'Choosing 5-letter word…');
      return;
    }
    if (game.phase === 'playing') {
      if (amIOut) {
        onActivity('Out of guesses — watching…');
      } else if (myPending) {
        onActivity(`Checking guess #${myGuesses.length + 1}…`);
      } else if (guessDraft.length > 0) {
        onActivity(`Typing guess #${myGuesses.length + 1} (${guessDraft.length}/5)…`);
      } else {
        onActivity(`Thinking on guess #${myGuesses.length + 1}…`);
      }
      return;
    }
    if (game.phase === 'finished') {
      onActivity(game.winnerId === uid ? 'Won the duel!' : 'Duel complete');
    }
  }, [
    onActivity,
    game.phase,
    isMyReady,
    amIOut,
    myPending,
    myGuesses.length,
    guessDraft.length,
    game.winnerId,
    uid,
  ]);

  // Automatically evaluate opponent's incoming guess against MY secret word (with retry + timeout safety!)
  const handleEvaluateOpponent = async () => {
    if (game.phase !== 'playing' || !oppPending || evaluatingRef.current) return;
    evaluatingRef.current = true;
    try {
      let secret = mySecret;
      if (!secret || secret.matchId !== game.matchId) {
        secret = await loadPlayerSecret(room.code, uid);
        if (secret && secret.matchId === game.matchId) {
          setMySecret(secret);
        }
      }
      if (!secret?.word) return;

      const guessWord = oppPending;
      const statuses = evaluateGuess(guessWord, secret.word);
      const solved = statuses.every((s) => s === 'correct');
      const prevCount = normalizeList(game.guessesByPlayer?.[opponentId]).length + 1;
      const willFinish = solved || (prevCount >= MAX_GUESSES && amIOut);

      let revealedEntry = {
        word: secret.word,
        def: secret.def || '',
        example: secret.example || '',
        level: secret.level || 'English',
      };
      if (willFinish && !revealedEntry.def) {
        const fetched = await safeLookupWord(secret.word);
        revealedEntry = {
          ...revealedEntry,
          def: fetched?.def || 'Custom 5-letter word chosen for this duel.',
          example: fetched?.example || '',
        };
      }

      await updateRoomPublic(room.code, (current) => {
        if (!current?.game || current.game.phase !== 'playing') return current;
        if (current.game.pendingByPlayer?.[opponentId] !== guessWord) return current;

        const prevGuesses = normalizeList(current.game.guessesByPlayer?.[opponentId]);
        const nextList = [...prevGuesses, { word: guessWord, statuses }];
        const nextGuessesObj = {
          ...(current.game.guessesByPlayer || {}),
          [opponentId]: nextList,
        };
        const nextPendingObj = {
          ...(current.game.pendingByPlayer || {}),
          [opponentId]: null,
        };
        const nextExhausted = {
          ...(current.game.exhausted || {}),
          ...(!solved && nextList.length >= MAX_GUESSES ? { [opponentId]: true } : {}),
        };

        const bothExhausted = current.playerOrder.every((pid) => Boolean(nextExhausted[pid]));
        const finishNow = solved || bothExhausted;

        return {
          ...current,
          game: {
            ...current.game,
            phase: finishNow ? 'revealing' : 'playing',
            guessesByPlayer: nextGuessesObj,
            pendingByPlayer: nextPendingObj,
            exhausted: nextExhausted,
            winnerId: solved ? opponentId : null,
            isDraw: !solved && bothExhausted,
            revealedSecrets: finishNow
              ? {
                  ...(current.game.revealedSecrets || {}),
                  [uid]: revealedEntry,
                }
              : current.game.revealedSecrets || {},
          },
        };
      });
    } catch {
      // Retry loop below will automatically recover on transient network/transaction hiccups
    } finally {
      evaluatingRef.current = false;
    }
  };

  // Run evaluation immediately AND auto-retry every 1.4s + on tab focus if oppPending hasn't cleared
  useEffect(() => {
    if (game.phase !== 'playing' || !oppPending) return undefined;
    handleEvaluateOpponent();
    const timer = setInterval(() => {
      handleEvaluateOpponent();
    }, 1400);
    const onWake = () => {
      if (document.visibilityState === 'visible') handleEvaluateOpponent();
    };
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('focus', onWake);
    };
  }, [game.phase, oppPending, mySecret, room.code, game.matchId, opponentId]);

  // Show a non-blocking Retry escape button if my own guess ever waits > 3.5s
  useEffect(() => {
    if (!myPending || game.phase !== 'playing') {
      setPendingStalled(false);
      return undefined;
    }
    const id = setTimeout(() => setPendingStalled(true), 3500);
    return () => clearTimeout(id);
  }, [myPending, game.phase]);

  const handleCancelStalledPending = async () => {
    const wordToRestore = myPending || '';
    setPendingStalled(false);
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'playing') return current;
      return {
        ...current,
        game: {
          ...current.game,
          pendingByPlayer: {
            ...(current.game.pendingByPlayer || {}),
            [uid]: null,
          },
        },
      };
    });
    if (wordToRestore) setGuessDraft(wordToRestore);
  };

  // Publish both secret words on reveal & save to Wordbook (with retry + timeout safety)
  useEffect(() => {
    if (game.phase !== 'revealing' || game.revealedSecrets?.[uid]) return undefined;

    const runReveal = async () => {
      if (revealingRef.current) return;
      revealingRef.current = true;
      try {
        let secret = mySecret;
        if (!secret || secret.matchId !== game.matchId) {
          secret = await loadPlayerSecret(room.code, uid);
        }
        if (!secret?.word) return;

        let entryDef = secret.def || '';
        let entryExample = secret.example || '';
        if (!entryDef) {
          const fetched = await safeLookupWord(secret.word);
          entryDef = fetched?.def || 'Custom 5-letter word chosen for this duel.';
          entryExample = fetched?.example || '';
        }

        await updateRoomPublic(room.code, (current) => {
          if (!current?.game || current.game.phase !== 'revealing') return current;
          const nextRevealed = {
            ...(current.game.revealedSecrets || {}),
            [uid]: {
              word: secret.word,
              def: entryDef,
              example: entryExample,
              level: secret.level || 'English',
            },
          };
          const allRevealed = current.playerOrder.every((id) => Boolean(nextRevealed[id]));
          const wordEntries = Object.values(nextRevealed).map((entry) => ({
            word: entry.word[0] + entry.word.slice(1).toLowerCase(),
            def: entry.def,
            example: entry.example,
            level: entry.level || 'English',
          }));

          return {
            ...current,
            wordbook: allRevealed
              ? mergeWordsIntoWordbook(current.wordbook, wordEntries)
              : current.wordbook,
            game: {
              ...current.game,
              revealedSecrets: nextRevealed,
              phase: allRevealed ? 'finished' : 'revealing',
            },
          };
        });
      } catch {
        // Retry timer below recovers automatically
      } finally {
        revealingRef.current = false;
      }
    };

    runReveal();
    const timer = setInterval(runReveal, 1600);
    return () => clearInterval(timer);
  }, [game.phase, game.revealedSecrets, uid, mySecret, room.code, game.matchId]);

  const handleLockSecret = async (e, directWordObj = null) => {
    if (e?.preventDefault) e.preventDefault();
    setSetupError('');
    let chosen = directWordObj;
    if (!chosen) {
      const clean = customWord.toUpperCase().replace(/[^A-Z]/g, '');
      if (clean.length !== 5) return;
      const dictHit = ALL_FIVE_LETTER_WORDS.find((item) => item.word === clean);
      if (!dictHit) {
        const validSet = await getValidWordSet();
        if (!validSet.has(clean)) {
          setSetupError(
            `“${clean}” is not in the English dictionary — try a real 5-letter word or use the recommendation below.`
          );
          return;
        }
      }
      chosen = dictHit || {
        word: clean,
        def: '',
        example: '',
        level: 'Custom',
      };
    }

    const secretPayload = {
      game: 'word-duel',
      matchId: game.matchId,
      word: chosen.word,
      def: chosen.def,
      example: chosen.example,
      level: chosen.level || 'English',
    };
    await savePlayerSecret(room.code, uid, secretPayload);
    setMySecret(secretPayload);

    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'setup') return current;
      const nextReady = { ...(current.game.ready || {}), [uid]: true };
      const bothReady = current.playerOrder.every((id) => Boolean(nextReady[id]));
      return {
        ...current,
        game: {
          ...current.game,
          ready: nextReady,
          phase: bothReady ? 'playing' : 'setup',
        },
      };
    });
  };

  const handleSubmitGuess = async (e) => {
    e.preventDefault();
    const clean = guessDraft.toUpperCase().replace(/[^A-Z]/g, '');
    if (clean.length !== 5 || !canIGuess) return;
    setGuessError('');

    const validSet = await getValidWordSet();
    if (!validSet.has(clean)) {
      setGuessError(`“${clean}” is not a valid 5-letter English word.`);
      return;
    }

    setGuessDraft('');
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'playing') return current;
      return {
        ...current,
        game: {
          ...current.game,
          pendingByPlayer: {
            ...(current.game.pendingByPlayer || {}),
            [uid]: clean,
          },
        },
      };
    });
  };

  const handlePlayAgain = async () => {
    await updateRoomPublic(room.code, (current) => ({
      ...current,
      game: createInitialWordDuelState(current.playerOrder, current.difficulty),
    }));
  };

  const letterMap = useMemo(() => {
    const rank = { absent: 1, present: 2, correct: 3 };
    const map = {};
    for (const row of myGuesses) {
      const letters = row.word.split('');
      const statuses = normalizeList(row.statuses);
      letters.forEach((ch, idx) => {
        const st = statuses[idx] || 'absent';
        if (!map[ch] || rank[st] > rank[map[ch]]) {
          map[ch] = st;
        }
      });
    }
    return map;
  }, [myGuesses]);

  // Parse live opponent typing count from activity string if present
  const oppActivity = room.activity?.[opponentId]?.text || '';
  const oppTypingMatch = oppActivity.match(/\((\d)\/5\)/);
  const oppTypedDots = oppTypingMatch ? Number(oppTypingMatch[1]) : 0;

  const oppSecretRevealed = game.revealedSecrets?.[opponentId];
  const mySecretRevealed = game.revealedSecrets?.[uid];

  return (
    <section className="card game-stage">
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="calm-game-name">5-Letter Word Duel</span>
          <span className="pill pill-warm">Live Simultaneous Race</span>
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
          <strong>Live Race Rules:</strong> Both players seal a secret 5-letter English word, then
          race at the same time — no waiting for turns! Watch your friend’s guesses appear live
          beside yours. <strong>Green</strong> = right letter &amp; spot, <strong>Gold</strong> =
          in word, wrong spot, <strong>Gray</strong> = not in word. First to crack the other’s word
          wins!
        </div>
      )}

      {game.phase === 'setup' && (
        <div className="duel-setup-box">
          {isMyReady ? (
            <div className="waiting-box">
              <span className="pill pill-success">Secret Word Sealed</span>
              <h3 className="display-title reveal-word">{mySecret?.word}</h3>
              <p className="muted-text">
                Waiting for <strong>{oppName}</strong> to seal their 5-letter word…
              </p>
            </div>
          ) : (
            <div className="secret-word-card">
              <div className="secret-word-top">
                <span className="pill pill-warm">Type Your Secret 5-Letter Word</span>
                <span className="muted-tiny">{customWord.length} / 5 letters</span>
              </div>

              <form className="stack-md" onSubmit={handleLockSecret}>
                <div className="duel-word-preview" aria-label="Your 5-letter secret word preview">
                  {[0, 1, 2, 3, 4].map((idx) => {
                    const ch = customWord[idx] || '';
                    return (
                      <span
                        key={idx}
                        className={`letter-tile ${ch ? 'is-preview' : 'is-live-slot'}`}
                      >
                        {ch}
                      </span>
                    );
                  })}
                </div>

                <div className="inline-form">
                  <input
                    type="text"
                    className={`input code-input ${setupError ? 'input-error' : ''}`}
                    placeholder="Type 5 letters..."
                    maxLength={5}
                    value={customWord}
                    onChange={(e) => {
                      setSetupError('');
                      setCustomWord(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''));
                    }}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={customWord.length !== 5}
                  >
                    {customWord.length === 5 ? `Seal “${customWord}”` : 'Seal Word'}
                  </button>
                </div>
                {setupError && <p className="error-text">{setupError}</p>}
              </form>

              <div className="duel-recommend-bar">
                <div className="duel-recommend-info">
                  <span className="muted-tiny">Need an idea? Recommended word:</span>
                  <div>
                    <strong>{suggested.word}</strong>{' '}
                    <span className="muted-tiny">— {suggested.def}</span>
                  </div>
                </div>
                <div className="sub-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setSuggested(pickRandomFiveLetter(suggested.word))}
                  >
                    ↻ Shuffle
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setSetupError('');
                      setCustomWord(suggested.word);
                    }}
                  >
                    Use “{suggested.word}”
                  </button>
                </div>
              </div>

              {isOppReady && (
                <p className="muted-tiny">
                  ✓ <strong>{oppName}</strong> has sealed their word and is ready to race!
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {(game.phase === 'playing' || game.phase === 'revealing') && (
        <>
          <div className="role-banner">
            <span>
              <strong>Your Secret Word:</strong> {mySecret?.word || '•••••'}
            </span>
            <span>
              <strong>Race Pace:</strong> Guess anytime — first to solve wins!
            </span>
          </div>

          <div className="duel-columns is-equal">
            {/* LEFT: MY GUESSING BOARD */}
            <div className="duel-board-col">
              <div className="secret-word-top">
                <div className="trail-heading">Your Guesses ({myGuesses.length}/{MAX_GUESSES})</div>
              </div>
              <div className="duel-grid">
                {myGuesses.length === 0 ? (
                  <p className="muted-tiny">Start guessing {oppName}’s 5-letter word right away!</p>
                ) : (
                  myGuesses.map((row, rIdx) => (
                    <div key={rIdx} className="duel-row">
                      {row.word.split('').map((ch, cIdx) => (
                        <span
                          key={cIdx}
                          className={`letter-tile is-${normalizeList(row.statuses)[cIdx] || 'absent'}`}
                        >
                          {ch}
                        </span>
                      ))}
                    </div>
                  ))
                )}
              </div>

              {canIGuess ? (
                <div className="stack-sm">
                  <form className="inline-form duel-inline-guess" onSubmit={handleSubmitGuess}>
                    <input
                      type="text"
                      className={`input code-input ${guessError ? 'input-error' : ''}`}
                      placeholder="5 LETTERS"
                      maxLength={5}
                      value={guessDraft}
                      onChange={(e) => {
                        setGuessError('');
                        setGuessDraft(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''));
                      }}
                      autoFocus
                    />
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={guessDraft.length !== 5}
                    >
                      Guess
                    </button>
                  </form>
                  {guessError && <p className="error-text">{guessError}</p>}
                </div>
              ) : myPending ? (
                <div className="sub-actions" style={{ alignItems: 'center' }}>
                  <p className="muted-tiny" style={{ margin: 0 }}>
                    Checking “{myPending}”…
                  </p>
                  {pendingStalled && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleCancelStalledPending}
                    >
                      ↻ Retry
                    </button>
                  )}
                </div>
              ) : amIOut ? (
                <p className="muted-tiny">
                  Out of guesses — watching {oppName} try to crack yours!
                </p>
              ) : null}
            </div>

            {/* RIGHT: LIVE SPECTATOR BOARD OF OPPONENT CRACKING MY WORD */}
            <div className="duel-board-col is-secondary">
              <div className="secret-word-top">
                <div className="trail-heading">
                  Watching {oppName} ({oppGuesses.length}/{MAX_GUESSES})
                </div>
                {oppPending && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleEvaluateOpponent}
                  >
                    Check
                  </button>
                )}
              </div>

              <div className="duel-grid">
                {oppGuesses.map((row, rIdx) => (
                  <div key={rIdx} className="duel-row">
                    {row.word.split('').map((ch, cIdx) => (
                      <span
                        key={cIdx}
                        className={`letter-tile is-${normalizeList(row.statuses)[cIdx] || 'absent'}`}
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                ))}

                {/* Live pulsing typing preview row while opponent types! */}
                {game.phase === 'playing' && oppGuesses.length < MAX_GUESSES && (
                  <div className="duel-row" aria-label={`${oppName} live typing`}>
                    {[0, 1, 2, 3, 4].map((slot) => (
                      <span
                        key={slot}
                        className={`letter-tile is-live-slot ${
                          slot < oppTypedDots ? 'is-typed' : ''
                        }`}
                      >
                        {slot < oppTypedDots ? '•' : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <p className="muted-tiny duel-watch-note">
                {oppActivity || `${oppName} is thinking…`}
              </p>
            </div>
          </div>

          <div className="keyboard-tracker" aria-label="Used letters">
            {ALPHABET_ROWS.map((row) => (
              <div key={row} className="kb-row">
                {row.split('').map((ch) => (
                  <span key={ch} className={`kb-key is-${letterMap[ch] || 'unused'}`}>
                    {ch}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      {game.phase === 'finished' && (
        <div className="summary-box">
          <span className="pill pill-warm">
            {game.isDraw
              ? 'Honorable Draw!'
              : game.winnerId === uid
              ? 'You Cracked It First!'
              : `${oppName} Cracked It First!`}
          </span>
          <h3 className="display-title summary-score">
            {game.isDraw ? 'Both Words Survived' : `${room.players[game.winnerId]?.name} Wins`}
          </h3>

          <div className="duel-reveal-cards">
            {oppSecretRevealed && (
              <div className="wordbook-item">
                <div className="wordbook-item-top">
                  <strong>
                    {oppName}’s Word: {oppSecretRevealed.word}
                  </strong>
                </div>
                <p className="wordbook-def">{oppSecretRevealed.def}</p>
                {oppSecretRevealed.example && (
                  <p className="wordbook-ex">“{oppSecretRevealed.example}”</p>
                )}
              </div>
            )}
            {mySecretRevealed && (
              <div className="wordbook-item">
                <div className="wordbook-item-top">
                  <strong>
                    {myName}’s Word: {mySecretRevealed.word}
                  </strong>
                </div>
                <p className="wordbook-def">{mySecretRevealed.def}</p>
                {mySecretRevealed.example && (
                  <p className="wordbook-ex">“{mySecretRevealed.example}”</p>
                )}
              </div>
            )}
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
      )}
    </section>
  );
}
