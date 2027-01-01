import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GAMES_CATALOG } from './data/englishPacks';
import {
  MAX_ROOM_PLAYERS,
  clearPendingActivity,
  createRoom,
  getSyncMode,
  initSession,
  joinRoom,
  kickPlayer,
  leaveRoom,
  normalizeCode,
  promoteSpectators,
  sendChatMessage,
  setPlayerActivity,
  setSpectatorMode,
  subscribeRoom,
  updateRoomPublic,
} from './lib/roomStore';
import { WordModal } from './components/WordModal';
import { ChatPanel } from './components/ChatPanel';
import { SpectatorStage } from './components/SpectatorStage';
import { GameEmblem } from './components/TabletopArt';
import { AvatarPicker, PlayerAvatar, PlayerLogoIcon } from './components/PlayerAvatar';
import { RoomCodeBoxes } from './components/RoomCodeBoxes';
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
  KuhhandelGame,
  createInitialKuhhandelState,
} from './games/KuhhandelGame';
import {
  DominoesGame,
  createInitialDominoesState,
} from './games/DominoesGame';
import {
  isSoundMuted,
  playChatPing,
  subscribeSoundMute,
  toggleSoundMuted,
} from './lib/soundFx';

const ACTIVE_ROOM_KEY = 'wordparlor_active_room';
const SAVED_NAME_KEY = 'wordparlor_nickname';
const SAVED_AVATAR_KEY = 'wordparlor_avatar';
const CHAT_OPEN_KEY = 'tablegames_chat_open';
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
  const [confirmKickUid, setConfirmKickUid] = useState(null);
  const [chatOpen, setChatOpen] = useState(
    () => safeStorageGet(localStorage, CHAT_OPEN_KEY, '0') === '1'
  );
  const [unreadChat, setUnreadChat] = useState(0);
  const lastSeenChatIdRef = useRef('');

  const [inviteFromUrl, setInviteFromUrl] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return normalizeCode(params.get('room') || '');
  });
  const [entryMode, setEntryMode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return normalizeCode(params.get('room') || '') ? 'join' : 'create';
  });

  useEffect(() => {
    applyPaletteToDocument(palette);
  }, [palette]);

  useEffect(() => {
    safeStorageSet(localStorage, CHAT_OPEN_KEY, chatOpen ? '1' : '0');
    if (chatOpen) setUnreadChat(0);
  }, [chatOpen]);

  // Track unread messages & audio ping when Room Chat is hidden
  const roomChatList = room?.chat || [];
  const latestChatMsg = roomChatList[roomChatList.length - 1] || null;
  const latestChatId = latestChatMsg?.id || '';

  useEffect(() => {
    if (!room) {
      lastSeenChatIdRef.current = '';
      setUnreadChat(0);
      return;
    }
    if (!latestChatId) return;
    if (!lastSeenChatIdRef.current) {
      lastSeenChatIdRef.current = latestChatId;
      return;
    }
    if (latestChatId !== lastSeenChatIdRef.current) {
      if (!chatOpen && latestChatMsg && !latestChatMsg.system && latestChatMsg.uid !== uid) {
        setUnreadChat((c) => c + 1);
        playChatPing();
      }
      lastSeenChatIdRef.current = latestChatId;
    }
  }, [room, latestChatId, latestChatMsg, chatOpen, uid]);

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
        const wasKicked = Boolean(nextRoom?.kicked?.[uid]);
        setRoom(null);
        setRoomCode('');
        safeStorageRemove(sessionStorage, ACTIVE_ROOM_KEY);
        window.history.replaceState({}, '', window.location.pathname);
        if (wasKicked) {
          setFormError('You were removed from the table by the room host.');
        }
        return;
      }
      setRoom(nextRoom);
    });
    return unsub;
  }, [roomCode, uid]);

  // Auto-reset 2-tap Kick confirmation after 4 seconds
  useEffect(() => {
    if (!confirmKickUid) return undefined;
    const id = setTimeout(() => setConfirmKickUid(null), 4000);
    return () => clearTimeout(id);
  }, [confirmKickUid]);

  const myName = room?.players?.[uid]?.name || nickname || 'Player';
  const myAvatar = room?.players?.[uid]?.avatar || avatar || '';
  const roomCreatorId = room ? room.creatorId || room.hostId : null;
  const isRoomCreator = Boolean(room && uid && roomCreatorId === uid);
  const playersList = room ? room.playerOrder.map((id) => room.players[id]).filter(Boolean) : [];
  const spectatorsList = room
    ? (room.spectatorOrder || []).map((id) => room.players[id]).filter(Boolean)
    : [];
  const isSpectator = Boolean(room && !room.playerOrder.includes(uid));
  const myPlayerRecord = room?.players?.[uid] || null;
  const isVoluntarySpectator = Boolean(isSpectator && myPlayerRecord?.voluntarySpectator);
  const willSitOutNext = Boolean(!isSpectator && myPlayerRecord?.sitOutNext);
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
      } else if (gameId === 'kuhhandel') {
        initialGame = createInitialKuhhandelState(current.playerOrder);
      } else if (gameId === 'dominoes') {
        initialGame = createInitialDominoesState(current.playerOrder);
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

  const handleToggleSpectator = async (wantSpectator) => {
    if (!roomCode || !uid) return;
    await setSpectatorMode(roomCode, uid, wantSpectator);
  };

  const handleKickUser = async (targetUid) => {
    if (!roomCode || !uid || !isRoomCreator || !targetUid || targetUid === uid) return;
    if (confirmKickUid !== targetUid) {
      setConfirmKickUid(targetUid);
      return;
    }
    setConfirmKickUid(null);
    await kickPlayer(roomCode, uid, targetUid);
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
            <button
              type="button"
              className={`topbar-chat-btn ${chatOpen ? 'is-open' : ''}`}
              onClick={() => setChatOpen((v) => !v)}
              title={chatOpen ? 'Hide Room Chat' : 'Show Room Chat'}
              aria-label={chatOpen ? 'Hide Room Chat' : 'Show Room Chat'}
            >
              <span aria-hidden="true">💬</span>
              <span className="topbar-chat-label">Chat</span>
              {!chatOpen && unreadChat > 0 && (
                <span className="topbar-chat-badge">{unreadChat > 9 ? '9+' : unreadChat}</span>
              )}
            </button>
          )}

          {room && (
            <button
              type="button"
              className="btn btn-ghost btn-sm topbar-leave-btn"
              onClick={handleLeaveRoom}
            >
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
          <section className="home-hub-layout">
            <div className="home-hub-intro">
              <span className="pill pill-warm">☕ 2–8 Player Tabletop Café</span>
              <h1 className="display-title home-hub-title">Pull up a chair.</h1>
              <p className="home-hub-sub">
                Start a private table or enter a 4-letter code to join your friends.
              </p>
            </div>

            <div className="card home-hub-card">
              {/* Live Player Badge Preview + Nickname */}
              <div className="hub-identity-row">
                <PlayerAvatar
                  name={nickname || 'Player'}
                  avatar={avatar}
                  fallback="P"
                  iconSize={26}
                  className="hub-preview-avatar"
                />
                <div className="hub-identity-input">
                  <label className="field-label" htmlFor="nickname-input">
                    Your Name
                  </label>
                  <input
                    id="nickname-input"
                    type="text"
                    className="input"
                    placeholder="Enter a nickname..."
                    maxLength={20}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                  />
                </div>
              </div>

              <AvatarPicker value={avatar} onChange={setAvatar} previewName={nickname} />

              {/* Create / Join Mode Switcher */}
              <div className="hub-mode-tabs" role="tablist" aria-label="Create or join a table">
                <button
                  type="button"
                  role="tab"
                  aria-selected={entryMode === 'create'}
                  className={`hub-mode-tab ${entryMode === 'create' ? 'is-active' : ''}`}
                  onClick={() => {
                    setEntryMode('create');
                    setFormError('');
                  }}
                >
                  ✦ Create Table
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={entryMode === 'join'}
                  className={`hub-mode-tab ${entryMode === 'join' ? 'is-active' : ''}`}
                  onClick={() => {
                    setEntryMode('join');
                    setFormError('');
                  }}
                >
                  🗝 Join with Code
                </button>
              </div>

              {entryMode === 'create' ? (
                <form className="hub-action-pane" onSubmit={handleCreateRoom}>
                  <p className="hub-pane-hint">
                    Opens a private 2–8 player table with a shareable 4-letter invite code.
                  </p>
                  <button
                    type="submit"
                    className="btn btn-primary btn-lg btn-full"
                    disabled={busy || !uid}
                  >
                    {busy ? 'Opening Table…' : 'Create a Café Table'}
                  </button>
                </form>
              ) : (
                <form className="hub-action-pane" onSubmit={handleJoinRoom}>
                  <div className="hub-code-head">
                    <span className="field-label">
                      {inviteFromUrl ? `Invited to Table ${inviteFromUrl}` : 'Enter 4-Letter Table Code'}
                    </span>
                    <span className="muted-tiny">Paste code or link</span>
                  </div>
                  <RoomCodeBoxes value={joinCode} onChange={setJoinCode} autoFocus={!inviteFromUrl} />
                  <button
                    type="submit"
                    className="btn btn-primary btn-lg btn-full"
                    disabled={busy || !uid || joinCode.length < 4}
                  >
                    {busy ? 'Joining Table…' : joinCode.length >= 4 ? `Join Table ${joinCode}` : 'Join Table'}
                  </button>
                </form>
              )}

              {formError && <p className="error-text hub-error">{formError}</p>}
            </div>

            {/* Compact Game Showcase Strip Below */}
            <div className="home-showcase">
              <div className="home-showcase-head">
                <span className="home-showcase-title">9 Games Inside the Café</span>
                <span className="home-showcase-meta">Instant play · No account needed</span>
              </div>

              <div className="home-showcase-grid">
                <div className="card showcase-tile">
                  <div className="showcase-art-strip is-cards" aria-hidden="true">
                    <img src="/cards/ec/bomb.jpg" alt="" />
                    <img src="/cards/ec/back.jpg" alt="" />
                    <img src="/cards/ec/defuse.jpg" alt="" />
                  </div>
                  <div className="showcase-tile-body">
                    <div className="showcase-tile-top">
                      <strong>Exploding Cats</strong>
                      <span className="pill pill-warm">2–8P</span>
                    </div>
                    <span className="muted-tiny">Dodging Bombs, Nope! chains &amp; 2× Seal steals</span>
                  </div>
                </div>

                <div className="card showcase-tile">
                  <div className="showcase-art-strip" aria-hidden="true">
                    <img src="/escape/front-counter.jpg" alt="" />
                    <img src="/escape/clockmaker-study.jpg" alt="" />
                    <img src="/escape/museum-gallery.jpg" alt="" />
                  </div>
                  <div className="showcase-tile-body">
                    <div className="showcase-tile-top">
                      <strong>Escape Rooms</strong>
                      <span className="pill pill-warm">2P Co-op</span>
                    </div>
                    <span className="muted-tiny">3 painted asymmetric rooms with pass-through hatch</span>
                  </div>
                </div>

                <div className="card showcase-tile showcase-tile-list">
                  <div className="showcase-tile-top">
                    <strong>Bluff &amp; Word Tables</strong>
                    <span className="pill pill-soft">+7 Games</span>
                  </div>
                  <div className="showcase-game-chips">
                    <span>Dominoes</span>
                    <span>Kuhhandel</span>
                    <span>Taste Scale</span>
                    <span>Liar’s Café</span>
                    <span>Word Grid 2v2</span>
                    <span>5-Letter Duel</span>
                    <span>Bluff Cards</span>
                    <span>Guess Who</span>
                    <span>Secret Word</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <div className={`room-table-layout ${chatOpen ? '' : 'is-chat-hidden'}`}>
            <div className="room-main-col">
              {(() => {
                const isInGame = Boolean(room.activeGame && room.game);
                const rosterElement = isInGame ? (
                  <div className="table-roster-bar is-docked" aria-label="Players at the table">
                    <div className="roster-chips-row">
                      {playersList.length === 0 ? (
                        <span className="roster-empty-msg">No players seated yet</span>
                      ) : (
                        playersList.map((p, idx) => {
                          const isMe = p.uid === uid;
                          const isCreatorSeat = p.uid === roomCreatorId;
                          const act =
                            room?.activity?.[p.uid]?.text || 'Playing';
                          return (
                            <div
                              key={p.uid}
                              className={`roster-chip ${isMe ? 'is-me' : ''}`}
                            >
                              <PlayerAvatar
                                name={p.name}
                                avatar={p.avatar || ''}
                                fallback="P"
                                iconSize={14}
                                className={`roster-avatar seat-tone-${idx % 8}`}
                              />
                              <div className="roster-chip-text">
                                <div className="roster-chip-name">
                                  <span>{p.name}</span>
                                  {isMe && <span className="roster-tag is-you">You</span>}
                                  {isCreatorSeat && (
                                    <span className="roster-tag is-host" title="Room Creator">
                                      👑
                                    </span>
                                  )}
                                </div>
                                <div className="roster-chip-act">
                                  <span className={`live-pulse ${isMe ? 'is-mine' : 'is-opp'}`} />
                                  <span>{act}</span>
                                </div>
                              </div>
                              {isRoomCreator && !isMe && (
                                <button
                                  type="button"
                                  className={`seat-kick-btn roster-kick-btn ${
                                    confirmKickUid === p.uid ? 'is-confirm' : ''
                                  }`}
                                  onClick={() => handleKickUser(p.uid)}
                                  title={
                                    confirmKickUid === p.uid
                                      ? `Click again to remove ${p.name}`
                                      : `Kick ${p.name} from the table`
                                  }
                                  aria-label={`Kick ${p.name}`}
                                >
                                  {confirmKickUid === p.uid ? 'Kick?' : '✕'}
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {(spectatorsList.length > 0 || !isSpectator) && (
                      <div className="roster-right-tools">
                        {spectatorsList.length > 0 && (
                          <div className="roster-spec-group" aria-label="Spectators watching">
                            <span className="roster-spec-count" title="Spectators watching">
                              👁 {spectatorsList.length}
                            </span>
                            {spectatorsList.map((s) => (
                              <span
                                key={s.uid}
                                className={`roster-spec-chip ${s.uid === uid ? 'is-me' : ''}`}
                              >
                                {s.avatar && <PlayerLogoIcon logoId={s.avatar} size={12} />}
                                {s.name}
                                {s.uid === roomCreatorId ? ' 👑' : ''}
                                {s.uid === uid ? ' (You)' : ''}
                                {isRoomCreator && s.uid !== uid && (
                                  <button
                                    type="button"
                                    className={`spec-kick-btn ${
                                      confirmKickUid === s.uid ? 'is-confirm' : ''
                                    }`}
                                    onClick={() => handleKickUser(s.uid)}
                                    title={
                                      confirmKickUid === s.uid
                                        ? `Click again to remove ${s.name}`
                                        : `Kick ${s.name}`
                                    }
                                    aria-label={`Kick ${s.name}`}
                                  >
                                    {confirmKickUid === s.uid ? 'Kick?' : '✕'}
                                  </button>
                                )}
                              </span>
                            ))}
                          </div>
                        )}

                        {!isSpectator && (
                          <button
                            type="button"
                            className={`roster-spectate-btn ${willSitOutNext ? 'is-queued' : ''}`}
                            onClick={() => handleToggleSpectator(!willSitOutNext)}
                            title="Switch to Spectator mode automatically once this game finishes"
                          >
                            {willSitOutNext ? '✓ Spectate Next (Cancel)' : '👁 Spectate Next'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="lobby-roster-card" aria-label="Players at the table">
                    {playerCount <= 2 && !isSpectator ? (
                      <div className="presence-bar is-embedded">
                        <div className="player-seat is-you">
                          <PlayerAvatar name={myName} avatar={myAvatar} fallback="Y" />
                          <div className="seat-info">
                            <div className="seat-name">
                              {myName} <span className="seat-you-tag">You</span>
                              {isRoomCreator && (
                                <span className="seat-host-tag" title="Room Creator">
                                  👑 Host
                                </span>
                              )}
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
                            <div className="seat-name">
                              {opponent ? opponent.name : 'Open Seat'}
                              {opponent && opponent.uid === roomCreatorId && (
                                <span className="seat-host-tag" title="Room Creator">
                                  👑 Host
                                </span>
                              )}
                            </div>
                            <div className="seat-activity">
                              {opponent && <span className="live-pulse is-opp" />}
                              <span>{oppActivityText}</span>
                            </div>
                          </div>
                          {isRoomCreator && opponent && (
                            <button
                              type="button"
                              className={`seat-kick-btn ${
                                confirmKickUid === opponent.uid ? 'is-confirm' : ''
                              }`}
                              onClick={() => handleKickUser(opponent.uid)}
                              title={
                                confirmKickUid === opponent.uid
                                  ? `Click again to remove ${opponent.name}`
                                  : `Kick ${opponent.name} from the table`
                              }
                              aria-label={`Kick ${opponent.name}`}
                            >
                              {confirmKickUid === opponent.uid ? 'Kick?' : '✕'}
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="presence-multi-bar is-embedded">
                        {playersList.length === 0 ? (
                          <div className="muted-tiny">
                            No players seated yet — click <strong>Join Table</strong> below to take
                            a seat.
                          </div>
                        ) : (
                          playersList.map((p, idx) => {
                            const isMe = p.uid === uid;
                            const isCreatorSeat = p.uid === roomCreatorId;
                            const act = room?.activity?.[p.uid]?.text || 'In lobby';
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
                                    {isCreatorSeat && (
                                      <span className="seat-host-tag" title="Room Creator">
                                        👑
                                      </span>
                                    )}
                                  </div>
                                  <div className="seat-activity">
                                    <span className={`live-pulse ${isMe ? 'is-mine' : 'is-opp'}`} />
                                    <span>{act}</span>
                                  </div>
                                </div>
                                {isRoomCreator && !isMe && (
                                  <button
                                    type="button"
                                    className={`seat-kick-btn ${
                                      confirmKickUid === p.uid ? 'is-confirm' : ''
                                    }`}
                                    onClick={() => handleKickUser(p.uid)}
                                    title={
                                      confirmKickUid === p.uid
                                        ? `Click again to remove ${p.name}`
                                        : `Kick ${p.name} from the table`
                                    }
                                    aria-label={`Kick ${p.name}`}
                                  >
                                    {confirmKickUid === p.uid ? 'Kick?' : '✕'}
                                  </button>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}

                    {spectatorsList.length > 0 && (
                      <div className="lobby-roster-spectators" aria-label="Spectators watching">
                        <span className="pill pill-soft">👁 Watching ({spectatorsList.length})</span>
                        {spectatorsList.map((s) => (
                          <span
                            key={s.uid}
                            className={`spectator-chip ${s.uid === uid ? 'is-me' : ''}`}
                          >
                            {s.avatar && <PlayerLogoIcon logoId={s.avatar} size={13} />}
                            {s.name}
                            {s.uid === roomCreatorId ? ' 👑' : ''}
                            {s.uid === uid ? ' (You)' : ''}
                            {isRoomCreator && s.uid !== uid && (
                              <button
                                type="button"
                                className={`spec-kick-btn ${
                                  confirmKickUid === s.uid ? 'is-confirm' : ''
                                }`}
                                onClick={() => handleKickUser(s.uid)}
                                title={
                                  confirmKickUid === s.uid
                                    ? `Click again to remove ${s.name}`
                                    : `Kick ${s.name}`
                                }
                                aria-label={`Kick ${s.name}`}
                              >
                                {confirmKickUid === s.uid ? 'Kick?' : '✕'}
                              </button>
                            )}
                          </span>
                        ))}

                        {isSpectator && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm spectator-self-btn"
                            disabled={playerCount >= MAX_ROOM_PLAYERS}
                            onClick={() => handleToggleSpectator(false)}
                          >
                            {playerCount >= MAX_ROOM_PLAYERS ? 'Table Full' : '🪑 Join Table'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );

                return (
                  <div className={isInGame ? 'table-stage-dock' : 'table-lobby-dock'}>
                    {rosterElement}

                    {isSpectator && room.activeGame && room.game ? (
                <SpectatorStage
                  room={room}
                  uid={uid}
                  onToggleSpectator={handleToggleSpectator}
                />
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
              ) : room.activeGame === 'kuhhandel' && room.game ? (
                <KuhhandelGame
                  room={room}
                  uid={uid}
                  onExitToLobby={handleExitToLobby}
                  onActivity={handleActivity}
                />
              ) : room.activeGame === 'dominoes' && room.game ? (
                <DominoesGame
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

                    <div className="lobby-strip-right">
                      <span className="pill pill-soft">
                        {playerCount} / {MAX_ROOM_PLAYERS} Seated
                      </span>
                      {isSpectator ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={playerCount >= MAX_ROOM_PLAYERS}
                          onClick={() => handleToggleSpectator(false)}
                        >
                          {playerCount >= MAX_ROOM_PLAYERS ? 'Table Full' : '🪑 Join Table'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleToggleSpectator(true)}
                          title="Sit out and watch live as a spectator"
                        >
                          👁 Spectate
                        </button>
                      )}
                    </div>
                  </div>

                  {isSpectator && (
                    <div className="notice-strip">
                      <span>
                        👁 You are in <strong>Spectator Mode</strong>
                        {isVoluntarySpectator
                          ? ' — you’ll watch live when a game starts until you click Join Table.'
                          : ' — you’ll automatically join when a seat opens.'}
                      </span>
                    </div>
                  )}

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
                              g.id === 'cafe-escape' ||
                              g.id === 'exploding-cats' ||
                              g.id === 'liars-tavern'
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
                            {g.id === 'liars-tavern' && (
                              <div className="game-tile-banner" aria-hidden="true">
                                <img src="/cards/liars/king.jpg" alt="" />
                                <img src="/cards/liars/back.jpg" alt="" />
                                <img src="/cards/liars/joker.jpg" alt="" />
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
                );
              })()}
            </div>

            {/* Collapsible Room Chat Column */}
            {chatOpen && (
              <div className="room-chat-col">
                <ChatPanel
                  messages={room.chat}
                  myUid={uid}
                  players={room.players}
                  onSend={handleSendChat}
                  onClose={() => setChatOpen(false)}
                  onTypingChange={(typing) => {
                    if (typing) handleActivity('Typing in chat…');
                  }}
                />
              </div>
            )}
          </div>
        )}
      </main>

      <WordModal entry={inspectedWord} onClose={() => setInspectedWord(null)} />
    </div>
  );
}
