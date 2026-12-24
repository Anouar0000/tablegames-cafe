import React, { useEffect, useMemo, useState } from 'react';
import { GUESS_WHO_BOARDS, shuffleArray } from '../data/morePacks';
import { pickFreshBatch, pickFreshOne } from '../lib/freshPicker';
import { compressImageFile, isSafeHttpUrl } from '../lib/mediaHelpers';
import {
  loadPlayerSecret,
  mergeWordsIntoWordbook,
  savePlayerSecret,
  updateRoomPublic,
} from '../lib/roomStore';

const FREE_STARTERS = [
  'Is it a person or character?',
  'Is it real (not fictional)?',
  'Is it alive right now?',
  'Is it from a movie, anime, or game?',
  'Can you hold it in your hand?',
  'Is it bigger than a car?',
  'Do people see or use it every day?',
  'Is it mostly found outdoors?',
];

const ALL_MIX_STARTERS = [
  'Is it alive?',
  'Is it a place or building?',
  'Is it a job or person?',
  'Can you hold it in your hand?',
  'Does it use electricity?',
  'Do you usually find it outdoors?',
  'Is it bigger than a person?',
  'Do people see or use it every day?',
];

function buildAllMixItems() {
  const allWithTags = GUESS_WHO_BOARDS.flatMap((b) =>
    b.items.map((item) => ({ ...item, themeTag: b.title }))
  );
  return pickFreshBatch(allWithTags, 16, (item) => item.word, 'guess_who_all');
}

function dealBoardItems(mode, boardId) {
  if (mode === 'free') return [];
  if (boardId === 'all') return buildAllMixItems();
  const board = GUESS_WHO_BOARDS.find((b) => b.id === boardId) || GUESS_WHO_BOARDS[0];
  return pickFreshBatch(board.items, 16, (item) => item.word, `guess_who_${board.id}`);
}

export function createInitialGuessWhoState(playerOrder, mode = 'board', boardId = null) {
  const chosenBoardId =
    mode === 'free'
      ? 'free'
      : boardId || pickFreshOne(GUESS_WHO_BOARDS, (b) => b.id, 'guess_who_theme').id;
  const dealt = dealBoardItems(mode, chosenBoardId);
  return {
    type: 'guess-who',
    matchId: 'gw-' + Date.now(),
    mode, // 'board' | 'free'
    boardId: chosenBoardId,
    boardItems: dealt,
    mixedItems: chosenBoardId === 'all' ? dealt : [],
    phase: 'setup',
    turnUid: playerOrder[0],
    ready: {},
    categoryHints: {}, // optional public hint in 'free' mode
    qaLog: [],
    pendingQuestion: null,
    pendingFinalGuess: null,
    winnerId: null,
    revealedSecrets: {},
  };
}

