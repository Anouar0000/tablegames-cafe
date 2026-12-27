import { isFirebaseConfigured, getFirebaseServices } from './firebase';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LOCAL_PREFIX = 'wordparlor_room_';
const LOCAL_UID_KEY = 'wordparlor_tab_uid';
const LOCAL_SECRET_PREFIX = 'wordparlor_secret_';
export const MAX_ROOM_PLAYERS = 8;
export const MAX_ROOM_SPECTATORS = 6;

// In Vite dev mode without Firebase, sync through the local Vite server so multiple browsers
// and devices on the same Wi-Fi (plus the AI browser!) can share rooms in real time.
const useLocalServer = !isFirebaseConfigured && import.meta.env.DEV;

let localChannel = null;
const localListeners = new Map();

function getChannel() {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!localChannel) {
    localChannel = new BroadcastChannel('wordparlor-sync-v1');
    localChannel.onmessage = (event) => {
      const code = event.data?.code;
      if (code) notifyLocalListeners(code);
    };
  }
  return localChannel;
}

if (typeof window !== 'undefined' && !useLocalServer) {
  window.addEventListener('storage', (event) => {
    if (event.key && event.key.startsWith(LOCAL_PREFIX)) {
      const code = event.key.slice(LOCAL_PREFIX.length);
      notifyLocalListeners(code);
    }
  });
}

function notifyLocalListeners(code) {
  const listeners = localListeners.get(code);
  if (!listeners || listeners.size === 0) return;
  const data = readLocalRoom(code);
  listeners.forEach((cb) => cb(data));
}

