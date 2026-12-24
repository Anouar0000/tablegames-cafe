import React, { useEffect, useMemo, useState } from 'react';
import { ALL_SPECTRUM_PAIRS } from '../data/englishPacks';
import { shuffleArray } from '../data/morePacks';
import { pickFreshOne } from '../lib/freshPicker';
import { compressImageFile, isSafeHttpUrl, parseSongInput } from '../lib/mediaHelpers';
import {
  loadPlayerSecret,
  mergeWordsIntoWordbook,
  promoteSpectators,
  savePlayerSecret,
  updateRoomPublic,
} from '../lib/roomStore';
import { WordChip } from '../components/WordModal';

const TOTAL_ROUNDS = 5;
const MAX_GUESSES = 3;
const MIN_VAL = 1;
const MAX_VAL = 50;
const QUICK_STOPS = [1, 10, 20, 30, 40, 50];

const REACTION_CHIPS = [
  'Whoa, where are you going?! 😂',
  'You’re heading the wrong way! ↩️',
  'Getting warmer… keep going! 🔥',
  'Too high — cool it down! ↓',
  'Too low — aim higher! ↑',
  'OMG!! Too close yet not quite there! 😱',
  'Almost touching it!! ✨',
];

function createEmptyTrack() {
  return {
    status: 'guessing',
    guesses: [],
    reactions: [],
    pendingGuess: null,
    personalRating: null,
    exactHit: false,
    lockedEarly: false,
    secretRating: null,
    points: 0,
    distance: null,
    resultLabel: '',
  };
}

function getAllPairsForDifficulty() {
  return shuffleArray(ALL_SPECTRUM_PAIRS);
}

function pickRandomPair(excludeId = '') {
  return pickFreshOne(
    ALL_SPECTRUM_PAIRS,
    (p) => p.id,
    'spectrum_pairs',
    excludeId ? [excludeId] : []
  );
}

export function createInitialSpectrumState(playerOrder, difficulty) {
  const isParty = playerOrder.length > 2;
  const scores = {};
  const tracks = {};
  for (const pid of playerOrder) {
    scores[pid] = 0;
    tracks[pid] = createEmptyTrack();
  }
  return {
    type: 'spectrum',
    matchId: 'sp-' + Date.now(),
    difficulty,
    isParty,
    hostUid: playerOrder[0],
    round: 1,
    totalRounds: isParty ? Math.max(4, playerOrder.length) : TOTAL_ROUNDS,
    scores,
    phase: 'picking',
    items: {},
    tracks,
    partyReactions: [], // group reactions from Host in 3–4P mode
    history: [],
  };
}

function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  return Object.values(val);
}

function clampRating(v) {
  const num = Number(v);
  if (Number.isNaN(num)) return null;
  return Math.max(MIN_VAL, Math.min(MAX_VAL, Math.round(num)));
}

function computeSpectrumScore(target, guess, attempt, lockedEarly) {
  const diff = Math.abs(target - guess);
  if (diff === 0) {
    if (attempt === 1) return { points: 15, label: 'First-Try Lucky Jackpot!' };
    if (attempt === 2) return { points: 12, label: 'Exact Hit on Guess 2!' };
    return { points: 10, label: 'Clutch Exact Hit!' };
  }
  let base = 0;
  let label = `Plot Twist (${diff} away)`;
  if (diff <= 2) {
    base = 6;
    label = `Bullseye! (${diff} away)`;
  } else if (diff <= 5) {
    base = 4;
    label = `Very Close! (${diff} away)`;
  } else if (diff <= 9) {
    base = 2;
    label = `Warm (${diff} away)`;
  }
  const earlyBonus = lockedEarly && diff <= 9 ? (attempt === 1 ? 2 : 1) : 0;
  return {
    points: base + earlyBonus,
    label: earlyBonus > 0 ? `${label} · +${earlyBonus} early` : label,
  };
}

function CardScaleStrip({ pair, difficulty, onInspectWord }) {
  if (!pair) return null;
  return (
    <div className="card-scale-strip">
      <div className="pole">
        <span className="pole-num">1</span>
        <WordChip
          word={pair.left.word}
          def={pair.left.def}
          example={pair.left.example}
          level={difficulty}
          onInspect={onInspectWord}
        />
      </div>
      <span className="pole-line" aria-hidden="true" />
      <div className="pole">
        <WordChip
          word={pair.right.word}
          def={pair.right.def}
          example={pair.right.example}
          level={difficulty}
          onInspect={onInspectWord}
        />
        <span className="pole-num">50</span>
      </div>
    </div>
  );
}

