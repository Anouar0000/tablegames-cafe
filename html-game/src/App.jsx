import React, { useEffect, useMemo, useState } from 'react';
import { GAMES_CATALOG } from './data/englishPacks';
import {
  MAX_ROOM_PLAYERS,
  clearPendingActivity,
  createRoom,
  getSyncMode,
  initSession,
  joinRoom,
  leaveRoom,
  normalizeCode,
  promoteSpectators,
  sendChatMessage,
  setPlayerActivity,
  subscribeRoom,
  updateRoomPublic,
} from './lib/roomStore';
import { WordModal } from './components/WordModal';
import { ChatPanel } from './components/ChatPanel';
import { SpectatorStage } from './components/SpectatorStage';
import { GameEmblem } from './components/TabletopArt';
import { AvatarPicker, PlayerAvatar, PlayerLogoIcon } from './components/PlayerAvatar';
import {
  ThemeMenu,
  applyPaletteToDocument,
  loadSavedPalette,
  THEME_PRESETS,
} from './components/ThemeMenu';
import { WordSpectrumGame, createInitialSpectrumState } from './games/WordSpectrumGame';
import { SecretWordGame, createInitialTabooState } from './games/SecretWordGame';
import { WordDuelGame, createInitialWordDuelState } from './games/WordDuelGame';
import { GuessWhoGame, createInitialGuessWhoState } from './games/GuessWhoGame';
import { WordGridGame, createInitialWordGridState } from './games/WordGridGame';
import { BluffCardsGame, createInitialBluffState } from './games/BluffCardsGame';
import { LiarsTavernGame, createInitialLiarsTavernState } from './games/LiarsTavernGame';
import {
  ExplodingCatsGame,
  createInitialExplodingCatsState,
} from './games/ExplodingCatsGame';
import {
  CafeEscapeGame,
  createInitialCafeEscapeState,
} from './games/CafeEscapeGame';
import {
  isSoundMuted,
  subscribeSoundMute,
  toggleSoundMuted,
} from './lib/soundFx';

const ACTIVE_ROOM_KEY = 'wordparlor_active_room';
const SAVED_NAME_KEY = 'wordparlor_nickname';
const SAVED_AVATAR_KEY = 'wordparlor_avatar';
const THEME_KEY = 'tablegames_theme';