function readLocalRoom(code) {
  try {
    const raw = localStorage.getItem(LOCAL_PREFIX + code);
    return raw ? normalizeRoom(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeLocalRoom(code, room) {
  localStorage.setItem(LOCAL_PREFIX + code, JSON.stringify(room));
  notifyLocalListeners(code);
  const ch = getChannel();
  if (ch) ch.postMessage({ code, ts: Date.now() });
}

async function fetchServerRoom(code) {
  const res = await fetch(`/__local_rooms/${encodeURIComponent(code)}/public`, {
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data ? normalizeRoom(data) : null;
}

async function putServerRoom(code, room) {
  const res = await fetch(`/__local_rooms/${encodeURIComponent(code)}/public`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(room),
  });
  if (!res.ok) throw new Error('Could not sync room to local server.');
  const data = await res.json();
  return data ? normalizeRoom(data) : null;
}

export function getSyncMode() {
  if (isFirebaseConfigured) return 'firebase';
  if (useLocalServer) return 'lan';
  return 'local';
}

export function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 4; i += 1) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function normalizeCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

function normalizeArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((v) => v !== undefined && v !== null);
  if (typeof val === 'object') return Object.values(val);
  return [];
}

export function normalizeRoom(raw) {
  if (!raw) return null;
  const playersObj = raw.players || {};
  const playerOrder = normalizeArray(raw.playerOrder);
  const spectatorOrder = normalizeArray(raw.spectatorOrder).filter(
    (id) => !playerOrder.includes(id)
  );
  const chat = normalizeArray(raw.chat);
  const wordbook = normalizeArray(raw.wordbook);

  let game = raw.game || null;
  if (game) {
    game = {
      ...game,
      ...(game.usedIds !== undefined ? { usedIds: normalizeArray(game.usedIds) } : {}),
      ...(game.history !== undefined ? { history: normalizeArray(game.history) } : {}),
      ...(game.type === 'taboo'
        ? {
            clues: normalizeArray(game.clues),
            guesses: normalizeArray(game.guesses),
            usedIds: normalizeArray(game.usedIds),
            history: normalizeArray(game.history),
          }
        : {}),
    };
  }

  return {
    ...raw,
    players: playersObj,
    playerOrder,
    spectatorOrder,
    chat,
    wordbook,
    game,
  };
}

export async function initSession() {
  if (isFirebaseConfigured) {
    const { uid } = await getFirebaseServices();
    return { uid, mode: 'firebase' };
  }
  let uid = sessionStorage.getItem(LOCAL_UID_KEY);
  if (!uid) {
    uid = 'local_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    sessionStorage.setItem(LOCAL_UID_KEY, uid);
  }
  return { uid, mode: useLocalServer ? 'lan' : 'local' };
}

function pickUniqueDefaultName(existingPlayers, uid, rawName) {
  const clean = String(rawName || '').trim().slice(0, 20);
  if (clean) return clean;
  const existingSelfName = existingPlayers?.[uid]?.name;
  if (existingSelfName) return existingSelfName;
  const playersList = Object.values(existingPlayers || {});
  const taken = new Set(playersList.map((p) => String(p?.name || '').trim().toLowerCase()));
  let n = Math.max(1, playersList.length + 1);
  while (taken.has(`player ${n}`)) {
    n += 1;
  }
  return `Player ${n}`;
}

function buildInitialRoom(code, uid, nickname, avatar = '') {
  const cleanName = pickUniqueDefaultName({}, uid, nickname);
  const cleanAvatar = String(avatar || '').trim().slice(0, 24);
  const now = Date.now();
  return {
    code,
    createdAt: now,
    updatedAt: now,
    difficulty: 'easy',
    creatorId: uid,
    hostId: uid,
    playerOrder: [uid],
    spectatorOrder: [],
    kicked: {},
    players: {
      [uid]: {
        uid,
        name: cleanName,
        avatar: cleanAvatar,
        joinedAt: now,
      },
    },
    activeGame: null,
    game: null,
    chat: [
      {
        id: 'sys-' + now,
        system: true,
        text: `${cleanName} joined the table!`,
        ts: now,
      },
    ],
    wordbook: [],
  };
}

function stripUndefined(val) {
  if (val === undefined) return null;
  return JSON.parse(JSON.stringify(val));
}

export async function createRoom(uid, nickname, avatar = '') {
  const code = generateRoomCode();
  const room = buildInitialRoom(code, uid, nickname, avatar);

  if (isFirebaseConfigured) {
    const { db, rtdb } = await getFirebaseServices();
    await rtdb.set(rtdb.ref(db, `rooms/${code}/public`), stripUndefined(room));
    return { code, room };
  }

  if (useLocalServer) {
    const saved = await putServerRoom(code, room);
    return { code, room: saved };
  }

  writeLocalRoom(code, room);
  return { code, room };
}

export function promoteSpectators(room) {
  if (!room) return room;
  let order = [...normalizeArray(room.playerOrder)];
  const specs = [...normalizeArray(room.spectatorOrder)];
  const nextPlayers = { ...(room.players || {}) };
  let changed = false;

  // 1. Move any seated player who requested to spectate the next game
  const sittingOut = [];
  order = order.filter((pid) => {
    if (nextPlayers[pid]?.sitOutNext) {
      sittingOut.push(pid);
      nextPlayers[pid] = {
        ...nextPlayers[pid],
        spectator: true,
        voluntarySpectator: true,
        sitOutNext: false,
      };
      changed = true;
      return false;
    }
    return true;
  });

  // 2. Auto-promote only non-voluntary spectators (players who joined mid-game or queued to rejoin)
  const remainingSpecs = [...sittingOut];
  for (const sid of specs) {
    const p = nextPlayers[sid];
    const wantsToStaySpectator = Boolean(p?.voluntarySpectator);
    if (!wantsToStaySpectator && order.length < MAX_ROOM_PLAYERS) {
      if (!order.includes(sid)) order.push(sid);
      if (p) {
        nextPlayers[sid] = {
          ...p,
          spectator: false,
          voluntarySpectator: false,
          sitOutNext: false,
        };
      }
      changed = true;
    } else if (!remainingSpecs.includes(sid)) {
      remainingSpecs.push(sid);
    }
  }

  if (!changed) return room;
  const nextHostId = order.includes(room.hostId) ? room.hostId : order[0] || room.hostId;
  return {
    ...room,
    hostId: nextHostId,
    playerOrder: order,
    spectatorOrder: remainingSpecs,
    players: nextPlayers,
  };
}

export async function setSpectatorMode(code, uid, wantSpectator) {
  if (!code || !uid) return;
  await updateRoomPublic(code, (current) => {
    if (!current || !current.players?.[uid]) return current;
    const player = current.players[uid];
    const isSeated = current.playerOrder.includes(uid);
    const isSpec = current.spectatorOrder.includes(uid);
    const inGame = Boolean(current.activeGame);
    const now = Date.now();

    if (wantSpectator) {
      // During an active game: if seated, mark to sit out next game; if already spectating, mark voluntary
      if (inGame) {
        if (isSpec) {
          return {
            ...current,
            players: {
              ...current.players,
              [uid]: { ...player, spectator: true, voluntarySpectator: true, sitOutNext: false },
            },
          };
        }
        if (isSeated) {
          return {
            ...current,
            players: {
              ...current.players,
              [uid]: { ...player, sitOutNext: true },
            },
          };
        }
        return current;
      }

      // In Lobby: move immediately to spectatorOrder
      if (isSpec && player.voluntarySpectator) return current;
      const nextOrder = current.playerOrder.filter((id) => id !== uid);
      const nextSpecs = current.spectatorOrder.includes(uid)
        ? current.spectatorOrder
        : [...current.spectatorOrder, uid];
      const nextHostId = nextOrder.includes(current.hostId)
        ? current.hostId
        : nextOrder[0] || current.hostId;

      return {
        ...current,
        updatedAt: now,
        hostId: nextHostId,
        playerOrder: nextOrder,
        spectatorOrder: nextSpecs,
        players: {
          ...current.players,
          [uid]: {
            ...player,
            spectator: true,
            voluntarySpectator: true,
            sitOutNext: false,
          },
        },
        chat: [
          ...current.chat.slice(-55),
          {
            id: 'sys-' + now,
            system: true,
            text: `${player.name} switched to Spectator mode 👁`,
            ts: now,
          },
        ],
      };
    }

    // wantSpectator === false -> Join table / cancel sit-out
    if (inGame) {
      return {
        ...current,
        players: {
          ...current.players,
          [uid]: {
            ...player,
            voluntarySpectator: false,
            sitOutNext: false,
          },
        },
      };
    }

    // In Lobby: take a seat immediately if room has space
    if (isSeated) {
      return {
        ...current,
        players: {
          ...current.players,
          [uid]: { ...player, spectator: false, voluntarySpectator: false, sitOutNext: false },
        },
      };
    }
    if (current.playerOrder.length >= MAX_ROOM_PLAYERS) return current;

    const nextSpecs = current.spectatorOrder.filter((id) => id !== uid);
    const nextOrder = [...current.playerOrder, uid];
    const nextHostId = nextOrder.includes(current.hostId) ? current.hostId : nextOrder[0];

    return {
      ...current,
      updatedAt: now,
      hostId: nextHostId,
      playerOrder: nextOrder,
      spectatorOrder: nextSpecs,
      players: {
        ...current.players,
        [uid]: {
          ...player,
          spectator: false,
          voluntarySpectator: false,
          sitOutNext: false,
        },
      },
      chat: [
        ...current.chat.slice(-55),
        {
          id: 'sys-' + now,
          system: true,
          text: `${player.name} took a seat at the table 🪑`,
          ts: now,
        },
      ],
    };
  });
}

export async function kickPlayer(code, requesterUid, targetUid) {
  if (!code || !requesterUid || !targetUid || requesterUid === targetUid) return;
  await updateRoomPublic(code, (current) => {
    if (!current || !current.players?.[targetUid]) return current;
    const ownerId = current.creatorId || current.hostId;
    if (requesterUid !== ownerId) return current;

    const targetName = current.players[targetUid]?.name || 'Player';
    const hostName = current.players[requesterUid]?.name || 'Host';
    const wasSeated = current.playerOrder.includes(targetUid);
    const nextOrder = current.playerOrder.filter((id) => id !== targetUid);
    const nextSpecs = current.spectatorOrder.filter((id) => id !== targetUid);
    const nextPlayers = { ...(current.players || {}) };
    delete nextPlayers[targetUid];
    const nextActivity = { ...(current.activity || {}) };
    delete nextActivity[targetUid];

    const now = Date.now();
    // If kicking a seated player during an active match, return safely to the Café Lounge
    // so nobody gets stuck waiting on a removed player's turn.
    const abortGame = Boolean(current.activeGame && wasSeated);
    const chatMsg = abortGame
      ? `${targetName} was removed from the table by ${hostName} — returned to the Café Lounge.`
      : `${targetName} was removed from the table by ${hostName}.`;

    const updated = {
      ...current,
      updatedAt: now,
      playerOrder: nextOrder,
      spectatorOrder: nextSpecs,
      players: nextPlayers,
      activity: nextActivity,
      kicked: {
        ...(current.kicked || {}),
        [targetUid]: now,
      },
      ...(abortGame ? { activeGame: null, game: null, activity: {} } : {}),
      chat: [
        ...current.chat.slice(-55),
        {
          id: 'sys-' + now,
          system: true,
          text: chatMsg,
          ts: now,
        },
      ],
    };

    return updated.activeGame ? updated : promoteSpectators(updated);
  });
}

export async function leaveRoom(code, uid) {
  if (!code || !uid) return;
  await updateRoomPublic(code, (current) => {
    if (!current) return current;
    const isSpec = current.spectatorOrder.includes(uid);
    const isSeated = current.playerOrder.includes(uid);

    if (isSpec) {
      const nextSpecs = current.spectatorOrder.filter((id) => id !== uid);
      const nextPlayers = { ...(current.players || {}) };
      delete nextPlayers[uid];
      return {
        ...current,
        spectatorOrder: nextSpecs,
        players: nextPlayers,
      };
    }

    // In lobby (no active game), leaving frees up the seat and promotes any waiting spectator!
    if (isSeated && !current.activeGame) {
      const nextOrder = current.playerOrder.filter((id) => id !== uid);
      const nextPlayers = { ...(current.players || {}) };
      delete nextPlayers[uid];
      const afterLeave = {
        ...current,
        playerOrder: nextOrder,
        players: nextPlayers,
      };
      return promoteSpectators(afterLeave);
    }

    return current;
  });
}

function applyJoinToRoom(current, uid, rawName, avatar = '') {
  const cleanName = pickUniqueDefaultName(current.players, uid, rawName);
  const cleanAvatar =
    String(avatar || '').trim().slice(0, 24) || current.players[uid]?.avatar || '';
  const alreadySeated = current.playerOrder.includes(uid);
  const alreadySpectating = current.spectatorOrder.includes(uid);
  const joinAsSpectator =
    !alreadySeated &&
    (Boolean(current.activeGame) || current.playerOrder.length >= MAX_ROOM_PLAYERS);

  const nextOrder =
    alreadySeated || joinAsSpectator ? current.playerOrder : [...current.playerOrder, uid];
  const nextSpecs = joinAsSpectator
    ? alreadySpectating
      ? current.spectatorOrder
      : [...current.spectatorOrder, uid]
    : current.spectatorOrder.filter((id) => id !== uid);

  const now = Date.now();
  const isNew = !alreadySeated && !alreadySpectating;
  const chat = !isNew
    ? current.chat
    : [
        ...current.chat.slice(-55),
        {
          id: 'sys-' + now,
          system: true,
          text: joinAsSpectator
            ? `${cleanName} joined as a spectator (watching until next game).`
            : `${cleanName} joined the table!`,
          ts: now,
        },
      ];

  const nextKicked = { ...(current.kicked || {}) };
  delete nextKicked[uid];

  return {
    ...current,
    updatedAt: now,
    playerOrder: nextOrder,
    spectatorOrder: nextSpecs,
    kicked: nextKicked,
    players: {
      ...current.players,
      [uid]: {
        uid,
        name: cleanName,
        avatar: cleanAvatar,
        joinedAt: current.players[uid]?.joinedAt || now,
        spectator: joinAsSpectator,
        voluntarySpectator: false,
        sitOutNext: false,
      },
    },
    chat,
  };
}

export async function joinRoom(rawCode, uid, nickname, avatar = '') {
  const code = normalizeCode(rawCode);
  if (code.length < 4) {
    throw new Error('Please enter a 4-letter room code.');
  }
  const cleanName = String(nickname || '').trim().slice(0, 20);
  const cleanAvatar = String(avatar || '').trim().slice(0, 24);

  if (isFirebaseConfigured) {
    const { db, rtdb } = await getFirebaseServices();
    const roomRef = rtdb.ref(db, `rooms/${code}/public`);
    const snap = await rtdb.get(roomRef);
    if (!snap.exists()) {
      throw new Error(`Room "${code}" was not found. Double-check the code.`);
    }
    const existing = normalizeRoom(snap.val());
    const alreadyIn = Boolean(existing.players[uid]);
    const willSpectate =
      !existing.playerOrder.includes(uid) &&
      (Boolean(existing.activeGame) || existing.playerOrder.length >= MAX_ROOM_PLAYERS);
    if (!alreadyIn && willSpectate && existing.spectatorOrder.length >= MAX_ROOM_SPECTATORS) {
      throw new Error(
        `Table "${code}" is full (max ${MAX_ROOM_PLAYERS} players & ${MAX_ROOM_SPECTATORS} spectators).`
      );
    }

    await updateRoomPublic(code, (current) => {
      if (!current) return current;
      return applyJoinToRoom(current, uid, cleanName, cleanAvatar);
    });
    const updatedSnap = await rtdb.get(roomRef);
    return { code, room: normalizeRoom(updatedSnap.val()) };
  }

  const existing = useLocalServer ? await fetchServerRoom(code) : readLocalRoom(code);
  if (!existing) {
    throw new Error(`Room "${code}" was not found. Create a room first or double-check the code.`);
  }
  const alreadyIn = Boolean(existing.players[uid]);
  const willSpectate =
    !existing.playerOrder.includes(uid) &&
    (Boolean(existing.activeGame) || existing.playerOrder.length >= MAX_ROOM_PLAYERS);
  if (!alreadyIn && willSpectate && existing.spectatorOrder.length >= MAX_ROOM_SPECTATORS) {
    throw new Error(
      `Table "${code}" is full (max ${MAX_ROOM_PLAYERS} players & ${MAX_ROOM_SPECTATORS} spectators).`
    );
  }
  const updated = await updateRoomPublic(code, (current) =>
    applyJoinToRoom(current, uid, cleanName, cleanAvatar)
  );
  return { code, room: updated };
}

export function subscribeRoom(code, onChange) {
  if (isFirebaseConfigured) {
    let active = true;
    let unsubscribe = () => {};

    getFirebaseServices().then(({ db, rtdb }) => {
      if (!active) return;
      const roomRef = rtdb.ref(db, `rooms/${code}/public`);
      unsubscribe = rtdb.onValue(roomRef, (snapshot) => {
        onChange(snapshot.exists() ? normalizeRoom(snapshot.val()) : null);
      });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }

  if (useLocalServer) {
    let closed = false;
    const es = new EventSource(`/__local_rooms/${encodeURIComponent(code)}/stream`);
    es.onmessage = (event) => {
      if (closed) return;
      try {
        const parsed = JSON.parse(event.data);
        onChange(parsed ? normalizeRoom(parsed) : null);
      } catch {
        // ignore malformed heartbeat
      }
    };
    return () => {
      closed = true;
      es.close();
    };
  }

  if (!localListeners.has(code)) {
    localListeners.set(code, new Set());
  }
  localListeners.get(code).add(onChange);
  getChannel();
  onChange(readLocalRoom(code));

  return () => {
    const setForCode = localListeners.get(code);
    if (setForCode) {
      setForCode.delete(onChange);
      if (setForCode.size === 0) localListeners.delete(code);
    }
  };
}

const serverWriteQueues = new Map();

function enqueueServerWrite(code, task) {
  const prev = serverWriteQueues.get(code) || Promise.resolve();
  const next = prev.then(task, task);
  serverWriteQueues.set(code, next);
  return next;
}

export async function updateRoomPublic(code, updaterFn) {
  if (isFirebaseConfigured) {
    const { db, rtdb } = await getFirebaseServices();
    const roomRef = rtdb.ref(db, `rooms/${code}/public`);
    const result = await rtdb.runTransaction(
      roomRef,
      (raw) => {
        if (!raw) return raw;
        const normalized = normalizeRoom(raw);
        const next = updaterFn(normalized);
        if (!next) return raw;
        return stripUndefined({ ...next, updatedAt: Date.now() });
      },
      { applyLocally: false }
    );
    if (!result.committed) {
      const snap = await rtdb.get(roomRef);
      if (!snap.exists()) return null;
      const normalized = normalizeRoom(snap.val());
      const next = updaterFn(normalized);
      if (!next) return normalized;
      const stamped = stripUndefined({ ...next, updatedAt: Date.now() });
      await rtdb.set(roomRef, stamped);
      return normalizeRoom(stamped);
    }
    return result.snapshot.exists() ? normalizeRoom(result.snapshot.val()) : null;
  }

  if (useLocalServer) {
    return enqueueServerWrite(code, async () => {
      const current = await fetchServerRoom(code);
      if (!current) return null;
      const next = updaterFn(current);
      if (!next) return current;
      return putServerRoom(code, { ...next, updatedAt: Date.now() });
    });
  }

  const current = readLocalRoom(code);
  if (!current) return null;
  const next = updaterFn(current);
  if (!next) return current;
  const stamped = { ...next, updatedAt: Date.now() };
  writeLocalRoom(code, stamped);
  return stamped;
}

export async function savePlayerSecret(code, uid, secret) {
  try {
    if (secret === null) {
      sessionStorage.removeItem(`${LOCAL_SECRET_PREFIX}${code}_${uid}`);
    } else {
      sessionStorage.setItem(`${LOCAL_SECRET_PREFIX}${code}_${uid}`, JSON.stringify(secret));
    }
  } catch {
    // ignore storage errors
  }

  if (isFirebaseConfigured) {
    const { db, rtdb } = await getFirebaseServices();
    await rtdb.set(rtdb.ref(db, `rooms/${code}/secrets/${uid}`), stripUndefined(secret));
    return;
  }
  if (useLocalServer) {
    await fetch(
      `/__local_rooms/${encodeURIComponent(code)}/secrets/${encodeURIComponent(uid)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(secret),
      }
    );
  }
}

export async function loadPlayerSecret(code, uid) {
  const readLocalFallback = () => {
    try {
      const raw = sessionStorage.getItem(`${LOCAL_SECRET_PREFIX}${code}_${uid}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  if (isFirebaseConfigured) {
    try {
      const { db, rtdb } = await getFirebaseServices();
      const snap = await rtdb.get(rtdb.ref(db, `rooms/${code}/secrets/${uid}`));
      if (snap.exists()) return snap.val();
    } catch {
      // fall through to local sessionStorage mirror
    }
    return readLocalFallback();
  }
  if (useLocalServer) {
    try {
      const res = await fetch(
        `/__local_rooms/${encodeURIComponent(code)}/secrets/${encodeURIComponent(uid)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const data = await res.json();
        if (data) return data;
      }
    } catch {
      // fall through to local sessionStorage mirror
    }
    return readLocalFallback();
  }
  return readLocalFallback();
}

export async function sendChatMessage(code, uid, name, text) {
  const clean = String(text || '').trim().slice(0, 240);
  if (!clean) return;
  await updateRoomPublic(code, (room) => ({
    ...room,
    chat: [
      ...room.chat.slice(-59),
      {
        id: 'msg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        uid,
        name,
        text: clean,
        ts: Date.now(),
      },
    ],
  }));
}

const lastActivityByKey = new Map();
const activityTimers = new Map();

export function clearPendingActivity(code, uid) {
  const cacheKey = `${code}:${uid}`;
  const existingTimer = activityTimers.get(cacheKey);
  if (existingTimer) {
    clearTimeout(existingTimer);
    activityTimers.delete(cacheKey);
  }
  lastActivityByKey.delete(cacheKey);
}

export function setPlayerActivity(code, uid, text) {
  if (!code || !uid) return;
  const clean = String(text || '').trim().slice(0, 48);
  const cacheKey = `${code}:${uid}`;
  if (lastActivityByKey.get(cacheKey) === clean) return;
  lastActivityByKey.set(cacheKey, clean);

  const existingTimer = activityTimers.get(cacheKey);
  if (existingTimer) clearTimeout(existingTimer);

  const timer = setTimeout(async () => {
    activityTimers.delete(cacheKey);
    if (isFirebaseConfigured) {
      const { db, rtdb } = await getFirebaseServices();
      await rtdb.set(rtdb.ref(db, `rooms/${code}/public/activity/${uid}`), {
        text: clean,
        ts: Date.now(),
      });
      return;
    }
    if (useLocalServer) {
      await fetch(
        `/__local_rooms/${encodeURIComponent(code)}/activity/${encodeURIComponent(uid)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: clean, ts: Date.now() }),
        }
      ).catch(() => {});
      return;
    }
    await updateRoomPublic(code, (room) => {
      if (!room || !room.players?.[uid]) return room;
      const prev = room.activity?.[uid]?.text || '';
      if (prev === clean) return room;
      return {
        ...room,
        activity: {
          ...(room.activity || {}),
          [uid]: {
            text: clean,
            ts: Date.now(),
          },
        },
      };
    });
  }, 180);
  activityTimers.set(cacheKey, timer);
}

export function mergeWordsIntoWordbook(existingWordbook, entries) {
  const map = new Map();
  for (const item of existingWordbook || []) {
    if (item?.word) map.set(item.word.toLowerCase(), item);
  }
  for (const entry of entries || []) {
    if (entry?.word && !map.has(entry.word.toLowerCase())) {
      map.set(entry.word.toLowerCase(), {
        word: entry.word,
        def: entry.def || '',
        example: entry.example || '',
        level: entry.level || 'easy',
      });
    }
  }
  return Array.from(map.values()).slice(-60);
}