function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  return Object.values(val);
}

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function GuessWhoGame({ room, uid, onInspectWord, onExitToLobby, onActivity }) {
  const game = room.game;
  const isFreeMode = game.mode === 'free';

  const activeBoard = useMemo(() => {
    if (isFreeMode) {
      return {
        id: 'free',
        title: 'Free “Who Am I?”',
        promptHint: 'Ask any Yes/No question in English to discover who or what your friend picked!',
        starters: FREE_STARTERS,
        items: [],
      };
    }
    const dealtItems = normalizeList(game.boardItems);
    if (game.boardId === 'all') {
      return {
        id: 'all',
        title: 'All Themes Mix',
        promptHint: 'Fresh shuffled mix across all 7 themes — narrow down the category first!',
        starters: ALL_MIX_STARTERS,
        items: dealtItems.length > 0 ? dealtItems : normalizeList(game.mixedItems),
      };
    }
    const base = GUESS_WHO_BOARDS.find((b) => b.id === game.boardId) || GUESS_WHO_BOARDS[0];
    return {
      ...base,
      items: dealtItems.length > 0 ? dealtItems : base.items.slice(0, 16),
    };
  }, [isFreeMode, game.boardId, game.boardItems, game.mixedItems]);

  // Board mode setup
  const [selectedSetupId, setSelectedSetupId] = useState(null);
  // Free mode setup
  const [freeWordDraft, setFreeWordDraft] = useState('');
  const [freeHintDraft, setFreeHintDraft] = useState('');
  const [freePhotoData, setFreePhotoData] = useState('');
  const [freePhotoUrl, setFreePhotoUrl] = useState('');
  const [freePhotoInfo, setFreePhotoInfo] = useState('');
  const [freePhotoError, setFreePhotoError] = useState('');

  // Shared gameplay state
  const [mySecret, setMySecret] = useState(null);
  const [crossedIds, setCrossedIds] = useState([]);
  const [questionDraft, setQuestionDraft] = useState('');
  const [answerNote, setAnswerNote] = useState('');
  const [finalGuessMode, setFinalGuessMode] = useState(false);
  const [finalGuessWord, setFinalGuessWord] = useState('');
  const [showRules, setShowRules] = useState(false);

  const opponentId = room.playerOrder.find((id) => id !== uid) || uid;
  const oppName = room.players[opponentId]?.name || 'Friend';
  const myName = room.players[uid]?.name || 'You';
  const qaLog = normalizeList(game.qaLog);
  const isMyReady = Boolean(game.ready?.[uid]);
  const isOppReady = Boolean(game.ready?.[opponentId]);
  const isMyTurn = game.turnUid === uid;

  // Track which starter questions I already asked so they appear crossed off!
  const askedByMe = useMemo(() => {
    const set = new Set();
    for (const entry of qaLog) {
      if (entry.type === 'qa' && entry.askerUid === uid && entry.question) {
        set.add(normalizeText(entry.question));
      }
    }
    return set;
  }, [qaLog, uid]);

  // Reset local state on new match or mode/board switch
  useEffect(() => {
    setSelectedSetupId(null);
    setFreeWordDraft('');
    setFreeHintDraft('');
    setFreePhotoData('');
    setFreePhotoUrl('');
    setFreePhotoInfo('');
    setFreePhotoError('');
    setCrossedIds([]);
    setQuestionDraft('');
    setAnswerNote('');
    setFinalGuessMode(false);
    setFinalGuessWord('');
  }, [game.matchId, game.mode, game.boardId]);

  // Restore secret on refresh
  useEffect(() => {
    let active = true;
    loadPlayerSecret(room.code, uid).then((saved) => {
      if (!active) return;
      if (saved && saved.game === 'guess-who' && saved.matchId === game.matchId) {
        setMySecret(saved.item);
      } else {
        setMySecret(null);
      }
    });
    return () => {
      active = false;
    };
  }, [room.code, uid, game.matchId]);

  // Live non-spoiler activity for the side-by-side Player Seats
  useEffect(() => {
    if (!onActivity) return;
    if (game.phase === 'setup') {
      onActivity(isMyReady ? 'Secret sealed ✓' : isFreeMode ? 'Picking a secret person/word…' : 'Choosing a card…');
      return;
    }
    if (game.phase === 'asking') {
      if (isMyTurn) {
        onActivity(
          finalGuessMode
            ? 'Preparing a final guess…'
            : questionDraft.trim()
            ? 'Writing a question…'
            : 'Thinking of a question…'
        );
      } else {
        onActivity(`Waiting for ${oppName}’s question`);
      }
      return;
    }
    if (game.phase === 'answering') {
      if (game.pendingQuestion?.askerUid === uid) {
        onActivity(`Waiting for ${oppName}’s answer`);
      } else {
        onActivity('Answering your question…');
      }
      return;
    }
    if (game.phase === 'checking_guess' || game.phase === 'confirm_guess') {
      onActivity('Checking final guess…');
      return;
    }
    if (game.phase === 'finished') {
      onActivity(game.winnerId === uid ? 'Solved the mystery!' : 'Mystery revealed');
    }
  }, [
    onActivity,
    game.phase,
    isMyReady,
    isFreeMode,
    isMyTurn,
    finalGuessMode,
    questionDraft,
    game.pendingQuestion,
    uid,
    oppName,
    game.winnerId,
  ]);

  // Automatically check opponent's Final Guess against MY secret pick
  const checkIncomingFinalGuess = async () => {
    if (
      game.phase !== 'checking_guess' ||
      !game.pendingFinalGuess ||
      game.pendingFinalGuess.by === uid
    ) {
      return;
    }
    let item = mySecret;
    if (!item) {
      const saved = await loadPlayerSecret(room.code, uid);
      item = saved?.item || null;
    }
    if (!item) return;

    const guessedWord = game.pendingFinalGuess.word;
    const guesserUid = game.pendingFinalGuess.by;
    const exactMatch = normalizeText(guessedWord) === normalizeText(item.word);

    // In Free "Who Am I?" mode, if not an exact match, let the secret holder confirm (handles typos/nicknames!)
    if (!exactMatch && isFreeMode) {
      await updateRoomPublic(room.code, (current) => {
        if (!current?.game || current.game.phase !== 'checking_guess') return current;
        return {
          ...current,
          game: {
            ...current.game,
            phase: 'confirm_guess',
          },
        };
      });
      return;
    }

    await resolveFinalGuessOutcome(exactMatch, guessedWord, guesserUid, item);
  };

  const resolveFinalGuessOutcome = async (matched, guessedWord, guesserUid, item) => {
    await updateRoomPublic(room.code, (current) => {
      if (
        !current?.game ||
        (current.game.phase !== 'checking_guess' && current.game.phase !== 'confirm_guess')
      ) {
        return current;
      }
      const logEntry = {
        id: 'fg-' + Date.now(),
        type: 'guess',
        askerUid: guesserUid,
        askerName: current.players[guesserUid]?.name || 'Player',
        word: guessedWord,
        correct: matched,
      };
      if (matched) {
        return {
          ...current,
          game: {
            ...current.game,
            phase: 'revealing',
            winnerId: guesserUid,
            pendingFinalGuess: null,
            qaLog: [...normalizeList(current.game.qaLog), logEntry],
            revealedSecrets: {
              ...(current.game.revealedSecrets || {}),
              [uid]: item,
            },
          },
        };
      }
      return {
        ...current,
        game: {
          ...current.game,
          phase: 'asking',
          turnUid: uid,
          pendingFinalGuess: null,
          qaLog: [...normalizeList(current.game.qaLog), logEntry],
        },
      };
    });
  };

  useEffect(() => {
    if (
      game.phase === 'checking_guess' &&
      game.pendingFinalGuess &&
      game.pendingFinalGuess.by !== uid
    ) {
      checkIncomingFinalGuess();
    }
  }, [game.phase, game.pendingFinalGuess, uid, mySecret]);

  // Publish both secrets on reveal and add defined words to Wordbook
  useEffect(() => {
    if (game.phase !== 'revealing' || game.revealedSecrets?.[uid]) return;
    (async () => {
      let item = mySecret;
      if (!item) {
        const saved = await loadPlayerSecret(room.code, uid);
        item = saved?.item || null;
      }
      if (!item) return;

      await updateRoomPublic(room.code, (current) => {
        if (!current?.game || current.game.phase !== 'revealing') return current;
        const nextRevealed = {
          ...(current.game.revealedSecrets || {}),
          [uid]: item,
        };
        const allRevealed = current.playerOrder.every((id) => Boolean(nextRevealed[id]));
        const entries = Object.values(nextRevealed)
          .filter((it) => it?.word && it?.def)
          .map((it) => ({
            word: it.word,
            def: it.def,
            example: it.example || '',
            level: activeBoard.title,
          }));
        return {
          ...current,
          wordbook:
            allRevealed && entries.length > 0
              ? mergeWordsIntoWordbook(current.wordbook, entries)
              : current.wordbook,
          game: {
            ...current.game,
            revealedSecrets: nextRevealed,
            phase: allRevealed ? 'finished' : 'revealing',
          },
        };
      });
    })();
  }, [game.phase, game.revealedSecrets, uid, mySecret, room.code, activeBoard.title]);

  const handleSelectModeOrBoard = async (nextMode, nextBoardId) => {
    const dealt = dealBoardItems(nextMode, nextBoardId);
    setSelectedSetupId(null);
    await updateRoomPublic(room.code, (current) => ({
      ...current,
      game: {
        ...current.game,
        mode: nextMode,
        boardId: nextBoardId,
        boardItems: dealt,
        mixedItems: nextMode === 'board' && nextBoardId === 'all' ? dealt : [],
        ready: {},
        categoryHints: {},
      },
    }));
  };

  const handleFreePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFreePhotoError('');
    try {
      const { dataUrl, kb } = await compressImageFile(file);
      setFreePhotoData(dataUrl);
      setFreePhotoUrl('');
      setFreePhotoInfo(`Ready (${kb} KB)`);
    } catch (err) {
      setFreePhotoError(err?.message || 'Could not process photo.');
    }
  };

  const handleApplyFreePhotoUrl = () => {
    const url = freePhotoUrl.trim();
    if (!isSafeHttpUrl(url)) {
      setFreePhotoError('Please enter a valid http:// or https:// image link.');
      return;
    }
    setFreePhotoError('');
    setFreePhotoData(url);
    setFreePhotoInfo('Linked photo ready');
  };

  const handleLockBoardSecret = async () => {
    const item = activeBoard.items.find((it) => it.id === selectedSetupId);
    if (!item) return;
    await savePlayerSecret(room.code, uid, {
      game: 'guess-who',
      matchId: game.matchId,
      item,
    });
    setMySecret(item);

    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'setup') return current;
      const nextReady = { ...(current.game.ready || {}), [uid]: true };
      const bothReady = current.playerOrder.every((id) => Boolean(nextReady[id]));
      return {
        ...current,
        game: {
          ...current.game,
          ready: nextReady,
          phase: bothReady ? 'asking' : 'setup',
        },
      };
    });
  };

  const handleLockFreeSecret = async (e) => {
    e.preventDefault();
    const cleanWord = freeWordDraft.trim().slice(0, 60);
    if (!cleanWord) return;
    const cleanHint = freeHintDraft.trim().slice(0, 50);
    const item = {
      id: 'free-' + uid,
      word: cleanWord,
      hint: cleanHint,
      imageData: freePhotoData || '',
      def: cleanHint ? `Category: ${cleanHint}` : 'Custom mystery pick for Who Am I?',
      example: '',
    };

    await savePlayerSecret(room.code, uid, {
      game: 'guess-who',
      matchId: game.matchId,
      item,
    });
    setMySecret(item);

    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'setup') return current;
      const nextReady = { ...(current.game.ready || {}), [uid]: true };
      const nextHints = {
        ...(current.game.categoryHints || {}),
        ...(cleanHint ? { [uid]: cleanHint } : {}),
      };
      const bothReady = current.playerOrder.every((id) => Boolean(nextReady[id]));
      return {
        ...current,
        game: {
          ...current.game,
          ready: nextReady,
          categoryHints: nextHints,
          phase: bothReady ? 'asking' : 'setup',
        },
      };
    });
  };

  const toggleCrossed = (id) => {
    setCrossedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAskQuestion = async (e) => {
    e.preventDefault();
    const clean = questionDraft.trim().slice(0, 140);
    if (!clean) return;
    setQuestionDraft('');
    await updateRoomPublic(room.code, (current) => ({
      ...current,
      game: {
        ...current.game,
        phase: 'answering',
        pendingQuestion: {
          askerUid: uid,
          askerName: myName,
          question: clean,
        },
      },
    }));
  };

  const handleAnswer = async (reply) => {
    const note = answerNote.trim().slice(0, 80);
    setAnswerNote('');
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || !current.game.pendingQuestion) return current;
      const pq = current.game.pendingQuestion;
      const nextEntry = {
        id: 'qa-' + Date.now(),
        type: 'qa',
        askerUid: pq.askerUid,
        askerName: pq.askerName,
        question: pq.question,
        answer: reply,
        note,
      };
      return {
        ...current,
        game: {
          ...current.game,
          phase: 'asking',
          turnUid: uid,
          pendingQuestion: null,
          qaLog: [...normalizeList(current.game.qaLog), nextEntry],
        },
      };
    });
  };

  const handleSubmitFinalGuess = async (e) => {
    e.preventDefault();
    const chosen = finalGuessWord.trim().slice(0, 60);
    if (!chosen) return;
    setFinalGuessWord('');
    setFinalGuessMode(false);
    await updateRoomPublic(room.code, (current) => ({
      ...current,
      game: {
        ...current.game,
        phase: 'checking_guess',
        pendingFinalGuess: { by: uid, word: chosen },
      },
    }));
  };

  const handlePlayAgain = async () => {
    await updateRoomPublic(room.code, (current) => ({
      ...current,
      game: createInitialGuessWhoState(
        [current.playerOrder[1] || current.playerOrder[0], current.playerOrder[0]],
        current.game?.mode || 'board',
        current.game?.boardId || 'animals'
      ),
    }));
  };

  const remainingCount = activeBoard.items.length - crossedIds.length;
  const oppCategoryHint = game.categoryHints?.[opponentId] || '';

  return (
    <section className="card game-stage">
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="calm-game-name">Text Guess Who</span>
          <span className="pill pill-soft">{activeBoard.title}</span>
          {game.phase !== 'setup' && game.phase !== 'finished' && (
            <span className="pill pill-warm">
              {game.phase === 'answering'
                ? game.pendingQuestion?.askerUid === uid
                  ? `Waiting for ${oppName}`
                  : 'Answer Question'
                : game.phase === 'confirm_guess'
                ? 'Confirm Guess'
                : isMyTurn
                ? 'Your Turn'
                : `${oppName}’s Turn`}
            </span>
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
          <strong>How to play:</strong> Choose a preset 16-card board (or <strong>All Themes Mix</strong>),
          or switch to <strong>Free “Who Am I?”</strong> to enter <em>any</em> word, character, or
          person (with an optional photo!). Take turns asking Yes/No questions in English — starter
          questions you’ve already asked cross off automatically!
        </div>
      )}

      {/* SETUP PHASE */}
      {game.phase === 'setup' && (
        <>
          <div className="theme-picker-row">
            <span className="muted-tiny">Mode / Board:</span>
            <div className="theme-pills">
              {GUESS_WHO_BOARDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`btn btn-sm ${
                    !isFreeMode && game.boardId === b.id ? 'btn-primary' : 'btn-secondary'
                  }`}
                  onClick={() => handleSelectModeOrBoard('board', b.id)}
                >
                  {b.title}
                </button>
              ))}
              <button
                type="button"
                className={`btn btn-sm ${
                  !isFreeMode && game.boardId === 'all' ? 'btn-primary' : 'btn-secondary'
                }`}
                onClick={() => handleSelectModeOrBoard('board', 'all')}
              >
                All Themes Mix
              </button>
              <button
                type="button"
                className={`btn btn-sm ${isFreeMode ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleSelectModeOrBoard('free', 'free')}
              >
                Free “Who Am I?”
              </button>
              {!isFreeMode && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  title="Deal 16 fresh shuffled cards from this theme"
                  onClick={() => handleSelectModeOrBoard('board', game.boardId)}
                >
                  ↻ Shuffle New Cards
                </button>
              )}
            </div>
          </div>

          {isMyReady ? (
            <div className="waiting-box">
              <span className="pill pill-success">Secret Pick Sealed</span>
              <h3 className="display-title reveal-word">{mySecret?.word}</h3>
              {mySecret?.imageData && (
                <div className="media-photo-wrap">
                  <img src={mySecret.imageData} alt={mySecret.word} className="media-photo" />
                </div>
              )}
              <p className="muted-text">
                Waiting for <strong>{oppName}</strong> to lock their secret…
              </p>
            </div>
          ) : isFreeMode ? (
            <form className="action-panel" onSubmit={handleLockFreeSecret}>
              <div className="step-heading">
                <span className="step-num">1</span>
                <span>Enter any person, character, animal, or thing</span>
                {isOppReady && <span className="pill pill-success ml-auto">✓ {oppName} ready</span>}
              </div>

              <input
                type="text"
                className="input"
                placeholder="e.g. Killua, Albert Einstein, Pizza, Eiffel Tower..."
                maxLength={60}
                value={freeWordDraft}
                onChange={(e) => setFreeWordDraft(e.target.value)}
                autoFocus
              />

              <input
                type="text"
                className="input"
                placeholder="Optional category hint shown to friend (e.g. 'Anime Character' or leave blank)"
                maxLength={50}
                value={freeHintDraft}
                onChange={(e) => setFreeHintDraft(e.target.value)}
              />

              <div className="stack-sm">
                <span className="muted-tiny">Optional photo (hidden until revealed at the end!):</span>
                <div className="inline-form">
                  <label className="btn btn-secondary btn-sm file-btn">
                    Upload Photo
                    <input type="file" accept="image/*" hidden onChange={handleFreePhotoUpload} />
                  </label>
                  <input
                    type="url"
                    className="input"
                    placeholder="Or paste an image URL (https://...)"
                    value={freePhotoUrl}
                    onChange={(e) => setFreePhotoUrl(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleApplyFreePhotoUrl}
                    disabled={!freePhotoUrl.trim()}
                  >
                    Load
                  </button>
                </div>
                {freePhotoInfo && <span className="muted-tiny">{freePhotoInfo}</span>}
                {freePhotoError && <span className="error-text">{freePhotoError}</span>}
                {freePhotoData && (
                  <div className="media-photo-wrap">
                    <img src={freePhotoData} alt="Secret preview" className="media-photo" />
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={!freeWordDraft.trim()}
              >
                {freeWordDraft.trim()
                  ? `Seal “${freeWordDraft.trim()}” as My Secret`
                  : 'Enter a word or person first'}
              </button>
            </form>
          ) : (
            <>
              <div className="secret-word-top">
                <p className="action-prompt">
                  Tap 1 card below to pick your secret (tap <strong>?</strong> for English meaning):
                </p>
                {game.boardId === 'all' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleSelectModeOrBoard('board', 'all')}
                  >
                    Shuffle 16 Mix
                  </button>
                )}
              </div>

              <div className="gw-grid">
                {activeBoard.items.map((item) => {
                  const selected = selectedSetupId === item.id;
                  return (
                    <div key={item.id} className={`gw-tile ${selected ? 'is-selected' : ''}`}>
                      <button
                        type="button"
                        className="gw-tile-main"
                        onClick={() => setSelectedSetupId(item.id)}
                      >
                        <span className="gw-word">{item.word}</span>
                      </button>
                      <button
                        type="button"
                        className="mini-info-btn"
                        aria-label={`Meaning of ${item.word}`}
                        title={`Meaning of ${item.word}`}
                        onClick={() =>
                          onInspectWord({ ...item, level: item.themeTag || activeBoard.title })
                        }
                      >
                        ?
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="summary-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!selectedSetupId}
                  onClick={handleLockBoardSecret}
                >
                  {selectedSetupId
                    ? `Seal “${activeBoard.items.find((x) => x.id === selectedSetupId)?.word}” as My Secret`
                    : 'Select a Card First'}
                </button>
                {isOppReady && <span className="pill pill-success">✓ {oppName} is ready</span>}
              </div>
            </>
          )}
        </>
      )}

      {/* ACTIVE GAMEPLAY */}
      {game.phase !== 'setup' && game.phase !== 'finished' && (
        <>
          <div className="role-banner">
            <span>
              <strong>Your Secret:</strong> {mySecret?.word || '•••'}
            </span>
            <span>
              {isFreeMode
                ? oppCategoryHint
                  ? `${oppName}’s Category Hint: ${oppCategoryHint}`
                  : `Free “Who Am I?” — ask Yes/No questions!`
                : `Your Board: ${remainingCount} of ${activeBoard.items.length} open (tap to cross off)`}
            </span>
          </div>

          {!isFreeMode && (
            <div className="gw-grid">
              {activeBoard.items.map((item) => {
                const crossed = crossedIds.includes(item.id);
                return (
                  <div key={item.id} className={`gw-tile ${crossed ? 'is-crossed' : ''}`}>
                    <button
                      type="button"
                      className="gw-tile-main"
                      onClick={() => toggleCrossed(item.id)}
                    >
                      <span className="gw-word">{item.word}</span>
                    </button>
                    <button
                      type="button"
                      className="mini-info-btn"
                      aria-label={`Meaning of ${item.word}`}
                      title={`Meaning of ${item.word}`}
                      onClick={() =>
                        onInspectWord({ ...item, level: item.themeTag || activeBoard.title })
                      }
                    >
                      ?
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {game.phase === 'asking' && isMyTurn && (
            <div className="action-panel">
              <div className="sub-actions">
                <button
                  type="button"
                  className={`btn btn-sm ${!finalGuessMode ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setFinalGuessMode(false)}
                >
                  Ask a Yes/No Question
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${finalGuessMode ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setFinalGuessMode(true)}
                >
                  Make a Final Guess
                </button>
              </div>

              {!finalGuessMode ? (
                <>
                  <p className="muted-tiny">{activeBoard.promptHint}</p>
                  <div className="starter-chips">
                    {activeBoard.starters.map((q) => {
                      const alreadyAsked = askedByMe.has(normalizeText(q));
                      return (
                        <button
                          key={q}
                          type="button"
                          disabled={alreadyAsked}
                          className={`starter-chip ${alreadyAsked ? 'is-asked' : ''}`}
                          onClick={() => setQuestionDraft(q)}
                          title={alreadyAsked ? 'Already asked' : 'Tap to use this question'}
                        >
                          {q}
                        </button>
                      );
                    })}
                  </div>
                  <form className="inline-form" onSubmit={handleAskQuestion}>
                    <input
                      type="text"
                      className="input"
                      placeholder="Type a Yes/No question in English..."
                      maxLength={140}
                      value={questionDraft}
                      onChange={(e) => setQuestionDraft(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={!questionDraft.trim()}
                    >
                      Ask
                    </button>
                  </form>
                </>
              ) : isFreeMode ? (
                <form className="inline-form" onSubmit={handleSubmitFinalGuess}>
                  <input
                    type="text"
                    className="input"
                    placeholder={`Who or what did ${oppName} pick?`}
                    maxLength={60}
                    value={finalGuessWord}
                    onChange={(e) => setFinalGuessWord(e.target.value)}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={!finalGuessWord.trim()}
                  >
                    Final Guess
                  </button>
                </form>
              ) : (
                <form className="inline-form" onSubmit={handleSubmitFinalGuess}>
                  <select
                    className="input"
                    value={finalGuessWord}
                    onChange={(e) => setFinalGuessWord(e.target.value)}
                  >
                    <option value="">Choose {oppName}’s secret word…</option>
                    {activeBoard.items
                      .filter((it) => !crossedIds.includes(it.id))
                      .map((it) => (
                        <option key={it.id} value={it.word}>
                          {it.word}
                        </option>
                      ))}
                  </select>
                  <button type="submit" className="btn btn-primary" disabled={!finalGuessWord}>
                    Final Guess
                  </button>
                </form>
              )}
            </div>
          )}

          {game.phase === 'asking' && !isMyTurn && (
            <div className="waiting-box">
              <p>
                Waiting for <strong>{oppName}</strong> to ask a question or make a guess…
              </p>
            </div>
          )}

          {game.phase === 'answering' &&
            game.pendingQuestion &&
            (game.pendingQuestion.askerUid === uid ? (
              <div className="waiting-box">
                <span className="muted-tiny">You asked:</span>
                <p>
                  <strong>“{game.pendingQuestion.question}”</strong>
                </p>
                <p className="muted-tiny">Waiting for {oppName} to answer…</p>
              </div>
            ) : (
              <div className="action-panel">
                <div className="clue-spotlight">
                  <span className="muted-tiny">
                    {game.pendingQuestion.askerName} asks about your secret ({mySecret?.word}):
                  </span>
                  <div className="clue-spotlight-text">“{game.pendingQuestion.question}”</div>
                </div>
                <input
                  type="text"
                  className="input"
                  placeholder="Optional short note in English (e.g. 'Only in winter')"
                  maxLength={80}
                  value={answerNote}
                  onChange={(e) => setAnswerNote(e.target.value)}
                />
                <div className="summary-actions">
                  <button type="button" className="btn btn-primary" onClick={() => handleAnswer('Yes')}>
                    Yes
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => handleAnswer('No')}>
                    No
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => handleAnswer('Sometimes / Maybe')}
                  >
                    Sometimes / Maybe
                  </button>
                </div>
              </div>
            ))}

          {game.phase === 'checking_guess' && (
            <div className="waiting-box">
              <p>Checking final guess…</p>
              {game.pendingFinalGuess?.by !== uid && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={checkIncomingFinalGuess}
                >
                  Check Now
                </button>
              )}
            </div>
          )}

          {/* Friendly spelling confirmation in Free "Who Am I?" mode */}
          {game.phase === 'confirm_guess' && game.pendingFinalGuess && (
            game.pendingFinalGuess.by === uid ? (
              <div className="waiting-box">
                <p>
                  You guessed <strong>“{game.pendingFinalGuess.word}”</strong> — waiting for{' '}
                  {oppName} to confirm!
                </p>
              </div>
            ) : (
              <div className="action-panel">
                <div className="clue-spotlight">
                  <span className="muted-tiny">
                    {oppName} made a Final Guess (Your secret: <strong>{mySecret?.word}</strong>)
                  </span>
                  <div className="clue-spotlight-text">“{game.pendingFinalGuess.word}”</div>
                </div>
                <div className="summary-actions center-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      resolveFinalGuessOutcome(
                        true,
                        game.pendingFinalGuess.word,
                        game.pendingFinalGuess.by,
                        mySecret
                      )
                    }
                  >
                    Close Enough — Count as Correct!
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() =>
                      resolveFinalGuessOutcome(
                        false,
                        game.pendingFinalGuess.word,
                        game.pendingFinalGuess.by,
                        mySecret
                      )
                    }
                  >
                    Not Quite — Keep Playing
                  </button>
                </div>
              </div>
            )
          )}

          {qaLog.length > 0 && (
            <div className="trail-box">
              <div className="trail-heading">Question &amp; Answer Log</div>
              <div className="qa-log">
                {qaLog.map((entry) => (
                  <div key={entry.id} className="qa-row">
                    {entry.type === 'guess' ? (
                      <span>
                        <strong>{entry.askerName}</strong> guessed{' '}
                        <strong>{entry.word}</strong> —{' '}
                        <span className={entry.correct ? 'text-accent' : 'text-danger'}>
                          {entry.correct ? 'Correct!' : 'Not that one'}
                        </span>
                      </span>
                    ) : (
                      <>
                        <div>
                          <strong>{entry.askerName}:</strong> “{entry.question}”
                        </div>
                        <div className="qa-answer">
                          <span className="pill pill-soft">{entry.answer}</span>
                          {entry.note && <span className="muted-tiny">{entry.note}</span>}
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* REVEAL / FINISHED */}
      {game.phase === 'finished' && (
        <div className="summary-box">
          <span className="pill pill-warm">
            {game.winnerId === uid ? 'You Solved the Mystery!' : `${oppName} Solved the Mystery!`}
          </span>
          <h3 className="display-title summary-score">
            {room.players[game.winnerId]?.name} Wins
          </h3>
          <div className="duel-reveal-cards">
            {room.playerOrder.map((pid) => {
              const sec = game.revealedSecrets?.[pid];
              if (!sec) return null;
              return (
                <div key={pid} className="wordbook-item stack-sm">
                  <div className="wordbook-item-top">
                    <strong>
                      {room.players[pid]?.name}’s Secret: {sec.word}
                    </strong>
                  </div>
                  {sec.imageData && (
                    <div className="media-photo-wrap">
                      <img src={sec.imageData} alt={sec.word} className="media-photo" />
                    </div>
                  )}
                  {sec.def && <p className="wordbook-def">{sec.def}</p>}
                  {sec.example && <p className="wordbook-ex">“{sec.example}”</p>}
                </div>
              );
            })}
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