function NumberScalePicker({ value, onChange, leftWord, rightWord, label }) {
  const hasValue = typeof value === 'number';

  return (
    <div className={`number-picker ${hasValue ? 'is-set' : 'is-unset'}`}>
      <div className="number-picker-head">
        <span className="picker-label">{label}</span>
        <div className="picker-readout">
          <input
            type="number"
            min={MIN_VAL}
            max={MAX_VAL}
            placeholder="—"
            aria-label={label}
            className={`picker-big-input ${hasValue ? 'is-filled' : ''}`}
            value={hasValue ? value : ''}
            onChange={(e) => {
              if (e.target.value === '') {
                onChange(null);
              } else {
                onChange(clampRating(e.target.value));
              }
            }}
          />
          <span className="muted-tiny">/ 50</span>
        </div>
      </div>

      <input
        type="range"
        min={MIN_VAL}
        max={MAX_VAL}
        className={`spectrum-slider ${hasValue ? '' : 'is-untouched'}`}
        value={hasValue ? value : 25}
        onChange={(e) => onChange(Number(e.target.value))}
      />

      <div className="picker-scale-ends muted-tiny">
        <span>1 · {leftWord}</span>
        <span>50 · {rightWord}</span>
      </div>

      <div className="quick-stops">
        {QUICK_STOPS.map((n) => (
          <button
            key={n}
            type="button"
            className={`stop-pill ${value === n ? 'is-active' : ''}`}
            onClick={() => onChange(n)}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

function ItemDisplay({ item }) {
  if (!item) return null;
  const song = item.kind === 'song' ? item.songMeta : null;

  return (
    <div className="media-item-box">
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

function ScaleCompareBar({
  secretRating,
  finalGuess,
  personalRating,
  leftWord,
  rightWord,
  ownerName,
  guesserName,
}) {
  const toPct = (n) => ((Math.max(1, Math.min(50, n)) - MIN_VAL) / (MAX_VAL - MIN_VAL)) * 100;

  return (
    <div className="compare-bar-wrap">
      <div className="compare-bar-labels muted-tiny">
        <span>1 · {leftWord}</span>
        <span>50 · {rightWord}</span>
      </div>

      <div className="compare-lanes">
        <div className="compare-lane">
          <span className="lane-tag">{ownerName}</span>
          <div className="lane-rail">
            <span className="lane-dot dot-secret" style={{ left: `${toPct(secretRating)}%` }}>
              {secretRating}
            </span>
          </div>
        </div>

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

export function WordSpectrumGame({ room, uid, onInspectWord, onExitToLobby, onActivity }) {
  const game = room.game;
  const playerOrder = room.playerOrder;
  const isParty = Boolean(game.isParty || playerOrder.length > 2);
  const hostUid = game.hostUid || playerOrder[0];
  const amIHost = isParty && hostUid === uid;
  const partyGuessers = isParty ? playerOrder.filter((pid) => pid !== hostUid) : [];
  const opponentId = isParty ? hostUid : playerOrder.find((id) => id !== uid) || uid;
  const myName = room.players[uid]?.name || 'You';
  const oppName = room.players[opponentId]?.name || 'Friend';

  const scaleOptions = useMemo(() => getAllPairsForDifficulty(), []);

  // Phase 1 draft state (each player chooses their OWN scale + item + secret 1–50 rating!)
  const [scaleChoiceId, setScaleChoiceId] = useState(() => pickRandomPair().id);
  const [customLeft, setCustomLeft] = useState('');
  const [customRight, setCustomRight] = useState('');
  const [kind, setKind] = useState('text');
  const [titleDraft, setTitleDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [photoData, setPhotoData] = useState('');
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [photoInfo, setPhotoInfo] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [songInput, setSongInput] = useState('');
  const [myRatingDraft, setMyRatingDraft] = useState(null);

  // Phase 2 draft state
  const [activeTab, setActiveTab] = useState('guess');
  const [selectedGuesserUid, setSelectedGuesserUid] = useState(null);
  const [mySecret, setMySecret] = useState(null);
  const [guessDraft, setGuessDraft] = useState(null);
  const [selectedChip, setSelectedChip] = useState('');
  const [customHint, setCustomHint] = useState('');
  const [showRules, setShowRules] = useState(false);

  const myItem = game.items?.[uid] || null;
  const oppItem = game.items?.[opponentId] || null;
  const myTrack = game.tracks?.[uid] || createEmptyTrack();
  const oppTrack = game.tracks?.[opponentId] || createEmptyTrack();
  const myGuesses = normalizeList(myTrack.guesses);
  const myReactions = normalizeList(myTrack.reactions);
  const oppGuesses = normalizeList(oppTrack.guesses);
  const currentAttemptNum = myGuesses.length + 1;

  // Resolve the active scale for MY draft card
  const isCustomScale = scaleChoiceId === '__custom__';
  const selectedPair = useMemo(() => {
    if (isCustomScale) {
      return {
        id: 'custom-' + uid,
        left: {
          word: customLeft.trim() || 'Low',
          def: 'Custom scale chosen by player.',
          example: '',
        },
        right: {
          word: customRight.trim() || 'High',
          def: 'Custom scale chosen by player.',
          example: '',
        },
      };
    }
    return scaleOptions.find((p) => p.id === scaleChoiceId) || scaleOptions[0];
  }, [isCustomScale, customLeft, customRight, scaleOptions, scaleChoiceId, uid]);

  // Reset per-round local inputs when round changes
  useEffect(() => {
    setScaleChoiceId(pickRandomPair().id);
    setCustomLeft('');
    setCustomRight('');
    setKind('text');
    setTitleDraft('');
    setNoteDraft('');
    setPhotoData('');
    setPhotoUrlInput('');
    setPhotoInfo('');
    setPhotoError('');
    setSongInput('');
    setMyRatingDraft(null);
    setGuessDraft(null);
    setSelectedChip('');
    setCustomHint('');
    setActiveTab('guess');
    setSelectedGuesserUid(null);
  }, [game.matchId, game.round, game.difficulty]);

  // Clear guess draft whenever a new guess attempt unlocks
  useEffect(() => {
    if (myTrack.status === 'guessing') {
      setGuessDraft(null);
    }
  }, [myTrack.status, myGuesses.length]);

  // Broadcast live non-spoiler tabletop activity
  const partyHostNeedsReaction =
    isParty &&
    amIHost &&
    partyGuessers.some((pid) => game.tracks?.[pid]?.status === 'reacting');

  useEffect(() => {
    if (!onActivity) return;
    if (game.phase === 'picking') {
      if (isParty && !amIHost) {
        onActivity(`Waiting for ${room.players[hostUid]?.name || 'Host'}…`);
      } else if (myItem) {
        onActivity('Sealed secret card ✓');
      } else if (myRatingDraft !== null) {
        onActivity('Dialing secret rating…');
      } else if (kind === 'photo' && (photoData || photoUrlInput)) {
        onActivity('Choosing a photo…');
      } else if (kind === 'song' && songInput) {
        onActivity('Choosing a song…');
      } else if (titleDraft.trim()) {
        onActivity('Writing a card…');
      } else {
        onActivity('Choosing topic & scale…');
      }
      return;
    }
    if (game.phase === 'playing') {
      if (isParty && amIHost) {
        onActivity(
          partyHostNeedsReaction
            ? selectedChip || customHint.trim()
              ? 'Writing a reaction…'
              : 'Reading incoming guesses…'
            : 'Watching guessers…'
        );
      } else if (!isParty && oppTrack.status === 'reacting' && activeTab === 'react') {
        onActivity(selectedChip || customHint.trim() ? 'Writing a reaction…' : 'Reading your guess…');
      } else if (myTrack.status === 'guessing') {
        onActivity(
          guessDraft !== null
            ? `Locking Guess #${currentAttemptNum}…`
            : `Thinking on Guess #${currentAttemptNum}…`
        );
      } else if (myTrack.status === 'done') {
        onActivity('Finished guessing ✓');
      } else {
        onActivity('Waiting for reaction…');
      }
      return;
    }
    if (game.phase === 'reveal') {
      onActivity('Comparing reveals!');
    } else if (game.phase === 'finished') {
      onActivity('Viewing scoreboard');
    }
  }, [
    onActivity,
    isParty,
    amIHost,
    hostUid,
    room.players,
    partyHostNeedsReaction,
    game.phase,
    myItem,
    myRatingDraft,
    kind,
    photoData,
    photoUrlInput,
    songInput,
    titleDraft,
    oppTrack.status,
    activeTab,
    selectedChip,
    customHint,
    myTrack.status,
    guessDraft,
    currentAttemptNum,
  ]);

  // Smart auto-focus between Guess & React tabs
  useEffect(() => {
    if (game.phase !== 'playing') return;
    if (oppTrack.status === 'reacting' && myTrack.status !== 'guessing') {
      setActiveTab('react');
    } else if (myTrack.status === 'guessing' && oppTrack.status !== 'reacting') {
      setActiveTab('guess');
    }
  }, [game.phase, myTrack.status, oppTrack.status]);

  // Restore secret rating on refresh
  useEffect(() => {
    let active = true;
    loadPlayerSecret(room.code, uid).then((saved) => {
      if (!active) return;
      if (
        saved &&
        saved.game === 'spectrum' &&
        saved.matchId === game.matchId &&
        saved.round === game.round
      ) {
        setMySecret(saved);
      } else {
        setMySecret(null);
      }
    });
    return () => {
      active = false;
    };
  }, [room.code, uid, game.matchId, game.round]);

  // Automatically check incoming guesses against MY secret rating (supports both 2P simultaneous and 3–4P Host Spotlight!)
  const checkIncomingGuesses = async () => {
    if (game.phase !== 'playing') return;
    const guessersToCheck = isParty
      ? amIHost
        ? partyGuessers.filter((pid) => {
            const t = game.tracks?.[pid];
            return t && t.status === 'checking' && t.pendingGuess;
          })
        : []
      : oppTrack.status === 'checking' && oppTrack.pendingGuess
      ? [opponentId]
      : [];

    if (guessersToCheck.length === 0) return;

    let secret = mySecret;
    if (!secret || secret.round !== game.round || secret.matchId !== game.matchId) {
      secret = await loadPlayerSecret(room.code, uid);
    }
    if (!secret || typeof secret.rating !== 'number') return;

    const target = secret.rating;

    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'playing') return current;
      const nextTracks = { ...(current.game.tracks || {}) };
      const nextScores = { ...(current.game.scores || {}) };
      let changed = false;

      for (const gUid of guessersToCheck) {
        const track = nextTracks[gUid];
        if (!track || track.status !== 'checking' || !track.pendingGuess) continue;
        changed = true;
        const guessVal = clampRating(track.pendingGuess.value);
        const lockedEarly = Boolean(track.pendingGuess.lockedEarly);
        if (guessVal === null) continue;

        const prevGuesses = normalizeList(track.guesses);
        const attempt = prevGuesses.length + 1;
        const nextGuesses = [...prevGuesses, { value: guessVal, attempt }];
        const diff = Math.abs(target - guessVal);
        const isExact = diff === 0;
        const isDone = isExact || lockedEarly || attempt >= MAX_GUESSES;

        if (isDone) {
          const { points, label } = computeSpectrumScore(target, guessVal, attempt, lockedEarly);
          nextScores[gUid] = (nextScores[gUid] || 0) + points;
          nextTracks[gUid] = {
            ...track,
            status: 'done',
            guesses: nextGuesses,
            pendingGuess: null,
            exactHit: isExact,
            lockedEarly,
            secretRating: target,
            points,
            distance: diff,
            resultLabel: label,
          };
        } else {
          nextTracks[gUid] = {
            ...track,
            status: 'reacting',
            guesses: nextGuesses,
            pendingGuess: null,
          };
        }
      }

      if (!changed) return current;

      const activeTrackIds = current.game.isParty
        ? current.playerOrder.filter((pid) => pid !== current.game.hostUid)
        : current.playerOrder;
      const allDone = activeTrackIds.every((pid) => nextTracks[pid]?.status === 'done');

      const nextHistory = allDone
        ? [
            ...normalizeList(current.game.history),
            {
              round: current.game.round,
              results: activeTrackIds.map((pid) => {
                const ownerUid = current.game.isParty
                  ? current.game.hostUid
                  : current.playerOrder.find((id) => id !== pid) || pid;
                const ownerPair = current.game.items?.[ownerUid]?.pair;
                return {
                  guesserId: pid,
                  scaleLabel: ownerPair
                    ? `${ownerPair.left.word} ↔ ${ownerPair.right.word}`
                    : '',
                  points: nextTracks[pid]?.points || 0,
                  exactHit: Boolean(nextTracks[pid]?.exactHit),
                };
              }),
            },
          ]
        : normalizeList(current.game.history);

      return {
        ...current,
        game: {
          ...current.game,
          scores: nextScores,
          tracks: nextTracks,
          phase: allDone ? 'reveal' : 'playing',
          history: nextHistory,
        },
      };
    });
  };

  const partyCheckingSig = isParty
    ? partyGuessers
        .map((pid) => `${pid}:${game.tracks?.[pid]?.status}:${game.tracks?.[pid]?.pendingGuess?.value || ''}`)
        .join('|')
    : '';

  useEffect(() => {
    checkIncomingGuesses();
  }, [game.phase, oppTrack.status, oppTrack.pendingGuess, partyCheckingSig, mySecret]);

  const handlePhotoFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    try {
      const { dataUrl, kb } = await compressImageFile(file);
      setPhotoData(dataUrl);
      setPhotoUrlInput('');
      setPhotoInfo(`Ready (${kb} KB)`);
    } catch (err) {
      setPhotoError(err?.message || 'Could not process photo.');
    }
  };

  const handleApplyPhotoUrl = () => {
    const url = photoUrlInput.trim();
    if (!isSafeHttpUrl(url)) {
      setPhotoError('Please enter a valid http:// or https:// image link.');
      return;
    }
    setPhotoError('');
    setPhotoData(url);
    setPhotoInfo('Linked photo ready');
  };

  const hasValidScale = !isCustomScale || (customLeft.trim().length > 0 && customRight.trim().length > 0);
  const hasValidItem = () => {
    if (kind === 'text') return titleDraft.trim().length > 0;
    if (kind === 'photo') return Boolean(photoData);
    if (kind === 'song') return songInput.trim().length > 0;
    return false;
  };
  const canLockPick = hasValidScale && hasValidItem() && typeof myRatingDraft === 'number';

  const handleLockItem = async (e) => {
    e.preventDefault();
    if (!canLockPick) return;

    const rating = clampRating(myRatingDraft);
    const secretPayload = {
      game: 'spectrum',
      matchId: game.matchId,
      round: game.round,
      rating,
    };
    await savePlayerSecret(room.code, uid, secretPayload);
    setMySecret(secretPayload);

    const songMeta = kind === 'song' ? parseSongInput(songInput) : null;
    const chosenPair = {
      id: selectedPair.id,
      left: { ...selectedPair.left },
      right: { ...selectedPair.right },
    };
    const itemPayload = {
      kind,
      pair: chosenPair,
      title:
        titleDraft.trim().slice(0, 90) ||
        (kind === 'song' && songMeta?.provider === 'text' ? songMeta.label : ''),
      note: noteDraft.trim().slice(0, 140),
      imageData: kind === 'photo' ? photoData : '',
      songMeta,
    };

    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'picking') return current;
      const nextItems = {
        ...(current.game.items || {}),
        [uid]: itemPayload,
      };
      const readyToPlay = current.game.isParty
        ? Boolean(nextItems[current.game.hostUid])
        : current.playerOrder.every((pid) => Boolean(nextItems[pid]));
      const wordEntries = !isCustomScale
        ? [
            { ...chosenPair.left, level: current.game.difficulty },
            { ...chosenPair.right, level: current.game.difficulty },
          ]
        : [];
      return {
        ...current,
        wordbook:
          wordEntries.length > 0
            ? mergeWordsIntoWordbook(current.wordbook, wordEntries)
            : current.wordbook,
        game: {
          ...current.game,
          items: nextItems,
          phase: readyToPlay ? 'playing' : 'picking',
        },
      };
    });
  };

  const handleSubmitGuess = async (lockedEarly = false) => {
    if (myTrack.status !== 'guessing' || typeof guessDraft !== 'number') return;
    const val = clampRating(guessDraft);
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'playing') return current;
      const track = current.game.tracks?.[uid] || createEmptyTrack();
      if (track.status !== 'guessing') return current;
      return {
        ...current,
        game: {
          ...current.game,
          tracks: {
            ...(current.game.tracks || {}),
            [uid]: {
              ...track,
              status: 'checking',
              pendingGuess: { value: val, lockedEarly },
            },
          },
        },
      };
    });
  };

  const handleSendReaction = async (e, overrideTargetUid = null) => {
    e.preventDefault();
    const chip = selectedChip;
    const text = customHint.trim().slice(0, 120);
    if (!chip && !text) return;

    const targetUid = isParty ? overrideTargetUid || activeReplyUid : opponentId;
    if (!targetUid) return;

    setSelectedChip('');
    setCustomHint('');

    await updateRoomPublic(room.code, (current) => {
      if (!current?.game || current.game.phase !== 'playing') return current;
      const nextTracks = { ...(current.game.tracks || {}) };
      const track = nextTracks[targetUid];
      if (!track || track.status !== 'reacting') return current;

      const prevReactions = normalizeList(track.reactions);
      const attempt = normalizeList(track.guesses).length;
      nextTracks[targetUid] = {
        ...track,
        status: 'guessing',
        reactions: [...prevReactions, { attempt, chip, text }],
      };

      return {
        ...current,
        game: {
          ...current.game,
          tracks: nextTracks,
        },
      };
    });
    if (!isParty && myTrack.status === 'guessing') {
      setActiveTab('guess');
    }
  };

  const handleSavePersonalTaste = async (val) => {
    const clean = clampRating(val);
    if (clean === null) return;
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game) return current;
      const track = current.game.tracks?.[uid];
      if (!track) return current;
      return {
        ...current,
        game: {
          ...current.game,
          tracks: {
            ...(current.game.tracks || {}),
            [uid]: {
              ...track,
              personalRating: clean,
            },
          },
        },
      };
    });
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
      const nextTracks = {};
      for (const pid of current.playerOrder) nextTracks[pid] = createEmptyTrack();
      const nextRound = current.game.round + 1;
      const nextHostUid = current.playerOrder[(nextRound - 1) % current.playerOrder.length];
      return {
        ...current,
        game: {
          ...current.game,
          round: nextRound,
          hostUid: nextHostUid,
          phase: 'picking',
          items: {},
          tracks: nextTracks,
        },
      };
    });
  };

  const handlePlayAgain = async () => {
    await updateRoomPublic(room.code, (current) => {
      const promoted = promoteSpectators(current);
      return {
        ...promoted,
        game: createInitialSpectrumState(promoted.playerOrder, promoted.difficulty),
      };
    });
  };

  const myScore = game.scores?.[uid] || 0;
  const oppScore = game.scores?.[opponentId] || 0;
  const hostName = room.players[hostUid]?.name || 'Host';
  const hostItem = game.items?.[hostUid] || null;

  const partyPendingCheck =
    isParty &&
    amIHost &&
    partyGuessers.some((pid) => game.tracks?.[pid]?.status === 'checking');
  const partyWaitingReaction = isParty
    ? partyGuessers.filter((pid) => game.tracks?.[pid]?.status === 'reacting')
    : [];
  const activeReplyUid =
    isParty && amIHost
      ? selectedGuesserUid && partyWaitingReaction.includes(selectedGuesserUid)
        ? selectedGuesserUid
        : partyWaitingReaction[0] || null
      : null;

  const replyTrack = activeReplyUid ? game.tracks?.[activeReplyUid] || createEmptyTrack() : null;
  const replyGuesses = replyTrack ? normalizeList(replyTrack.guesses) : [];
  const replyLatestGuess = replyGuesses[replyGuesses.length - 1]?.value;
  const replyPrevGuess =
    replyGuesses.length >= 2 ? replyGuesses[replyGuesses.length - 2]?.value : null;
  let replyCoachText = '';
  if (mySecret && typeof replyLatestGuess === 'number') {
    const diff = replyLatestGuess - mySecret.rating;
    const abs = Math.abs(diff);
    const dir = diff > 0 ? `${abs} too high` : `${abs} too low`;
    const wentWrongWay =
      replyPrevGuess !== null &&
      Math.abs(replyLatestGuess - mySecret.rating) > Math.abs(replyPrevGuess - mySecret.rating);
    replyCoachText = `${dir}${wentWrongWay ? ' · moved further away' : ''}`;
  }
  const replyTargetName = activeReplyUid ? room.players[activeReplyUid]?.name || 'Player' : '';

  const oppLatestGuess = oppGuesses[oppGuesses.length - 1]?.value;
  const oppPrevGuess = oppGuesses.length >= 2 ? oppGuesses[oppGuesses.length - 2]?.value : null;
  let privateCoachText = '';
  if (mySecret && typeof oppLatestGuess === 'number') {
    const diff = oppLatestGuess - mySecret.rating;
    const abs = Math.abs(diff);
    const dir = diff > 0 ? `${abs} too high` : `${abs} too low`;
    const wentWrongWay =
      oppPrevGuess !== null &&
      Math.abs(oppLatestGuess - mySecret.rating) > Math.abs(oppPrevGuess - mySecret.rating);
    privateCoachText = `${dir}${wentWrongWay ? ' · moved further away' : ''}`;
  }

  return (
    <section className="card game-stage spectrum-calm">
      {/* Tabletop Stage Header */}
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="calm-game-name">Taste Scale</span>
          <div
            className="round-pips"
            aria-label={`Round ${Math.min(game.round, game.totalRounds)} of ${game.totalRounds}`}
          >
            {Array.from({ length: game.totalRounds }).map((_, i) => (
              <span
                key={i}
                className={`round-pip ${
                  i + 1 < game.round ? 'is-done' : i + 1 === game.round ? 'is-current' : ''
                }`}
              />
            ))}
          </div>
          {!isParty ? (
            <div className="score-plaque">
              <span>{myName}</span>
              <strong>{myScore}</strong>
              <span className="score-dash">–</span>
              <strong>{oppScore}</strong>
              <span>{oppName}</span>
            </div>
          ) : (
            <span className="pill pill-warm">Host: {hostName}</span>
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
          <strong>How to play:</strong> Each player picks their <strong>own 1–50 scale</strong>,
          shares something (text, photo, or song), and seals their honest rating. Then guess each
          other’s number in up to <strong>3 tries</strong> with playful reactions and hints between
          misses.
          <br />
          <strong>Points:</strong> Exact Hit = 15 (1st) / 12 (2nd) / 10 (3rd). Close final guess:
          ±2 = 6 · ±5 = 4 · ±9 = 2 (+2/+1 if locked early).
        </div>
      )}

      {isParty && game.phase !== 'finished' && (
        <div className="role-banner">
          {playerOrder.map((pid) => (
            <span key={pid}>
              <strong>{room.players[pid]?.name}:</strong> {game.scores?.[pid] || 0} pts
            </span>
          ))}
        </div>
      )}

      {/* PHASE 1: PICK & RATE (2P SIDE-BY-SIDE OR 3–4P HOST SPOTLIGHT) */}
      {game.phase === 'picking' &&
        (isParty && !amIHost ? (
          <div className="waiting-box">
            <div className="mystery-emblem">⚜</div>
            <h3 className="display-title reveal-word">{hostName} is Hosting Round {game.round}</h3>
            <p className="muted-text">
              {room.activity?.[hostUid]?.text || `${hostName} is picking a scale & secret rating…`}
            </p>
            <p className="muted-tiny">
              As soon as {hostName} seals their card, everyone races to guess their 1–50 rating!
            </p>
          </div>
        ) : (
          <div className={isParty ? 'stack-md' : 'pick-table-grid'}>
          <div className="pick-my-side">
            {myItem ? (
              <div className="waiting-box">
                <span className="pill pill-success">
                  Sealed · Secret Rating {mySecret?.rating} / 50
                </span>
                <CardScaleStrip
                  pair={myItem.pair}
                  difficulty={game.difficulty}
                  onInspectWord={onInspectWord}
                />
                <ItemDisplay item={myItem} />
                <p className="muted-text">
                  Waiting for <strong>{oppName}</strong> to seal their card…
                </p>
              </div>
            ) : (
              <form className="guided-flow" onSubmit={handleLockItem}>
                {/* STEP 1: CHOOSE YOUR OWN SCALE */}
                <div className="guided-step">
                  <div className="step-heading">
                    <span className="step-num">1</span>
                    <span>Pick your scale</span>
                  </div>
                  <div className="inline-form">
                    <select
                      className="input"
                      aria-label="Pick your scale"
                      value={scaleChoiceId}
                      onChange={(e) => setScaleChoiceId(e.target.value)}
                    >
                      {scaleOptions.map((p) => (
                        <option key={p.id} value={p.id}>
                          1 {p.left.word} ↔ 50 {p.right.word}
                        </option>
                      ))}
                      <option value="__custom__">Write my own custom scale…</option>
                    </select>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      title="Pick a random English scale"
                      onClick={() => setScaleChoiceId(pickRandomPair(scaleChoiceId).id)}
                    >
                      Random
                    </button>
                  </div>

                  {isCustomScale ? (
                    <div className="inline-form">
                      <input
                        type="text"
                        className="input"
                        placeholder="1 word (e.g. Overrated)"
                        maxLength={24}
                        value={customLeft}
                        onChange={(e) => setCustomLeft(e.target.value)}
                      />
                      <input
                        type="text"
                        className="input"
                        placeholder="50 word (e.g. Masterpiece)"
                        maxLength={24}
                        value={customRight}
                        onChange={(e) => setCustomRight(e.target.value)}
                      />
                    </div>
                  ) : (
                    <CardScaleStrip
                      pair={selectedPair}
                      difficulty={game.difficulty}
                      onInspectWord={onInspectWord}
                    />
                  )}
                </div>

                {/* STEP 2: SHARE SOMETHING */}
                <div className="guided-step">
                  <div className="step-heading">
                    <span className="step-num">2</span>
                    <span>Share something to rate</span>
                  </div>

                  <div className="segmented media-seg">
                    {[
                      { id: 'text', label: 'Text' },
                      { id: 'photo', label: 'Photo' },
                      { id: 'song', label: 'Song' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`seg-btn ${kind === t.id ? 'is-active' : ''}`}
                        onClick={() => setKind(t.id)}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {kind === 'text' && (
                    <div className="stack-sm">
                      <input
                        type="text"
                        className="input"
                        placeholder="An item, experience, movie, or person..."
                        maxLength={90}
                        value={titleDraft}
                        onChange={(e) => setTitleDraft(e.target.value)}
                      />
                      <input
                        type="text"
                        className="input"
                        placeholder="Optional short note (keep your rating secret)"
                        maxLength={140}
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                      />
                    </div>
                  )}

                  {kind === 'photo' && (
                    <div className="stack-sm">
                      <div className="inline-form">
                        <label className="btn btn-secondary btn-sm file-btn">
                          Choose Photo
                          <input type="file" accept="image/*" hidden onChange={handlePhotoFileChange} />
                        </label>
                        <input
                          type="url"
                          className="input"
                          placeholder="Or paste an image link (https://...)"
                          value={photoUrlInput}
                          onChange={(e) => setPhotoUrlInput(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={handleApplyPhotoUrl}
                          disabled={!photoUrlInput.trim()}
                        >
                          Load
                        </button>
                      </div>
                      {photoInfo && <span className="muted-tiny">{photoInfo}</span>}
                      {photoError && <span className="error-text">{photoError}</span>}
                      {photoData && (
                        <div className="media-photo-wrap">
                          <img src={photoData} alt="Preview" className="media-photo" />
                        </div>
                      )}
                      <input
                        type="text"
                        className="input"
                        placeholder="Optional caption"
                        maxLength={90}
                        value={titleDraft}
                        onChange={(e) => setTitleDraft(e.target.value)}
                      />
                    </div>
                  )}

                  {kind === 'song' && (
                    <div className="stack-sm">
                      <input
                        type="text"
                        className="input"
                        placeholder="YouTube / Spotify link, or 'Song Title – Artist'"
                        maxLength={240}
                        value={songInput}
                        onChange={(e) => setSongInput(e.target.value)}
                      />
                      <input
                        type="text"
                        className="input"
                        placeholder="Optional note or title"
                        maxLength={90}
                        value={titleDraft}
                        onChange={(e) => setTitleDraft(e.target.value)}
                      />
                    </div>
                  )}
                </div>

                {/* STEP 3: SECRET RATING */}
                <div className="guided-step">
                  <div className="step-heading">
                    <span className="step-num">3</span>
                    <span>Choose your honest secret rating</span>
                  </div>

                  <NumberScalePicker
                    label="Secret Rating (1–50)"
                    value={myRatingDraft}
                    onChange={setMyRatingDraft}
                    leftWord={selectedPair.left.word}
                    rightWord={selectedPair.right.word}
                  />
                </div>

                <button type="submit" className="btn btn-primary btn-lg btn-full" disabled={!canLockPick}>
                  {!hasValidScale
                    ? 'Step 1: Enter both words for your custom scale'
                    : !hasValidItem()
                    ? 'Step 2: Add your text, photo, or song'
                    : myRatingDraft === null
                    ? 'Step 3: Pick a number (1–50) above'
                    : `Seal Card & Secret Rating (${myRatingDraft})`}
                </button>
              </form>
            )}
          </div>

          {/* Friend's Wax-Sealed Face-Down Card (2P mode) */}
          {!isParty && (
            <div className={`mystery-seat-card ${oppItem ? 'is-ready' : ''}`}>
              <div className="mystery-card-back">
                <div className="mystery-emblem">{oppItem ? '✓' : '⚜'}</div>
                <div className="mystery-name">{oppName}’s Card</div>
                <div className="mystery-status">
                  {oppItem ? (
                    <span className="pill pill-success">Wax-Sealed &amp; Ready</span>
                  ) : (
                    <span className="seat-activity">
                      <span className="live-pulse is-opp" />
                      <span>{room.activity?.[opponentId]?.text || 'Preparing a card…'}</span>
                    </span>
                  )}
                </div>
                <p className="muted-tiny center-text">
                  {oppItem
                    ? 'Reveals as soon as you seal yours!'
                    : 'Face-down until both cards are sealed.'}
                </p>
              </div>
            </div>
          )}
        </div>
        ))}

      {/* PHASE 2: PLAYING (2P SINGLE-FOCUS SWITCHER OR 3–4P HOST SPOTLIGHT) */}
      {game.phase === 'playing' && (
        <div className="guided-flow">
          {!isParty && (
            <div className="task-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'guess'}
                className={`task-tab ${activeTab === 'guess' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('guess')}
              >
                <span>Guess {oppName}</span>
                <span className="tab-status">
                  {myTrack.status === 'done'
                    ? '✓ Done'
                    : myTrack.status === 'guessing'
                    ? `Try ${currentAttemptNum}/${MAX_GUESSES}`
                    : 'Waiting'}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'react'}
                className={`task-tab ${activeTab === 'react' ? 'is-active' : ''} ${
                  oppTrack.status === 'reacting' ? 'needs-attention' : ''
                }`}
                onClick={() => setActiveTab('react')}
              >
                <span>React to {oppName}</span>
                <span className="tab-status">
                  {oppTrack.status === 'reacting'
                    ? '● Your turn'
                    : oppTrack.status === 'done'
                    ? '✓ Done'
                    : 'Waiting'}
                </span>
              </button>
            </div>
          )}

          {((!isParty && oppTrack.status === 'checking') || partyPendingCheck) && (
            <div className="notice-strip">
              Checking incoming guess…{' '}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={checkIncomingGuesses}
              >
                Check Now
              </button>
            </div>
          )}

          {isParty && amIHost ? (
            <div className="focus-pane">
              <div className="pane-intro">
                <div className="secret-summary-row">
                  <span className="muted-tiny">Your Host Card</span>
                  <span className="pill pill-warm">Your Secret: {mySecret?.rating} / 50</span>
                </div>
                <CardScaleStrip
                  pair={hostItem?.pair}
                  difficulty={game.difficulty}
                  onInspectWord={onInspectWord}
                />
                <ItemDisplay item={hostItem} />
              </div>

              <div className="trail-box">
                <div className="trail-heading">
                  Table Guesses{' '}
                  {partyWaitingReaction.length > 0
                    ? `(${partyWaitingReaction.length} waiting for your reply)`
                    : ''}
                </div>
                <div className="compact-log">
                  {partyGuessers.map((pid) => {
                    const t = game.tracks?.[pid] || createEmptyTrack();
                    const gs = normalizeList(t.guesses);
                    const latest = gs[gs.length - 1]?.value;
                    const needsReply = t.status === 'reacting';
                    const isActiveTarget = pid === activeReplyUid;
                    const diffStr =
                      mySecret && typeof latest === 'number'
                        ? latest === mySecret.rating
                          ? 'EXACT HIT!'
                          : latest > mySecret.rating
                          ? `${latest - mySecret.rating} too high`
                          : `${mySecret.rating - latest} too low`
                        : '';
                    return (
                      <div
                        key={pid}
                        className={`history-row ${needsReply ? 'is-reply-target' : ''} ${
                          isActiveTarget ? 'is-active-reply' : ''
                        }`}
                        onClick={() => {
                          if (needsReply) {
                            setSelectedGuesserUid(pid);
                            setSelectedChip('');
                            setCustomHint('');
                          }
                        }}
                        role={needsReply ? 'button' : undefined}
                        tabIndex={needsReply ? 0 : undefined}
                        onKeyDown={(e) => {
                          if (needsReply && e.key === 'Enter') {
                            setSelectedGuesserUid(pid);
                            setSelectedChip('');
                            setCustomHint('');
                          }
                        }}
                      >
                        <span>
                          <strong>{room.players[pid]?.name}</strong>
                          {gs.length > 0 ? `: ${gs.map((g) => g.value).join(' → ')}` : ': Thinking…'}
                          {diffStr && t.status !== 'done' ? (
                            <span className="muted-tiny"> ({diffStr})</span>
                          ) : null}
                        </span>
                        <span>
                          {t.status === 'done' ? (
                            <span className="pill pill-success">✓ +{t.points} pts</span>
                          ) : needsReply ? (
                            <span className={`pill ${isActiveTarget ? 'pill-accent' : 'pill-warm'}`}>
                              {isActiveTarget ? 'Replying…' : '● Reply'}
                            </span>
                          ) : (
                            <span className="muted-tiny">Guessing…</span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {activeReplyUid ? (
                <form
                  className="stack-md"
                  onSubmit={(e) => handleSendReaction(e, activeReplyUid)}
                >
                  <div className="coach-bar">
                    <strong>
                      Reply to {replyTargetName} (guessed {replyLatestGuess})
                    </strong>
                    <span>{replyCoachText}</span>
                  </div>

                  <div className="stack-sm">
                    <span className="muted-tiny">
                      Tap a reaction, write a short hint for {replyTargetName}, or both:
                    </span>
                    <div className="starter-chips">
                      {REACTION_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          className={`starter-chip ${selectedChip === chip ? 'is-picked' : ''}`}
                          onClick={() => setSelectedChip((prev) => (prev === chip ? '' : chip))}
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="inline-form">
                    <input
                      type="text"
                      className="input"
                      placeholder={`Optional hint for ${replyTargetName} (don't say the number)...`}
                      maxLength={120}
                      value={customHint}
                      onChange={(e) => setCustomHint(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={!selectedChip && !customHint.trim()}
                    >
                      Send to {replyTargetName}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="waiting-box">
                  <p className="muted-text">
                    Waiting for players to submit their next guess…
                  </p>
                </div>
              )}
            </div>
          ) : activeTab === 'guess' || (isParty && !amIHost) ? (
            <div className="focus-pane">
              <div className="pane-intro">
                <span className="muted-tiny">{oppName}’s scale &amp; pick</span>
                <CardScaleStrip
                  pair={oppItem?.pair}
                  difficulty={game.difficulty}
                  onInspectWord={onInspectWord}
                />
                <ItemDisplay item={oppItem} />
              </div>

              {myGuesses.length > 0 && (
                <div className="timeline-box">
                  {myGuesses.map((g) => {
                    const reaction = myReactions.find((r) => r.attempt === g.attempt);
                    return (
                      <div key={g.attempt} className="timeline-row">
                        <div className="timeline-guess">
                          <span className="muted-tiny">Guess {g.attempt}</span>
                          <strong>{g.value}</strong>
                        </div>
                        {reaction && (
                          <div className="timeline-react">
                            {reaction.chip && <span className="pill pill-soft">{reaction.chip}</span>}
                            {reaction.text && <span>“{reaction.text}”</span>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {myTrack.status === 'guessing' && (
                <div className="stack-md">
                  <NumberScalePicker
                    label={`Your Guess #${currentAttemptNum} of ${MAX_GUESSES}`}
                    value={guessDraft}
                    onChange={setGuessDraft}
                    leftWord={oppItem?.pair?.left?.word || '1'}
                    rightWord={oppItem?.pair?.right?.word || '50'}
                  />

                  <div className="primary-action-row">
                    <button
                      type="button"
                      className="btn btn-primary btn-lg"
                      disabled={guessDraft === null}
                      onClick={() => handleSubmitGuess(false)}
                    >
                      {guessDraft === null
                        ? 'Pick a number (1–50)'
                        : currentAttemptNum < MAX_GUESSES
                        ? `Submit Guess #${currentAttemptNum} (${guessDraft})`
                        : `Submit Final Guess (${guessDraft})`}
                    </button>

                    {currentAttemptNum < MAX_GUESSES && guessDraft !== null && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleSubmitGuess(true)}
                      >
                        Lock In Early (+{currentAttemptNum === 1 ? 2 : 1} bonus)
                      </button>
                    )}
                  </div>
                </div>
              )}

              {myTrack.status === 'checking' && (
                <p className="muted-text center-text">Checking your guess…</p>
              )}

              {myTrack.status === 'reacting' && (
                <div className="waiting-box">
                  <p>
                    Sent Guess #{myGuesses.length} (
                    <strong>{myGuesses[myGuesses.length - 1]?.value}</strong>). Waiting for{' '}
                    <strong>{oppName}</strong>’s reaction…
                  </p>
                  {!isParty && oppTrack.status === 'reacting' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setActiveTab('react')}
                    >
                      React to {oppName}’s Guess →
                    </button>
                  )}
                </div>
              )}

              {myTrack.status === 'done' && (
                <div className="waiting-box">
                  <span className="pill pill-success">
                    {myTrack.resultLabel} · +{myTrack.points} pts
                  </span>
                  <p className="muted-text">
                    {oppName}’s rating was <strong>{myTrack.secretRating}</strong>. Waiting for{' '}
                    {isParty ? 'the other players' : oppName} to finish…
                  </p>
                  {!isParty && oppTrack.status === 'reacting' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setActiveTab('react')}
                    >
                      React to {oppName}’s Guess →
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="focus-pane">
              <div className="pane-intro">
                <div className="secret-summary-row">
                  <span className="muted-tiny">Your card</span>
                  <span className="pill pill-warm">Your Secret: {mySecret?.rating} / 50</span>
                </div>
                <CardScaleStrip
                  pair={myItem?.pair}
                  difficulty={game.difficulty}
                  onInspectWord={onInspectWord}
                />
                <ItemDisplay item={myItem} />
              </div>

              {oppTrack.status === 'reacting' ? (
                <form className="stack-md" onSubmit={handleSendReaction}>
                  <div className="coach-bar">
                    <strong>
                      {oppName} guessed {oppLatestGuess}
                    </strong>
                    <span>{privateCoachText}</span>
                  </div>

                  <div className="stack-sm">
                    <span className="muted-tiny">Tap a reaction, write a hint, or both:</span>
                    <div className="starter-chips">
                      {REACTION_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          className={`starter-chip ${selectedChip === chip ? 'is-picked' : ''}`}
                          onClick={() => setSelectedChip((prev) => (prev === chip ? '' : chip))}
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="inline-form">
                    <input
                      type="text"
                      className="input"
                      placeholder="Optional short hint (don't say the number)..."
                      maxLength={120}
                      value={customHint}
                      onChange={(e) => setCustomHint(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={!selectedChip && !customHint.trim()}
                    >
                      Send
                    </button>
                  </div>
                </form>
              ) : (
                <div className="waiting-box">
                  <p className="muted-text">
                    {oppTrack.status === 'done'
                      ? `${oppName} finished guessing yours (+${oppTrack.points} pts).`
                      : `${oppName} is thinking on Guess #${oppGuesses.length + 1}…`}
                  </p>
                  {myTrack.status === 'guessing' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setActiveTab('guess')}
                    >
                      ← Back to Guessing {oppName}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* PHASE 3: REVEAL & TASTE COMPARISON */}
      {game.phase === 'reveal' && (
        <div className="reveal-stack">
          <div className="reveal-compare-grid">
            {(isParty
              ? partyGuessers.map((gUid) => ({
                  ownerId: hostUid,
                  guesserId: gUid,
                  item: hostItem,
                  track: game.tracks?.[gUid] || createEmptyTrack(),
                  isMineToRate: gUid === uid,
                }))
              : [
                  { ownerId: opponentId, guesserId: uid, item: oppItem, track: myTrack, isMineToRate: true },
                  { ownerId: uid, guesserId: opponentId, item: myItem, track: oppTrack, isMineToRate: false },
                ]
            ).map(({ ownerId, guesserId, item, track, isMineToRate }) => {
              const ownerName = room.players[ownerId]?.name || 'Player';
              const guesserName = room.players[guesserId]?.name || 'Player';
              const gList = normalizeList(track.guesses);
              const finalGuess = gList[gList.length - 1]?.value;
              const hasPersonal = typeof track.personalRating === 'number';
              const tasteGap = hasPersonal
                ? Math.abs((track.secretRating ?? 25) - track.personalRating)
                : null;
              const leftWord = item?.pair?.left?.word || '1';
              const rightWord = item?.pair?.right?.word || '50';

              return (
                <div key={`${ownerId}-${guesserId}`} className="reveal-item-card">
                  <div className="secret-word-top">
                    <span className="muted-tiny">{ownerName}’s Card</span>
                    <span className="pill pill-success">
                      {guesserName} +{track.points} pts
                    </span>
                  </div>

                  <ItemDisplay item={item} />

                  <div className="reveal-sub-headline">{track.resultLabel}</div>

                  <ScaleCompareBar
                    secretRating={track.secretRating}
                    finalGuess={finalGuess}
                    personalRating={track.personalRating}
                    leftWord={leftWord}
                    rightWord={rightWord}
                    ownerName={ownerName}
                    guesserName={guesserName}
                  />

                  <div className="muted-tiny">
                    Guesses: {gList.map((g) => g.value).join(' → ')}
                    {tasteGap !== null && (
                      <>
                        {' · '}
                        <strong>
                          {tasteGap <= 4
                            ? 'Twin tastes!'
                            : tasteGap <= 12
                            ? 'Similar taste'
                            : `${tasteGap} pts apart`}
                        </strong>
                      </>
                    )}
                  </div>

                  {isMineToRate && (
                    <div className="taste-compare-inline">
                      <span className="muted-tiny">
                        Compare taste — what would <strong>you</strong> rate {ownerName}’s pick?
                      </span>
                      <div className="taste-slider-row">
                        <input
                          type="range"
                          min={MIN_VAL}
                          max={MAX_VAL}
                          className="spectrum-slider is-personal"
                          value={hasPersonal ? track.personalRating : 25}
                          onChange={(e) => handleSavePersonalTaste(Number(e.target.value))}
                        />
                        <span className="taste-num">
                          {hasPersonal ? track.personalRating : '—'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="summary-actions center-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={handleNextRound}>
              {game.round >= game.totalRounds
                ? 'See Final Scoreboard'
                : `Next Round (${game.round + 1} / ${game.totalRounds})`}
            </button>
          </div>
        </div>
      )}

      {/* PHASE 4: FINAL SCOREBOARD */}
      {game.phase === 'finished' && (
        <div className="summary-box">
          {!isParty ? (
            <>
              <span className="pill pill-warm">
                {myScore === oppScore
                  ? 'Honorable Draw!'
                  : myScore > oppScore
                  ? 'Victory at the Table!'
                  : `${oppName} Claims the Crown!`}
              </span>
              <h3 className="display-title summary-score">
                {myName} {myScore} – {oppScore} {oppName}
              </h3>
            </>
          ) : (
            <>
              <span className="pill pill-warm">Final Table Standings</span>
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
            </>
          )}

          <div className="history-list">
            {normalizeList(game.history).map((item) => (
              <div key={item.round} className="history-row">
                <div>
                  <div className="history-pair">
                    <strong>Round {item.round}</strong>
                  </div>
                  <div className="muted-tiny">
                    {normalizeList(item.results)
                      .map(
                        (r) =>
                          `${room.players[r.guesserId]?.name}: +${r.points}${
                            r.exactHit ? ' 🎯' : ''
                          }${r.scaleLabel ? ` (${r.scaleLabel})` : ''}`
                      )
                      .join(' · ')}
                  </div>
                </div>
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
      )}
    </section>
  );
}