function safeStorageGet(storage, key, fallback = '') {
  try {
    return storage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function safeStorageSet(storage, key, value) {
  try {
    storage.setItem(key, value);
  } catch {
    // Ignore storage quota/privacy mode restrictions
  }
}

function safeStorageRemove(storage, key) {
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage restrictions
  }
}

export default function App() {
  const [uid, setUid] = useState(null);
  const [syncMode, setSyncMode] = useState(getSyncMode());
  const [bootError, setBootError] = useState('');
  const [palette, setPalette] = useState(() => loadSavedPalette());
  const [soundMuted, setSoundMutedState] = useState(() => isSoundMuted());

  useEffect(() => subscribeSoundMute(setSoundMutedState), []);

  const [nickname, setNickname] = useState(() => safeStorageGet(sessionStorage, SAVED_NAME_KEY, ''));
  const [avatar, setAvatar] = useState(() => safeStorageGet(sessionStorage, SAVED_AVATAR_KEY, ''));
  const [joinCode, setJoinCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return normalizeCode(params.get('room') || '');
  });
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const [roomCode, setRoomCode] = useState(() => safeStorageGet(sessionStorage, ACTIVE_ROOM_KEY, ''));
  const [room, setRoom] = useState(null);

  const [inspectedWord, setInspectedWord] = useState(null);
  const [copiedNotice, setCopiedNotice] = useState('');

  const [inviteFromUrl, setInviteFromUrl] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return normalizeCode(params.get('room') || '');
  });

  useEffect(() => {
    applyPaletteToDocument(palette);
  }, [palette]);

  useEffect(() => {
    initSession()
      .then((res) => {
        setUid(res.uid);
        setSyncMode(res.mode);
      })
      .catch((err) => {
        setBootError(err?.message || 'Could not start session.');
      });
  }, []);

  useEffect(() => {
    if (!roomCode || !uid) {
      setRoom(null);
      return;
    }
    const unsub = subscribeRoom(roomCode, (nextRoom) => {
      if (!nextRoom || !nextRoom.players?.[uid]) {
        setRoom(null);
        setRoomCode('');
        safeStorageRemove(sessionStorage, ACTIVE_ROOM_KEY);
        return;
      }
      setRoom(nextRoom);
    });
    return unsub;
  }, [roomCode, uid]);

  const myName = room?.players?.[uid]?.name || nickname || 'Player';
  const myAvatar = room?.players?.[uid]?.avatar || avatar || '';
  const playersList = room ? room.playerOrder.map((id) => room.players[id]).filter(Boolean) : [];
  const spectatorsList = room
    ? (room.spectatorOrder || []).map((id) => room.players[id]).filter(Boolean)
    : [];
  const isSpectator = Boolean(room && !room.playerOrder.includes(uid));
  const playerCount = playersList.length;
  const hasTwoPlayers = playerCount >= 2;
  const opponent = playersList.find((p) => p.uid !== uid) || null;

  const inviteUrl = useMemo(() => {
    if (!roomCode) return '';
    const url = new URL(window.location.href);
    url.search = `?room=${roomCode}`;
    return url.toString();
  }, [roomCode]);

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!uid) return;
    const cleanName = nickname.trim();
    setFormError('');
    setBusy(true);
    try {
      if (cleanName) safeStorageSet(sessionStorage, SAVED_NAME_KEY, cleanName);
      safeStorageSet(sessionStorage, SAVED_AVATAR_KEY, avatar);
      const { code } = await createRoom(uid, cleanName, avatar);
      safeStorageSet(sessionStorage, ACTIVE_ROOM_KEY, code);
      setRoomCode(code);
      window.history.replaceState({}, '', `?room=${code}`);
    } catch (err) {
      setFormError(err?.message || 'Could not create room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    if (!uid) return;
    const cleanName = nickname.trim();
    setFormError('');
    setBusy(true);
    try {
      if (cleanName) safeStorageSet(sessionStorage, SAVED_NAME_KEY, cleanName);
      safeStorageSet(sessionStorage, SAVED_AVATAR_KEY, avatar);
      const { code } = await joinRoom(joinCode, uid, cleanName, avatar);
      safeStorageSet(sessionStorage, ACTIVE_ROOM_KEY, code);
      setRoomCode(code);
      window.history.replaceState({}, '', `?room=${code}`);
    } catch (err) {
      setFormError(err?.message || 'Could not join room.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveRoom = () => {
    const leavingCode = roomCode;
    const leavingUid = uid;
    safeStorageRemove(sessionStorage, ACTIVE_ROOM_KEY);
    setRoomCode('');
    setRoom(null);
    setInviteFromUrl('');
    setJoinCode('');
    setFormError('');
    window.history.replaceState({}, '', window.location.pathname);
    if (leavingCode && leavingUid) {
      leaveRoom(leavingCode, leavingUid).catch(() => {});
    }
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedNotice('Copied!');
      setTimeout(() => setCopiedNotice(''), 2000);
    } catch {
      setCopiedNotice(`Code: ${roomCode}`);
      setTimeout(() => setCopiedNotice(''), 2500);
    }
  };

  const isGameCountAllowed = (meta, count) => {
    if (!meta) return false;
    if (Array.isArray(meta.allowedCounts)) return meta.allowedCounts.includes(count);
    return count >= meta.minPlayers && count <= meta.maxPlayers;
  };

  const handleStartGame = async (gameId) => {
    const meta = GAMES_CATALOG.find((g) => g.id === gameId);
    if (!room || !meta) return;
    const count = room.playerOrder.length;
    if (!isGameCountAllowed(meta, count)) return;
    await updateRoomPublic(room.code, (current) => {
      if (!current) return current;
      const curCount = current.playerOrder.length;
      if (!isGameCountAllowed(meta, curCount)) return current;
      let initialGame = null;
      if (gameId === 'spectrum') {
        initialGame = createInitialSpectrumState(current.playerOrder, current.difficulty);
      } else if (gameId === 'taboo') {
        initialGame = createInitialTabooState(current.playerOrder, current.difficulty);
      } else if (gameId === 'word-duel') {
        initialGame = createInitialWordDuelState(current.playerOrder, current.difficulty);
      } else if (gameId === 'guess-who') {
        initialGame = createInitialGuessWhoState(current.playerOrder);
      } else if (gameId === 'word-grid') {
        initialGame = createInitialWordGridState(current.playerOrder, current.difficulty);
      } else if (gameId === 'bluff-cards') {
        initialGame = createInitialBluffState(current.playerOrder);
      } else if (gameId === 'liars-tavern') {
        initialGame = createInitialLiarsTavernState(current.playerOrder);
      } else if (gameId === 'exploding-cats') {
        initialGame = createInitialExplodingCatsState(current.playerOrder);
      } else if (gameId === 'cafe-escape') {
        initialGame = createInitialCafeEscapeState(current.playerOrder);
      }
      if (!initialGame) return current;
      return {
        ...current,
        activeGame: gameId,
        game: initialGame,
      };
    });
  };

  const handleExitToLobby = async () => {
    const code = room?.code || roomCode;
    if (!code) return;
    if (uid) clearPendingActivity(code, uid);
    await updateRoomPublic(code, (current) => {
      if (!current) return current;
      return promoteSpectators({
        ...current,
        activeGame: null,
        game: null,
        activity: {},
      });
    });
  };

  const handleSendChat = async (text) => {
    if (!roomCode || !uid) return;
    await sendChatMessage(roomCode, uid, myName, text);
  };

  const handleActivity = (label) => {
    if (!roomCode || !uid) return;
    setPlayerActivity(roomCode, uid, label);
  };

  const myActivityText = room?.activity?.[uid]?.text || (room?.activeGame ? 'Playing' : 'In lobby');
  const oppActivityText =
    (opponent && room?.activity?.[opponent.uid]?.text) ||
    (opponent ? (room?.activeGame ? 'Playing' : 'In lobby') : 'Waiting to join…');

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <button
            type="button"
            className="brand-home-btn"
            onClick={handleLeaveRoom}
            title="Return to Home"
          >
            <img
              src="/favicon.svg"
              alt="TableGames"
              className="brand-logo"
              width="38"
              height="38"
            />
            <span className="brand-name">TableGames</span>
          </button>
          {room && (
            <button
              type="button"
              className="room-pill-mini"
              onClick={handleCopyInvite}
              title="Click to copy invite link"
            >
              {copiedNotice ? copiedNotice : `Table Code: ${room.code}`}
            </button>
          )}
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={() => toggleSoundMuted()}
            title={soundMuted ? 'Sound Off (Click to unmute)' : 'Sound On (Click to mute)'}
            aria-label={soundMuted ? 'Unmute sound effects' : 'Mute sound effects'}
          >
            {soundMuted ? '🔇' : '🔊'}
          </button>

          <ThemeMenu palette={palette} onChange={setPalette} />

          <button
            type="button"
            className="theme-toggle-btn"
            onClick={() =>
              setPalette((prev) =>
                prev.id === 'night'
                  ? THEME_PRESETS[0]
                  : THEME_PRESETS.find((p) => p.id === 'night')
              )
            }
            title={
              palette.id === 'night'
                ? 'Switch to Classic Café'
                : 'Switch to Night Café (Dark)'
            }
            aria-label={
              palette.id === 'night' ? 'Switch to Classic theme' : 'Switch to Night Café theme'
            }
          >
            {palette.id === 'night' ? '☀️' : '🌙'}
          </button>

          {!room && (
            <span className={`mode-badge ${syncMode === 'firebase' ? 'is-online' : 'is-local'}`}>
              <span className="status-dot" />
              {syncMode === 'firebase'
                ? 'Online'
                : syncMode === 'lan'
                ? 'Local Wi-Fi Sync'
                : 'Local 2-Tab'}
            </span>
          )}

          {room && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleLeaveRoom}>
              Leave
            </button>
          )}
        </div>
      </header>

      <main className="main-container">
        {bootError && (
          <div className="card error-banner">
            <strong>Connection issue:</strong> {bootError}
          </div>
        )}

        {!room ? (
          <section className="home-layout">
            <div className="home-hero">
              <span className="pill pill-warm">☕ 2–8 Player Café Games</span>
              <h1 className="display-title hero-title">
                Pull up a chair for cozy mind &amp; word games.
              </h1>
              <p className="hero-desc">
                Open a private café table for 2 to 8 friends, share a 4-letter code, and play 9
                easy-to-learn word, card, bluffing &amp; visual escape room games — even on slow
                internet.
              </p>

              <div className="home-art-triptych" aria-label="Painted escape room art previews">
                <div className="home-art-frame">
                  <img src="/escape/front-counter.jpg" alt="The After-Hours Café" />
                  <span>After-Hours Café</span>
                </div>
                <div className="home-art-frame">
                  <img src="/escape/clockmaker-study.jpg" alt="The Clockmaker’s Workshop" />
                  <span>Clockmaker’s Study</span>
                </div>
                <div className="home-art-frame">
                  <img src="/escape/museum-gallery.jpg" alt="The Midnight Museum Heist" />
                  <span>Midnight Museum</span>
                </div>
              </div>

              <div className="home-highlights">
                <div className="highlight-item">
                  <strong>Built for everyone</strong>
                  <span>Simple tabletop rules you learn in seconds.</span>
                </div>
                <div className="highlight-item">
                  <strong>2 to 8 players live</strong>
                  <span>Share a short table code and play together from any phone or laptop.</span>
                </div>
              </div>
            </div>

            <div className="card entry-card">
              <div className="field-group">
                <label className="field-label" htmlFor="nickname-input">
                  Nickname
                </label>
                <input
                  id="nickname-input"
                  type="text"
                  className="input"
                  placeholder="Enter your nickname..."
                  maxLength={20}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                />
              </div>

              <AvatarPicker value={avatar} onChange={setAvatar} previewName={nickname} />

              {inviteFromUrl ? (
                <>
                  <form className="entry-block highlight-join" onSubmit={handleJoinRoom}>
                    <div className="entry-block-title">Join Invited Room</div>
                    <div className="inline-form">
                      <input
                        type="text"
                        className="input code-input"
                        placeholder="CODE"
                        maxLength={6}
                        value={joinCode}
                        onChange={(e) => setJoinCode(normalizeCode(e.target.value))}
                      />
                      <button type="submit" className="btn btn-primary" disabled={busy || !uid}>
                        Join Room
                      </button>
                    </div>
                  </form>

                  <div className="divider">or start fresh</div>

                  <form className="entry-block" onSubmit={handleCreateRoom}>
                    <button
                      type="submit"
                      className="btn btn-secondary btn-full"
                      disabled={busy || !uid}
                    >
                      Create a New Room
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <form className="entry-block" onSubmit={handleCreateRoom}>
                    <button
                      type="submit"
                      className="btn btn-primary btn-full"
                      disabled={busy || !uid}
                    >
                      Create a Café Table (2–8P)
                    </button>
                  </form>

                  <div className="divider">or join with a code</div>

                  <form className="entry-block" onSubmit={handleJoinRoom}>
                    <div className="inline-form">
                      <input
                        id="code-input"
                        type="text"
                        className="input code-input"
                        placeholder="Room Code"
                        maxLength={6}
                        value={joinCode}
                        onChange={(e) => setJoinCode(normalizeCode(e.target.value))}
                      />
                      <button
                        type="submit"
                        className="btn btn-secondary"
                        disabled={busy || !uid || joinCode.length < 4}
                      >
                        Join
                      </button>
                    </div>
                  </form>
                </>
              )}

              {formError && <p className="error-text">{formError}</p>}
            </div>
          </section>
        ) : (
          <div className="room-table-layout">
            <div className="room-main-col">
              {/* Adaptive Live Tabletop Player Seats (2P side-by-side or 3–4P table row) */}
              {playerCount <= 2 && !isSpectator ? (
                <div className="presence-bar" aria-label="Players at the table">
                  <div className="player-seat is-you">
                    <PlayerAvatar name={myName} avatar={myAvatar} fallback="Y" />
                    <div className="seat-info">
                      <div className="seat-name">
                        {myName} <span className="seat-you-tag">You</span>
                      </div>
                      <div className="seat-activity">
                        <span className="live-pulse is-mine" />
                        <span>{myActivityText}</span>
                      </div>
                    </div>
                  </div>

                  <div className="seats-divider" aria-hidden="true">
                    ✦
                  </div>

                  <div className={`player-seat ${opponent ? 'is-opp' : 'is-waiting'}`}>
                    <PlayerAvatar
                      name={opponent ? opponent.name : ''}
                      avatar={opponent?.avatar || ''}
                      fallback="?"
                      className="is-opp"
                    />
                    <div className="seat-info">
                      <div className="seat-name">{opponent ? opponent.name : 'Open Seat'}</div>
                      <div className="seat-activity">
                        {opponent && <span className="live-pulse is-opp" />}
                        <span>{oppActivityText}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="presence-multi-bar" aria-label="Players at the table">
                  {playersList.map((p, idx) => {
                    const isMe = p.uid === uid;
                    const act =
                      room?.activity?.[p.uid]?.text || (room?.activeGame ? 'Playing' : 'In lobby');
                    return (
                      <div key={p.uid} className="multi-seat-chip">
                        <PlayerAvatar
                          name={p.name}
                          avatar={p.avatar || ''}
                          fallback="P"
                          className={`seat-tone-${idx % 8}`}
                        />
                        <div className="seat-info">
                          <div className="seat-name">
                            {p.name} {isMe && <span className="seat-you-tag">You</span>}
                          </div>
                          <div className="seat-activity">
                            <span className={`live-pulse ${isMe ? 'is-mine' : 'is-opp'}`} />
                            <span>{act}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {spectatorsList.length > 0 && (
                <div className="spectators-strip" aria-label="Spectators watching">
                  <span className="pill pill-soft">👁 Watching</span>
                  {spectatorsList.map((s) => (
                    <span
                      key={s.uid}
                      className={`spectator-chip ${s.uid === uid ? 'is-me' : ''}`}
                    >
                      {s.avatar && <PlayerLogoIcon logoId={s.avatar} size={13} />}
                      {s.name}
                      {s.uid === uid ? ' (You)' : ''}
                    </span>
                  ))}
                </div>
              )}

              {isSpectator && room.activeGame && room.game ? (
                <SpectatorStage room={room} />
              ) : room.activeGame === 'spectrum' && room.game ? (
                <WordSpectrumGame
                  room={room}
                  uid={uid}
                  onInspectWord={setInspectedWord}
                  onExitToLobby={handleExitToLobby}
                  onActivity={handleActivity}
                />
              ) : room.activeGame === 'taboo' && room.game ? (
                <SecretWordGame
                  room={room}
                  uid={uid}
                  onExitToLobby={handleExitToLobby}
                  onActivity={handleActivity}
                />
              ) : room.activeGame === 'word-duel' && room.game ? (
                <WordDuelGame
                  room={room}
                  uid={uid}
                  onExitToLobby={handleExitToLobby}
                  onActivity={handleActivity}
                />
              ) : room.activeGame === 'guess-who' && room.game ? (
                <GuessWhoGame
                  room={room}
                  uid={uid}
                  onInspectWord={setInspectedWord}
                  onExitToLobby={handleExitToLobby}
                  onActivity={handleActivity}
                />
              ) : room.activeGame === 'word-grid' && room.game ? (
                <WordGridGame
                  room={room}
                  uid={uid}
                  onInspectWord={setInspectedWord}
                  onExitToLobby={handleExitToLobby}
                  onActivity={handleActivity}
                />
              ) : room.activeGame === 'bluff-cards' && room.game ? (
                <BluffCardsGame
                  room={room}
                  uid={uid}
                  onInspectWord={setInspectedWord}
                  onExitToLobby={handleExitToLobby}
                  onActivity={handleActivity}
                />
              ) : room.activeGame === 'liars-tavern' && room.game ? (
                <LiarsTavernGame
                  room={room}
                  uid={uid}
                  onExitToLobby={handleExitToLobby}
                  onActivity={handleActivity}
                />
              ) : room.activeGame === 'exploding-cats' && room.game ? (
                <ExplodingCatsGame
                  room={room}
                  uid={uid}
                  onInspectWord={setInspectedWord}
                  onExitToLobby={handleExitToLobby}
                  onActivity={handleActivity}
                />
              ) : room.activeGame === 'cafe-escape' && room.game ? (
                <CafeEscapeGame
                  room={room}
                  uid={uid}
                  onExitToLobby={handleExitToLobby}
                  onActivity={handleActivity}
                />
              ) : (
                <section className="lobby-stack">
                  {/* Compact Single-Strip Table Code Bar */}
                  <div className="card lobby-strip">
                    <div className="lobby-strip-code">
                      <span className="muted-tiny">Table Code</span>
                      <div className="room-code-row">
                        <span className="room-code-display">{room.code}</span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={handleCopyInvite}
                        >
                          {copiedNotice || 'Copy Invite'}
                        </button>
                        {(syncMode === 'local' || syncMode === 'lan') &&
                          playerCount < MAX_ROOM_PLAYERS && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => window.open(inviteUrl, '_blank')}
                            >
                              + Open Player {playerCount + 1} Tab ↗
                            </button>
                          )}
                      </div>
                    </div>

                    <span className="pill pill-soft">
                      {playerCount} / {MAX_ROOM_PLAYERS} Seated
                    </span>
                  </div>

                  {/* Featured Hero Game */}
                  {GAMES_CATALOG.filter((g) => g.featured).map((g) => {
                    const eligible =
                      !isSpectator && playerCount >= g.minPlayers && playerCount <= g.maxPlayers;
                    return (
                      <article key={g.id} className="card featured-game-card">
                        <div className="featured-game-lead">
                          <GameEmblem gameId={g.id} size={64} />
                          <div className="featured-game-body">
                            <span className="pill pill-warm">☕ {g.badge}</span>
                            <h2 className="display-title featured-game-title">{g.title}</h2>
                            <p className="game-tile-summary">{g.summary}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-lg"
                          disabled={!eligible}
                          onClick={() => handleStartGame(g.id)}
                        >
                          {isSpectator
                            ? 'Watching (Table Full)'
                            : eligible
                            ? `Play ${g.title}`
                            : 'Need 2–8 Players'}
                        </button>
                      </article>
                    );
                  })}

                  {/* Compact Shelf for the Other 6 Games */}
                  <div className="shelf-section">
                    <div className="shelf-header">
                      <h3 className="section-heading">More Café Games</h3>
                      {!hasTwoPlayers ? (
                        <span className="muted-tiny">Invite at least 1 friend to play</span>
                      ) : playerCount === 3 ? (
                        <span className="muted-tiny">
                          2–8P &amp; 2–4P games active · add a 4th player to unlock 2v2 Word Grid
                        </span>
                      ) : playerCount === 4 ? (
                        <span className="muted-tiny">
                          Party &amp; 2v2 games active · 2P-only duels paused while 4 seated
                        </span>
                      ) : playerCount >= 5 ? (
                        <span className="muted-tiny">
                          Big-group 2–8P games active ({playerCount} players seated!)
                        </span>
                      ) : null}
                    </div>

                    <div className="game-grid">
                      {GAMES_CATALOG.filter((g) => !g.featured).map((g) => {
                        const tooFew = playerCount < g.minPlayers;
                        const countMismatch = !isGameCountAllowed(g, playerCount);
                        const lockedByCount = !tooFew && countMismatch;
                        const eligible = !isSpectator && !tooFew && !countMismatch;
                        return (
                          <article
                            key={g.id}
                            className={`card game-tile ${lockedByCount ? 'is-2p-locked' : ''} ${
                              g.id === 'cafe-escape' || g.id === 'exploding-cats'
                                ? 'has-cover-banner'
                                : ''
                            }`}
                          >
                            {g.id === 'cafe-escape' && (
                              <div className="game-tile-banner" aria-hidden="true">
                                <img src="/escape/front-counter.jpg" alt="" />
                                <img src="/escape/clockmaker-study.jpg" alt="" />
                                <img src="/escape/museum-gallery.jpg" alt="" />
                              </div>
                            )}
                            {g.id === 'exploding-cats' && (
                              <div className="game-tile-banner" aria-hidden="true">
                                <img src="/cards/ec/bomb.jpg" alt="" />
                                <img src="/cards/ec/back.jpg" alt="" />
                                <img src="/cards/ec/see-future.jpg" alt="" />
                              </div>
                            )}
                            <div className="game-tile-top">
                              <div className="game-tile-brand">
                                <GameEmblem gameId={g.id} size={42} />
                                <h4 className="game-tile-title">{g.title}</h4>
                              </div>
                              <span className={`pill ${eligible ? 'pill-warm' : 'pill-soft'}`}>
                                {g.badge}
                              </span>
                            </div>
                            <p className="game-tile-summary">{g.summary}</p>
                            <div className="game-tile-footer">
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm btn-full"
                                disabled={!eligible}
                                onClick={() => handleStartGame(g.id)}
                              >
                                {isSpectator
                                  ? 'Watching'
                                  : tooFew
                                  ? 'Waiting for Player 2…'
                                  : lockedByCount
                                  ? g.allowedCounts
                                    ? 'Needs 2 or 4 Players'
                                    : g.maxPlayers === 4
                                    ? '2–4 Players Only'
                                    : '2 Players Only'
                                  : playerCount === 4 && g.id === 'word-grid'
                                  ? 'Play 2v2 Codenames'
                                  : 'Play'}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}
            </div>

            {/* Always-available Room Chat Column */}
            <div className="room-chat-col">
              <ChatPanel
                messages={room.chat}
                myUid={uid}
                players={room.players}
                onSend={handleSendChat}
                onTypingChange={(typing) => {
                  if (typing) handleActivity('Typing in chat…');
                }}
              />
            </div>
          </div>
        )}
      </main>

      <WordModal entry={inspectedWord} onClose={() => setInspectedWord(null)} />
    </div>
  );
}
