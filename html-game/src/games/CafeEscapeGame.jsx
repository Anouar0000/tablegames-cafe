import React, { useEffect, useMemo, useRef, useState } from 'react';
import { promoteSpectators, updateRoomPublic } from '../lib/roomStore';
import { ESCAPE_MAPS, ESCAPE_MAP_ORDER, getEscapeMap } from '../data/escapeMaps';
import {
  playClick,
  playClockChime,
  playError,
  playHatchBell,
  playKeyBeep,
  playPowerOn,
  playSwitch,
  playTumbler,
  playUnlock,
  playVictory,
} from '../lib/soundFx';

function normalizeList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((v) => v !== undefined && v !== null);
  return Object.values(val);
}

function cryptoRandInt(maxExclusive) {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

function cryptoShuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = cryptoRandInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const GEAR_DIRS = [
  { id: 0, arrow: '↑', label: '12 (North)' },
  { id: 1, arrow: '→', label: '3 (East)' },
  { id: 2, arrow: '↓', label: '6 (South)' },
  { id: 3, arrow: '←', label: '9 (West)' },
];

const LASER_COLORS = [
  { id: 0, key: 'red', label: 'Ruby Red', dot: '#e84855' },
  { id: 1, key: 'green', label: 'Emerald Green', dot: '#3ecf7c' },
  { id: 2, key: 'blue', label: 'Sapphire Blue', dot: '#4da3ff' },
];

const WIRE_META = {
  red: { id: 'red', label: 'Crimson Wire', hex: '#e04f52' },
  gold: { id: 'gold', label: 'Amber Wire', hex: '#e8b339' },
  blue: { id: 'blue', label: 'Cobalt Wire', hex: '#4b9cff' },
};

const ROMAN_DIGITS = {
  '1': 'I',
  '2': 'II',
  '3': 'III',
  '4': 'IV',
  '5': 'V',
  '6': 'VI',
  '7': 'VII',
  '8': 'VIII',
  '9': 'IX',
};

function buildActiveEscapeState(playerOrder, mapId = 'cafe', swapRoles = false) {
  const map = getEscapeMap(mapId);
  const p0 = playerOrder[0];
  const p1 = playerOrder[1] || playerOrder[0];
  const roomAUid = swapRoles ? p1 : p0;
  const roomBUid = swapRoles ? p0 : p1;

  const breakerPatterns = [
    [true, false, true, true],
    [true, true, false, true],
    [false, true, true, true],
    [true, true, true, false],
    [true, false, true, false],
    [false, true, false, true],
    [true, false, false, true],
    [false, true, true, false],
  ];
  const breakerTarget = breakerPatterns[cryptoRandInt(breakerPatterns.length)];

  // Clockmaker signature: 4 brass gear orientations (0..3, never all 0)
  const gearTarget = [0, 1, 2, 3].map(() => cryptoRandInt(4));
  if (gearTarget.every((v) => v === 0)) gearTarget[1] = 2;

  // Museum signature: 4 laser relay colors (0..2, never all 0)
  const laserTarget = [0, 1, 2, 3].map(() => cryptoRandInt(3));
  if (laserTarget.every((v) => v === 0)) laserTarget[2] = 1;

  // Museum signature: 3-wire locker disarm sequence
  const wireOrder = cryptoShuffle(['red', 'gold', 'blue']);

  const symbolCode = cryptoShuffle(map.symbols.map((s) => s.id)).slice(0, 3);
  const hour = 1 + cryptoRandInt(11);
  const minute = [15, 30, 45][cryptoRandInt(3)];
  const safeCode = Array.from({ length: 4 }, () => String(1 + cryptoRandInt(9))).join('');
  const doorADialTarget = 1 + cryptoRandInt(6);
  const doorBDialTarget = 1 + cryptoRandInt(6);

  return {
    type: 'cafe-escape',
    matchId: 'esc-' + Date.now(),
    mapId: map.id,
    chapter: map.title,
    startedAt: Date.now(),
    finishedAt: null,
    phase: 'playing', // 'setup' | 'playing' | 'escaped'
    roles: {
      roomA: roomAUid,
      roomB: roomBUid,
    },
    seed: {
      breakerTarget,
      gearTarget,
      laserTarget,
      wireOrder,
      symbolCode,
      clockTarget: { hour, minute },
      safeCode,
      doorADialTarget,
      doorBDialTarget,
    },
    breakers: [false, false, false, false],
    gearAngles: [0, 0, 0, 0],
    laserChannels: [0, 0, 0, 0],
    powerOn: false,
    drawerUnlocked: false,
    lockerUnscrewed: false,
    wiresCut: [],
    grinderSolved: false,
    safeUnlocked: false,
    clockSolved: false,
    doorAUnlocked: false,
    doorBUnlocked: false,
    inventory: {
      roomA: [],
      roomB: [],
    },
    notes: [],
    lastHatchEvent: null,
    hatchCount: 0,
    hintsUsed: 0,
    log: [map.text.introLog],
  };
}

// Opens on the 3-Map Selection Screen before starting!
export function createInitialCafeEscapeState(playerOrder, preferredMapId = 'cafe') {
  const map = getEscapeMap(preferredMapId);
  return {
    type: 'cafe-escape',
    matchId: 'esc-setup-' + Date.now(),
    mapId: map.id,
    chapter: map.title,
    phase: 'setup',
    roles: {
      roomA: playerOrder[0],
      roomB: playerOrder[1] || playerOrder[0],
    },
    inventory: { roomA: [], roomB: [] },
    log: [],
  };
}

function formatTimeMMSS(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatClock(hour, minute) {
  return `${hour}:${String(minute).padStart(2, '0')}`;
}

/* Rich item icon renderer: painted JPG when available, or bespoke metallic/gem SVG medallion */
export function EscapeItemThumb({ item, className = 'esc-dock-img' }) {
  if (!item) return null;
  if (item.image) {
    return <img src={item.image} alt={item.name} className={className} draggable={false} />;
  }
  return (
    <svg viewBox="0 0 64 64" className={className} aria-label={item.name}>
      <rect width="64" height="64" rx="8" fill="#1a130e" />
      {item.svgKey === 'wind_key' && (
        <g>
          <defs>
            <linearGradient id="brassKeyGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fae08c" />
              <stop offset="50%" stopColor="#c99232" />
              <stop offset="100%" stopColor="#704a12" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="11" fill="none" stroke="url(#brassKeyGrad)" strokeWidth="4.5" />
          <circle cx="40" cy="24" r="11" fill="none" stroke="url(#brassKeyGrad)" strokeWidth="4.5" />
          <rect x="28.5" y="24" width="7" height="27" rx="3" fill="url(#brassKeyGrad)" stroke="#4f330a" strokeWidth="1.2" />
          <circle cx="32" cy="50" r="5" fill="#1a130e" stroke="url(#brassKeyGrad)" strokeWidth="3.2" />
          <circle cx="32" cy="24" r="4" fill="#fae08c" />
        </g>
      )}
      {item.svgKey === 'monocle' && (
        <g>
          <defs>
            <radialGradient id="prismGlass" cx="38%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#d9ffff" />
              <stop offset="45%" stopColor="#5ed3e6" />
              <stop offset="100%" stopColor="#266485" />
            </radialGradient>
          </defs>
          <circle cx="30" cy="29" r="16" fill="url(#prismGlass)" stroke="#d9a64c" strokeWidth="4.5" />
          <circle cx="30" cy="29" r="12" fill="none" stroke="#fff3c4" strokeWidth="1" opacity="0.7" />
          <path d="M23 23 Q28 19 34 22" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />
          <path d="M43 40 C48 45 50 51 45 55 C41 58 37 54 40 50" fill="none" stroke="#d9a64c" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}
      {item.svgKey === 'uv_light' && (
        <g transform="rotate(-35 32 32)">
          <defs>
            <radialGradient id="uvGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#e8b8ff" />
              <stop offset="60%" stopColor="#9c45ff" />
              <stop offset="100%" stopColor="#4c1b8a" />
            </radialGradient>
          </defs>
          <rect x="24" y="22" width="16" height="30" rx="4" fill="#2c282b" stroke="#b98a3e" strokeWidth="2" />
          <path d="M20 14 H44 L40 24 H24 Z" fill="#463e45" stroke="#d49e3a" strokeWidth="2" />
          <ellipse cx="32" cy="14" rx="11" ry="4" fill="url(#uvGlow)" stroke="#e5c2ff" strokeWidth="1.2" />
          <circle cx="32" cy="34" r="3" fill="#c77dff" />
        </g>
      )}
      {item.svgKey === 'ruby_pass' && (
        <g>
          <rect x="12" y="16" width="40" height="32" rx="6" fill="#63151d" stroke="#e5b85c" strokeWidth="2.8" />
          <polygon points="32,21 41,30 32,43 23,30" fill="#e0364a" stroke="#ffd29d" strokeWidth="1.6" />
          <polygon points="32,24 37,30 32,38 27,30" fill="#ff7a8a" opacity="0.7" />
          <circle cx="18" cy="22" r="2" fill="#f6d58f" />
          <circle cx="46" cy="42" r="2" fill="#f6d58f" />
        </g>
      )}
      {item.svgKey === 'sapphire_card' && (
        <g>
          <rect x="12" y="16" width="40" height="32" rx="6" fill="#152c4a" stroke="#c8d9eb" strokeWidth="2.8" />
          <path d="M32 21 L42 26 V33 C42 38 37 42 32 44 C27 42 22 38 22 33 V26 Z" fill="#2b7de0" stroke="#d4ecff" strokeWidth="1.6" />
          <path d="M32 25 L37 28 V33 C37 36 34.5 38.5 32 39.8 Z" fill="#7bc0ff" opacity="0.65" />
          <rect x="16" y="21" width="6" height="4" rx="1" fill="#e0c27d" />
        </g>
      )}
    </svg>
  );
}

/* Custom crisp SVG icons for all 18 thematic symbols (Café, Clockmaker, Museum) */
function EscapeSymbolIcon({ id, size = 34 }) {
  switch (id) {
    // Café symbols
    case 'bean':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <ellipse cx="20" cy="20" rx="11" ry="14" transform="rotate(-24 20 20)" fill="#6b3f22" stroke="#361c0d" strokeWidth="2" />
          <path d="M14 10 C19 16 21 24 26 30" fill="none" stroke="#f4e2c2" strokeWidth="2.3" strokeLinecap="round" />
        </svg>
      );
    case 'cup':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <path d="M9 15 H28 V24 C28 29 24 32 18.5 32 C13 32 9 29 9 24 Z" fill="#f7ebd5" stroke="#5b3b21" strokeWidth="2" />
          <path d="M28 18 H31.5 C33.5 18 34.5 19.5 34.5 21.5 C34.5 23.5 33.5 25 31.5 25 H28" fill="none" stroke="#5b3b21" strokeWidth="2.2" />
          <path d="M15 11 Q16 8 15 6 M21 11 Q22 8 21 6" fill="none" stroke="#b97b38" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'croissant':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <path d="M7 25 C8 14 15 10 20 10 C25 10 32 14 33 25 C29 22 25 21 20 21 C15 21 11 22 7 25 Z" fill="#d9973b" stroke="#6e4312" strokeWidth="2" strokeLinejoin="round" />
          <path d="M15 12 L16 21 M25 12 L24 21" stroke="#8c5416" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'leaf':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <path d="M10 30 C10 15 20 8 31 9 C31 20 24 30 10 30 Z" fill="#4f945c" stroke="#234d2b" strokeWidth="2" strokeLinejoin="round" />
          <path d="M11 29 L26 14" stroke="#d9f2d8" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <path d="M20 6 L24.2 14.8 L34 16.2 L26.9 23 L28.6 32.8 L20 28.1 L11.4 32.8 L13.1 23 L6 16.2 L15.8 14.8 Z" fill="#e6b03c" stroke="#755110" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case 'kettle':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <path d="M11 19 C11 15 27 15 27 19 L29 30 H9 Z" fill="#c27a34" stroke="#593310" strokeWidth="2" strokeLinejoin="round" />
          <path d="M14 16 C14 9 24 9 24 16" fill="none" stroke="#593310" strokeWidth="2.2" />
          <path d="M27 21 L34 16" stroke="#593310" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="19" cy="14" r="2" fill="#593310" />
        </svg>
      );

    // Clockmaker symbols
    case 'gear':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <circle cx="20" cy="20" r="10" fill="#d49e3a" stroke="#5e3e0c" strokeWidth="2.2" />
          <circle cx="20" cy="20" r="4" fill="#fbf2df" stroke="#5e3e0c" strokeWidth="1.8" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <rect key={deg} x="18" y="4" width="4" height="6" rx="1" fill="#b88428" stroke="#5e3e0c" strokeWidth="1" transform={`rotate(${deg} 20 20)`} />
          ))}
        </svg>
      );
    case 'hourglass':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <rect x="10" y="6" width="20" height="3.5" rx="1.5" fill="#704a1f" />
          <rect x="10" y="30.5" width="20" height="3.5" rx="1.5" fill="#704a1f" />
          <path d="M13 10 H27 L21 20 L27 30 H13 L19 20 Z" fill="#efe2c0" stroke="#704a1f" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="15,29 25,29 20,23" fill="#d49e3a" />
        </svg>
      );
    case 'sun':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <circle cx="20" cy="20" r="8" fill="#f0b63a" stroke="#7a510c" strokeWidth="2" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line key={deg} x1="20" y1="5" x2="20" y2="9" stroke="#c98518" strokeWidth="2.5" strokeLinecap="round" transform={`rotate(${deg} 20 20)`} />
          ))}
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <path d="M25 8 C17 9 11 15 11 22 C11 29 17 34 25 33 C19 30 18 24 19 18 C20 13 22 10 25 8 Z" fill="#7ea3c9" stroke="#2c4866" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case 'bell':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <path d="M20 8 C14 8 11 13 11 20 L8 28 H32 L29 20 C29 13 26 8 20 8 Z" fill="#d9a64c" stroke="#664510" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="20" cy="31" r="3" fill="#664510" />
        </svg>
      );
    case 'compass':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <circle cx="20" cy="20" r="13" fill="#f7ebd5" stroke="#5e4016" strokeWidth="2.2" />
          <polygon points="20,9 24,20 20,31 16,20" fill="#9b3333" stroke="#4f1717" strokeWidth="1.2" />
          <circle cx="20" cy="20" r="2.5" fill="#fae08c" />
        </svg>
      );

    // Museum symbols
    case 'crown':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <path d="M7 29 L9 14 L16 21 L20 11 L24 21 L31 14 L33 29 Z" fill="#e5b33d" stroke="#6e4b0c" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="20" cy="24" r="2.2" fill="#b32d3b" />
        </svg>
      );
    case 'vase':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <path d="M15 9 H25 L23 15 C28 18 29 25 25 32 H15 C11 25 12 18 17 15 Z" fill="#c7683e" stroke="#592812" strokeWidth="2" strokeLinejoin="round" />
          <line x1="13" y1="22" x2="27" y2="22" stroke="#f5deb3" strokeWidth="2" />
        </svg>
      );
    case 'mask':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <path d="M9 11 H31 V21 C31 28 26 33 20 34 C14 33 9 28 9 21 Z" fill="#efe2c4" stroke="#5c472e" strokeWidth="2" />
          <ellipse cx="15" cy="19" rx="2.6" ry="1.8" fill="#2a1e14" />
          <ellipse cx="25" cy="19" rx="2.6" ry="1.8" fill="#2a1e14" />
          <path d="M15 26 Q20 30 25 26" fill="none" stroke="#9b3333" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'scroll':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <rect x="11" y="9" width="18" height="22" rx="2" fill="#f3e3be" stroke="#6e4f28" strokeWidth="2" />
          <rect x="8" y="8" width="24" height="4" rx="2" fill="#b88428" stroke="#593a0c" strokeWidth="1.3" />
          <rect x="8" y="28" width="24" height="4" rx="2" fill="#b88428" stroke="#593a0c" strokeWidth="1.3" />
          <line x1="15" y1="17" x2="25" y2="17" stroke="#7c5d38" strokeWidth="1.8" />
          <line x1="15" y1="22" x2="23" y2="22" stroke="#7c5d38" strokeWidth="1.8" />
        </svg>
      );
    case 'diamond':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <polygon points="20,7 33,17 20,34 7,17" fill="#5aa9e6" stroke="#1e4970" strokeWidth="2" strokeLinejoin="round" />
          <polyline points="7,17 33,17" stroke="#d4f0ff" strokeWidth="1.6" />
          <polyline points="14,17 20,7 26,17 20,34 14,17" fill="none" stroke="#d4f0ff" strokeWidth="1.4" />
        </svg>
      );
    case 'pillar':
    default:
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <rect x="9" y="8" width="22" height="4" rx="1.5" fill="#e6dcc8" stroke="#5c5142" strokeWidth="1.8" />
          <rect x="13" y="12" width="14" height="17" fill="#f5efe2" stroke="#5c5142" strokeWidth="1.8" />
          <line x1="17" y1="13" x2="17" y2="28" stroke="#a69882" strokeWidth="1.5" />
          <line x1="23" y1="13" x2="23" y2="28" stroke="#a69882" strokeWidth="1.5" />
          <rect x="9" y="29" width="22" height="4" rx="1.5" fill="#e6dcc8" stroke="#5c5142" strokeWidth="1.8" />
        </svg>
      );
  }
}

/* Painted 16:9 Room Renderer + Pixel-Mapped Interactive Hotspots */
function PaintedEscapeRoom({ map, roomSide, game, onInspect, activeSpot, showLabels }) {
  const power = Boolean(game.powerOn);
  const roomCfg = roomSide === 'roomA' ? map.roomA : map.roomB;
  const rawSpots = roomSide === 'roomA' ? map.hotspotsA : map.hotspotsB;

  const spots = rawSpots.map((sp) => {
    let status = '';
    let solved = false;
    if (sp.kind === 'doorA') {
      status = game.doorAUnlocked ? '✓' : '🔒';
      solved = Boolean(game.doorAUnlocked);
    } else if (sp.kind === 'doorB') {
      status = game.doorBUnlocked ? '✓' : '🔒';
      solved = Boolean(game.doorBUnlocked);
    } else if (sp.kind === 'clock') {
      status = game.clockSolved ? '✓' : '';
      solved = Boolean(game.clockSolved);
    } else if (sp.kind === 'gauge') {
      status = power ? '⚡' : 'OFF';
      solved = power;
    } else if (sp.kind === 'breakers') {
      status = power ? '⚡ ON' : 'OFF';
      solved = power;
    } else if (sp.kind === 'reveal') {
      status = power ? '💡' : 'Dim';
      solved = Boolean(game.safeUnlocked);
    } else if (sp.kind === 'drawer') {
      status = game.drawerUnlocked ? '✓' : '🔒';
      solved = Boolean(game.drawerUnlocked);
    } else if (sp.kind === 'safe') {
      status = game.safeUnlocked ? '✓' : '🔒';
      solved = Boolean(game.safeUnlocked);
    } else if (sp.kind === 'grinder') {
      status = game.grinderSolved ? '✓' : '⚙️';
      solved = Boolean(game.grinderSolved);
    } else if (sp.kind === 'ledger') {
      status = power ? '📖' : 'Dark';
      solved = Boolean(game.drawerUnlocked);
    } else if (sp.kind === 'hatch') {
      status = '⇄';
    }
    return { ...sp, status, solved };
  });

  return (
    <div className={`esc-photo-wrap ${power ? 'is-lit' : 'is-dim'}`}>
      <img src={roomCfg.image} alt={roomCfg.alt} className="esc-room-photo" draggable={false} />
      <div className="esc-photo-vignette" aria-hidden="true" />

      {spots.map((spot) => (
        <button
          key={spot.id}
          type="button"
          className={`esc-spot-btn ${activeSpot === spot.id ? 'is-active' : ''} ${
            spot.solved ? 'is-solved' : ''
          } ${showLabels ? 'show-label' : ''}`}
          style={spot.style}
          onClick={() => onInspect(spot.id)}
          aria-label={`${spot.label}${spot.status ? ` (${spot.status})` : ''}`}
        >
          <span className="esc-spot-pill">
            {spot.label}
            {spot.status ? ` ${spot.status}` : ''}
          </span>
        </button>
      ))}
    </div>
  );
}

/* ==========================================================================
   MAIN GAME COMPONENT: 3-CHAPTER VISUAL 2P ESCAPE ROOMS
   ========================================================================== */
export function CafeEscapeGame({ room, uid, onExitToLobby, onActivity }) {
  const game = room.game;
  const map = getEscapeMap(game.mapId);
  const txt = map.text;

  const [activeSpot, setActiveSpot] = useState(null);
  const [showRules, setShowRules] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [hintText, setHintText] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Local interactive modal state
  const [symbolGuess, setSymbolGuess] = useState(() => map.symbols.slice(0, 3).map((s) => s.id));
  const [safeDigits, setSafeDigits] = useState('');
  const [clockHour, setClockHour] = useState(12);
  const [clockMinute, setClockMinute] = useState(0);
  const [lensActive, setLensActive] = useState(false);
  const [lensPos, setLensPos] = useState(50);
  const [doorDial, setDoorDial] = useState(1);
  const [noteDraft, setNoteDraft] = useState('');

  // Keep symbolGuess synced whenever map switches
  useEffect(() => {
    setSymbolGuess(map.symbols.slice(0, 3).map((s) => s.id));
    setSafeDigits('');
    setClockHour(12);
    setClockMinute(0);
    setDoorDial(1);
    setActiveSpot(null);
    setHintText('');
    setFeedback('');
  }, [game.matchId, game.mapId]);

  const nameOf = (pid) => room.players?.[pid]?.name || 'Player';
  const myRoomSide = game.roles?.roomA === uid ? 'roomA' : 'roomB';
  const partnerRoomSide = myRoomSide === 'roomA' ? 'roomB' : 'roomA';
  const partnerUid = game.roles?.[partnerRoomSide];
  const partnerName = nameOf(partnerUid);
  const myRoomMeta = myRoomSide === 'roomA' ? map.roomA : map.roomB;
  const partnerRoomMeta = partnerRoomSide === 'roomA' ? map.roomA : map.roomB;

  const myInventory = normalizeList(game.inventory?.[myRoomSide]);
  const partnerInventory = normalizeList(game.inventory?.[partnerRoomSide]);
  const hasItem = (itemId) => myInventory.includes(itemId);

  // Reactive cross-room sound effects (never fire on initial mount)
  const prevPowerRef = useRef(Boolean(game.powerOn));
  const prevHatchTsRef = useRef(game.lastHatchEvent?.ts || 0);
  const prevPhaseRef = useRef(game.phase);

  useEffect(() => {
    if (game.powerOn && !prevPowerRef.current) playPowerOn();
    prevPowerRef.current = Boolean(game.powerOn);
  }, [game.powerOn]);

  useEffect(() => {
    const ts = game.lastHatchEvent?.ts || 0;
    if (ts && ts !== prevHatchTsRef.current && game.lastHatchEvent?.toRoom === myRoomSide) {
      playHatchBell();
    }
    prevHatchTsRef.current = ts;
  }, [game.lastHatchEvent?.ts, game.lastHatchEvent?.toRoom, myRoomSide]);

  useEffect(() => {
    if (game.phase === 'escaped' && prevPhaseRef.current !== 'escaped') {
      playVictory();
    }
    prevPhaseRef.current = game.phase;
  }, [game.phase]);

  useEffect(() => {
    if (game.phase !== 'playing') return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [game.phase]);

  useEffect(() => {
    setFeedback('');
    setLensActive(false);
    setLensPos(50);
  }, [activeSpot]);

  const elapsedMs = (game.finishedAt || nowMs) - (game.startedAt || nowMs);

  const solvedCount = useMemo(() => {
    let c = 0;
    if (game.powerOn) c += 1;
    if (game.drawerUnlocked && game.grinderSolved) c += 1;
    if (game.safeUnlocked) c += 1;
    if (game.clockSolved) c += 1;
    if (game.doorAUnlocked && game.doorBUnlocked) c += 1;
    return c;
  }, [
    game.powerOn,
    game.drawerUnlocked,
    game.grinderSolved,
    game.safeUnlocked,
    game.clockSolved,
    game.doorAUnlocked,
    game.doorBUnlocked,
  ]);

  const mutateGame = async (updater) => {
    setBusy(true);
    try {
      await updateRoomPublic(room.code, (current) => {
        if (!current?.game || current.game.type !== 'cafe-escape') return current;
        return updater(current);
      });
    } finally {
      setBusy(false);
    }
  };

  // --- SETUP PHASE ACTIONS ---
  const handleSelectMap = async (mapId) => {
    if (busy || game.phase !== 'setup') return;
    const chosen = getEscapeMap(mapId);
    await mutateGame((current) => ({
      ...current,
      game: {
        ...current.game,
        mapId: chosen.id,
        chapter: chosen.title,
      },
    }));
  };

  const handleStartChosenMap = async () => {
    if (busy) return;
    await updateRoomPublic(room.code, (current) => {
      if (!current?.game) return current;
      const promoted = promoteSpectators(current);
      const chosenId = promoted.game?.mapId || 'cafe';
      return {
        ...promoted,
        game: buildActiveEscapeState(promoted.playerOrder, chosenId, false),
      };
    });
  };

  const handleOpenMapPicker = async () => {
    if (busy) return;
    setActiveSpot(null);
    setHintText('');
    await updateRoomPublic(room.code, (current) => {
      if (!current) return current;
      const promoted = promoteSpectators(current);
      return {
        ...promoted,
        game: createInitialCafeEscapeState(promoted.playerOrder, promoted.game?.mapId || 'cafe'),
      };
    });
  };

  // --- GAMEPLAY ACTIONS ---
  const handleToggleBreaker = async (idx) => {
    if (busy || game.powerOn) return;
    playSwitch(!Boolean(game.breakers?.[idx]));
    onActivity?.('Adjusting switches...');
    await mutateGame((current) => {
      const g = current.game;
      const curMap = getEscapeMap(g.mapId);
      const nextBreakers = [0, 1, 2, 3].map((i) =>
        i === idx ? !Boolean(g.breakers?.[i]) : Boolean(g.breakers?.[i])
      );
      const target = normalizeList(g.seed?.breakerTarget);
      const matched =
        target.length === 4 && nextBreakers.every((val, i) => val === Boolean(target[i]));
      const nextLog = [...normalizeList(g.log)];
      if (matched) nextLog.push(curMap.text.powerRestoredLog);
      return {
        ...current,
        game: {
          ...g,
          breakers: nextBreakers,
          powerOn: matched ? true : g.powerOn,
          log: nextLog.slice(-14),
        },
      };
    });
  };

  const handleTrySymbolLock = async () => {
    if (busy || game.drawerUnlocked) return;
    const target = normalizeList(game.seed?.symbolCode);
    const matched = target.length === 3 && symbolGuess.every((sym, i) => sym === target[i]);
    if (!matched) {
      playError();
      setFeedback(`The lock refuses to budge — ask ${partnerName} to double-check the 3-symbol order!`);
      return;
    }
    playUnlock();
    onActivity?.('Unlocked symbol lock!');
    setFeedback('');
    await mutateGame((current) => {
      const g = current.game;
      if (g.drawerUnlocked) return current;
      const curMap = getEscapeMap(g.mapId);
      const invA = [...normalizeList(g.inventory?.roomA)];
      if (!invA.includes('tool')) invA.push('tool');
      const nextLog = [
        ...normalizeList(g.log),
        `🔓 ${nameOf(uid)} ${curMap.text.drawerOpenedLog}`,
      ];
      return {
        ...current,
        game: {
          ...g,
          drawerUnlocked: true,
          inventory: { roomA: invA, roomB: normalizeList(g.inventory?.roomB) },
          log: nextLog.slice(-14),
        },
      };
    });
  };

  const handleRotateGear = async (idx) => {
    if (busy || game.powerOn) return;
    playTumbler();
    onActivity?.('Aligning brass gears...');
    await mutateGame((current) => {
      const g = current.game;
      const curMap = getEscapeMap(g.mapId);
      const nextAngles = [0, 1, 2, 3].map((i) => {
        const cur = Number(g.gearAngles?.[i] || 0);
        return i === idx ? (cur + 1) % 4 : cur;
      });
      const target = normalizeList(g.seed?.gearTarget);
      const matched =
        target.length === 4 && nextAngles.every((val, i) => val === Number(target[i]));
      const nextLog = [...normalizeList(g.log)];
      if (matched) nextLog.push(curMap.text.powerRestoredLog);
      return {
        ...current,
        game: {
          ...g,
          gearAngles: nextAngles,
          powerOn: matched ? true : g.powerOn,
          log: nextLog.slice(-14),
        },
      };
    });
  };

  const handleCycleLaser = async (idx) => {
    if (busy || game.powerOn) return;
    playSwitch(true);
    onActivity?.('Tuning laser relays...');
    await mutateGame((current) => {
      const g = current.game;
      const curMap = getEscapeMap(g.mapId);
      const nextCh = [0, 1, 2, 3].map((i) => {
        const cur = Number(g.laserChannels?.[i] || 0);
        return i === idx ? (cur + 1) % 3 : cur;
      });
      const target = normalizeList(g.seed?.laserTarget);
      const matched =
        target.length === 4 && nextCh.every((val, i) => val === Number(target[i]));
      const nextLog = [...normalizeList(g.log)];
      if (matched) nextLog.push(curMap.text.powerRestoredLog);
      return {
        ...current,
        game: {
          ...g,
          laserChannels: nextCh,
          powerOn: matched ? true : g.powerOn,
          log: nextLog.slice(-14),
        },
      };
    });
  };

  const handleCutMuseumWire = async (wireId) => {
    if (busy || game.grinderSolved || !game.lockerUnscrewed) return;
    const cutSoFar = normalizeList(game.wiresCut);
    if (cutSoFar.includes(wireId)) return;
    const targetOrder = normalizeList(game.seed?.wireOrder);
    const expected = targetOrder[cutSoFar.length];

    if (wireId !== expected) {
      playError();
      setFeedback('⚡ Alarm spark! Wrong wire order — wires reset! Ask your partner for the sticker inside the Crown Case.');
      await mutateGame((current) => ({
        ...current,
        game: {
          ...current.game,
          wiresCut: [],
        },
      }));
      return;
    }

    const nextCut = [...cutSoFar, wireId];
    const allCut = nextCut.length >= 3;
    setFeedback('');
    if (allCut) {
      playUnlock();
    } else {
      playSwitch(true);
    }

    await mutateGame((current) => {
      const g = current.game;
      if (g.grinderSolved) return current;
      const curMap = getEscapeMap(g.mapId);
      const invB = [...normalizeList(g.inventory?.roomB)];
      const nextLog = [...normalizeList(g.log)];
      if (allCut) {
        if (!invB.includes('scanner')) invB.push('scanner');
        nextLog.push(`🔦 ${nameOf(uid)} ${curMap.text.grinderSolvedLog}`);
      }
      return {
        ...current,
        game: {
          ...g,
          wiresCut: nextCut,
          grinderSolved: allCut ? true : g.grinderSolved,
          inventory: { roomA: normalizeList(g.inventory?.roomA), roomB: invB },
          log: nextLog.slice(-14),
        },
      };
    });
  };

  const handleAddClueNote = async (e) => {
    e.preventDefault();
    const clean = noteDraft.trim().slice(0, 48);
    if (!clean || busy) return;
    playClick();
    setNoteDraft('');
    await mutateGame((current) => {
      const existing = normalizeList(current.game.notes);
      const nextNotes = [
        ...existing,
        { id: 'n-' + Date.now(), by: nameOf(uid), text: clean },
      ].slice(-6);
      return {
        ...current,
        game: {
          ...current.game,
          notes: nextNotes,
        },
      };
    });
  };

  const handleDeleteClueNote = async (noteId) => {
    if (busy) return;
    playClick();
    await mutateGame((current) => ({
      ...current,
      game: {
        ...current.game,
        notes: normalizeList(current.game.notes).filter((n) => n.id !== noteId),
      },
    }));
  };

  const handleUseToolOnGrinder = async () => {
    if (busy || game.grinderSolved || !hasItem('tool')) return;
    playUnlock();
    onActivity?.('Using tool...');
    await mutateGame((current) => {
      const g = current.game;
      if (g.grinderSolved) return current;
      const curMap = getEscapeMap(g.mapId);
      const invB = normalizeList(g.inventory?.roomB).filter((it) => it !== 'tool');
      // Museum Heist: Screwdriver opens the bolted lid -> reveals 3-wire disarm puzzle!
      if (curMap.id === 'museum') {
        const nextLog = [
          ...normalizeList(g.log),
          `🪛 ${nameOf(uid)} unscrewed the Security Locker lid — 3 colored alarm wires inside!`,
        ];
        return {
          ...current,
          game: {
            ...g,
            lockerUnscrewed: true,
            wiresCut: [],
            inventory: { roomA: normalizeList(g.inventory?.roomA), roomB: invB },
            log: nextLog.slice(-14),
          },
        };
      }
      if (!invB.includes('scanner')) invB.push('scanner');
      const nextLog = [
        ...normalizeList(g.log),
        `⚙️ ${nameOf(uid)} ${curMap.text.grinderSolvedLog}`,
      ];
      return {
        ...current,
        game: {
          ...g,
          grinderSolved: true,
          inventory: { roomA: normalizeList(g.inventory?.roomA), roomB: invB },
          log: nextLog.slice(-14),
        },
      };
    });
  };

  const handleTrySafeCode = async () => {
    if (busy || game.safeUnlocked) return;
    if (safeDigits.length !== 4) {
      setFeedback('Enter all 4 digits first.');
      return;
    }
    if (safeDigits !== String(game.seed?.safeCode || '')) {
      playError();
      setFeedback(`Wrong 4-digit code! Ask ${partnerName} to scan with the ${map.items.scanner.name}.`);
      setSafeDigits('');
      return;
    }
    playUnlock();
    onActivity?.('Cracked the safe!');
    setFeedback('');
    await mutateGame((current) => {
      const g = current.game;
      if (g.safeUnlocked) return current;
      const curMap = getEscapeMap(g.mapId);
      const invB = [...normalizeList(g.inventory?.roomB)];
      if (!invB.includes('keyB')) invB.push('keyB');
      const nextLog = [
        ...normalizeList(g.log),
        `🗝️ ${nameOf(uid)} ${curMap.text.safeOpenedLog}`,
      ];
      return {
        ...current,
        game: {
          ...g,
          safeUnlocked: true,
          inventory: { roomA: normalizeList(g.inventory?.roomA), roomB: invB },
          log: nextLog.slice(-14),
        },
      };
    });
  };

  const handleTryClock = async () => {
    if (busy || game.clockSolved) return;
    const target = game.seed?.clockTarget;
    if (!target || clockHour !== target.hour || clockMinute !== target.minute) {
      playError();
      setFeedback(`No chime yet — check the exact time from ${partnerName}’s room!`);
      return;
    }
    playClockChime();
    onActivity?.('Chiming the clock!');
    setFeedback('');
    await mutateGame((current) => {
      const g = current.game;
      if (g.clockSolved) return current;
      const curMap = getEscapeMap(g.mapId);
      const invA = [...normalizeList(g.inventory?.roomA)];
      if (!invA.includes('keyA')) invA.push('keyA');
      const nextLog = [
        ...normalizeList(g.log),
        `🕰️ ${nameOf(uid)} ${curMap.text.clockOpenedLog}`,
      ];
      return {
        ...current,
        game: {
          ...g,
          clockSolved: true,
          inventory: { roomA: invA, roomB: normalizeList(g.inventory?.roomB) },
          log: nextLog.slice(-14),
        },
      };
    });
  };

  const handleSendViaHatch = async (itemId) => {
    if (busy || !hasItem(itemId)) return;
    playHatchBell();
    const item = map.items[itemId];
    onActivity?.(`Passing ${item?.name || 'item'} through ${map.hatchName}...`);
    await mutateGame((current) => {
      const g = current.game;
      const curMap = getEscapeMap(g.mapId);
      const fromList = normalizeList(g.inventory?.[myRoomSide]);
      if (!fromList.includes(itemId)) return current;
      const nextFrom = fromList.filter((x) => x !== itemId);
      const nextTo = [...normalizeList(g.inventory?.[partnerRoomSide]), itemId];
      const nextLog = [
        ...normalizeList(g.log),
        `⇄ ${nameOf(uid)} sent ${item?.icon || ''} ${item?.name || itemId} through the ${curMap.hatchName} to ${partnerName}!`,
      ];
      return {
        ...current,
        game: {
          ...g,
          inventory: {
            ...g.inventory,
            [myRoomSide]: nextFrom,
            [partnerRoomSide]: nextTo,
          },
          hatchCount: (g.hatchCount || 0) + 1,
          lastHatchEvent: {
            ts: Date.now(),
            fromUid: uid,
            toRoom: partnerRoomSide,
            itemId,
          },
          log: nextLog.slice(-14),
        },
      };
    });
  };

  const handleTryExitDoor = async () => {
    if (busy) return;
    const isA = myRoomSide === 'roomA';
    const neededKey = isA ? 'keyA' : 'keyB';
    const neededDial = isA ? game.seed?.doorADialTarget : game.seed?.doorBDialTarget;

    if (!hasItem(neededKey)) {
      playError();
      setFeedback(`You need the ${map.items[neededKey].icon} ${map.items[neededKey].name} to unlock this exit!`);
      return;
    }
    if (doorDial !== neededDial) {
      playError();
      setFeedback(`Seal Dial #${doorDial} won’t budge! Ask ${partnerName} for your Seal Number.`);
      return;
    }
    playUnlock();
    setFeedback('');
    onActivity?.('Unlocking exit bolt!');
    await mutateGame((current) => {
      const g = current.game;
      const curMap = getEscapeMap(g.mapId);
      const nextA = isA ? true : Boolean(g.doorAUnlocked);
      const nextB = isA ? Boolean(g.doorBUnlocked) : true;
      const bothOpen = nextA && nextB;
      const nextMyInv = normalizeList(g.inventory?.[myRoomSide]).filter((x) => x !== neededKey);
      const nextLog = [
        ...normalizeList(g.log),
        bothOpen
          ? `${curMap.text.escapedTitle} Both exits unlocked together!`
          : `🔓 ${nameOf(uid)} unlocked ${isA ? curMap.text.doorATitle : curMap.text.doorBTitle}! Waiting on partner...`,
      ];
      return {
        ...current,
        game: {
          ...g,
          doorAUnlocked: nextA,
          doorBUnlocked: nextB,
          phase: bothOpen ? 'escaped' : 'playing',
          finishedAt: bothOpen ? Date.now() : g.finishedAt,
          inventory: {
            ...g.inventory,
            [myRoomSide]: nextMyInv,
          },
          log: nextLog.slice(-14),
        },
      };
    });
  };

  const handleSmartHint = async () => {
    let tip = '';
    if (!game.powerOn) {
      if (map.id === 'clockmaker') {
        tip =
          myRoomSide === 'roomA'
            ? `Inspect your Tension Diagram and read the 4 Brass Gear arrow directions (↑/→/↓/←) to ${partnerName}.`
            : `Ask ${partnerName} to read the 4 Brass Gear arrow directions from the Study’s Tension Diagram, then spin your 4 Brass Gears to match!`;
      } else if (map.id === 'museum') {
        tip =
          myRoomSide === 'roomA'
            ? `Inspect the Curator Plaque and tell ${partnerName} the 4 glowing crystal colors (Red/Green/Blue) in order.`
            : `Ask ${partnerName} for the 4 crystal colors on the Curator Plaque, then tune your 4 Laser Relays to match!`;
      } else {
        tip =
          myRoomSide === 'roomA'
            ? `Inspect ${txt.powerGaugeTitle} and read which of the 4 switches should be ON vs OFF to ${partnerName}.`
            : `Ask ${partnerName} to inspect ${txt.powerGaugeTitle} in ${map.roomA.name}, then match those 4 switches in ${txt.breakerTitle}!`;
      }
    } else if (!game.drawerUnlocked) {
      tip =
        myRoomSide === 'roomA'
          ? `Ask ${partnerName} for the 3-symbol sequence in ${txt.ledgerTitle}, then enter it into ${txt.drawerTitle}.`
          : `Now that power is ON, open ${txt.ledgerTitle} and describe the 3 symbols in order to ${partnerName}!`;
    } else if (!game.grinderSolved) {
      if (map.id === 'museum' && game.lockerUnscrewed) {
        tip =
          myRoomSide === 'roomA'
            ? `Check inside your unlocked Crown Case — there is a 3-color Wire Disarm Sticker for ${partnerName}’s Security Locker!`
            : `Ask ${partnerName} to open their unlocked Crown Case and read the 3-color Wire Disarm Order!`;
      } else if (hasItem('tool') && myRoomSide === 'roomA') {
        tip = `Slide the ${map.items.tool.name} through the ${map.hatchName} to ${partnerName}!`;
      } else if (hasItem('tool') && myRoomSide === 'roomB') {
        tip = `Open ${txt.grinderTitle} and use the ${map.items.tool.name}!`;
      } else {
        tip = `Pass the ${map.items.tool.name} through the ${map.hatchName} to use on ${txt.grinderTitle}.`;
      }
    } else if (!game.safeUnlocked) {
      if (hasItem('scanner') && myRoomSide === 'roomB') {
        tip = `Slide the ${map.items.scanner.name} through the ${map.hatchName} to ${partnerName}!`;
      } else if (hasItem('scanner') && myRoomSide === 'roomA') {
        tip = `Open ${txt.revealTitle} and sweep your ${map.items.scanner.name} across it to reveal the 4 Safe digits for ${partnerName}!`;
      } else {
        tip = `Use the ${map.items.scanner.name} on ${txt.revealTitle} to find the 4-digit code for ${txt.safeTitle}.`;
      }
    } else if (!game.clockSolved) {
      tip =
        myRoomSide === 'roomA'
          ? `Ask ${partnerName} for the time inside ${txt.grinderTitle}, then set ${txt.clockTitle} to that exact time!`
          : `Re-open ${txt.grinderTitle} to read the exact clock time and share it with ${partnerName}!`;
    } else {
      tip =
        myRoomSide === 'roomA'
          ? `Share the ${txt.clockSealName} # from ${txt.clockTitle}, and ask ${partnerName} for your ${txt.safeSealName} # (inside their Safe) to unlock ${txt.doorATitle}!`
          : `Share the ${txt.safeSealName} # from ${txt.safeTitle}, and ask ${partnerName} for your ${txt.clockSealName} # (in their Clock) to unlock ${txt.doorBTitle}!`;
    }

    setHintText(tip);
    await mutateGame((current) => ({
      ...current,
      game: {
        ...current.game,
        hintsUsed: (current.game.hintsUsed || 0) + 1,
      },
    }));
  };

  const handlePlayAgain = async (swap = false) => {
    await updateRoomPublic(room.code, (current) => {
      if (!current) return current;
      const promoted = promoteSpectators(current);
      const curMapId = promoted.game?.mapId || 'cafe';
      const currentlySwapped = promoted.game?.roles?.roomA !== promoted.playerOrder[0];
      const nextSwap = swap ? !currentlySwapped : currentlySwapped;
      return {
        ...promoted,
        game: buildActiveEscapeState(promoted.playerOrder, curMapId, nextSwap),
      };
    });
  };

  // Clock hand angles
  const minuteAngle = clockMinute * 6;
  const hourAngle = (clockHour % 12) * 30 + clockMinute * 0.5;

  // --- PRE-GAME 3-MAP SELECTOR ---
  if (game.phase === 'setup') {
    return (
      <section className="card game-stage">
        <div className="calm-stage-bar">
          <div className="calm-meta">
            <span className="calm-game-name">Escape Rooms</span>
            <span className="pill pill-warm">2P Visual Co-op · 3 Chapters</span>
          </div>
          <div className="stage-actions">
            <button type="button" className="btn btn-end-game btn-sm" onClick={onExitToLobby}>
              End Game
            </button>
          </div>
        </div>

        <div className="esc-map-setup">
          <div className="esc-map-setup-head">
            <h2 className="display-title" style={{ fontSize: 22 }}>
              Choose Your Escape Chapter
            </h2>
            <p className="muted-text" style={{ margin: '4px 0 0' }}>
              Each chapter splits you into <strong>2 completely different rooms</strong> connected by
              a pass-through wall hatch. Every code &amp; lock randomizes each run!
            </p>
          </div>

          <div className="esc-map-grid">
            {ESCAPE_MAP_ORDER.map((id) => {
              const m = ESCAPE_MAPS[id];
              const isSelected = map.id === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`esc-map-card ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => handleSelectMap(id)}
                  disabled={busy}
                >
                  <div className="esc-map-thumbs">
                    <img src={m.previewImage} alt={m.roomA.name} className="esc-map-img" />
                    <img src={m.previewImageB} alt={m.roomB.name} className="esc-map-img" />
                  </div>
                  <div className="esc-map-body">
                    <div className="esc-map-top-row">
                      <span className="pill pill-warm">{m.badge}</span>
                      {isSelected && <span className="pill pill-success">✓ Selected</span>}
                    </div>
                    <strong className="esc-map-title">{m.title}</strong>
                    <div className="esc-map-rooms muted-tiny">
                      {m.roomA.short} ⇄ {m.roomB.short}
                    </div>
                    <p className="muted-tiny esc-map-desc">{m.tagline}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="esc-map-start-bar">
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={handleStartChosenMap}
              disabled={busy}
            >
              Start Game
            </button>
          </div>
        </div>
      </section>
    );
  }

  // --- CLOSE-UP PUZZLE MODAL CONTENT ---
  const renderInspectorModal = () => {
    if (!activeSpot) return null;

    // Locate clicked hotspot coordinates so the modal header zooms directly onto that painted object!
    const roomSpots = myRoomSide === 'roomA' ? map.hotspotsA : map.hotspotsB;
    const spotObj = roomSpots.find((s) => s.id === activeSpot);
    const focusX = spotObj
      ? Math.min(95, Math.max(5, parseFloat(spotObj.style.left) + parseFloat(spotObj.style.width) / 2))
      : 50;
    const focusY = spotObj
      ? Math.min(92, Math.max(8, parseFloat(spotObj.style.top) + parseFloat(spotObj.style.height) / 2))
      : 45;

    let title = '';
    let body = null;

    if (activeSpot === 'hatch') {
      title = `${map.hatchName} ⇄`;
      body = (
        <div className="esc-modal-stack">
          <p className="muted-text">
            A hidden pass-through wall chute connecting <strong>{map.roomA.name}</strong> and{' '}
            <strong>{map.roomB.name}</strong>. Place any item inside to slide it straight to{' '}
            <strong>{partnerName}</strong>!
          </p>

          <div className="esc-hatch-box">
            <div className="muted-tiny" style={{ fontWeight: 700, marginBottom: 8 }}>
              YOUR ITEMS TO SEND ({myInventory.length})
            </div>
            {myInventory.length === 0 ? (
              <p className="muted-tiny">Your pocket is empty right now. Inspect objects around your room!</p>
            ) : (
              <div className="esc-hatch-grid">
                {myInventory.map((itemId) => {
                  const it = map.items[itemId];
                  if (!it) return null;
                  return (
                    <button
                      key={itemId}
                      type="button"
                      className="btn btn-primary btn-sm esc-hatch-item-btn"
                      disabled={busy}
                      onClick={() => handleSendViaHatch(itemId)}
                    >
                      <EscapeItemThumb item={it} className="esc-item-mini-thumb" />
                      Send {it.name} → {partnerName}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="esc-clue-card">
            <strong>{partnerName}’s pocket:</strong>{' '}
            {partnerInventory.length === 0
              ? 'No items currently held'
              : partnerInventory
                  .map((id) => `${map.items[id]?.icon || ''} ${map.items[id]?.name || id}`)
                  .join(', ')}
          </div>
        </div>
      );
    } else if (activeSpot === 'gauge') {
      title = txt.powerGaugeTitle;
      if (map.id === 'clockmaker') {
        const gearTargets = normalizeList(game.seed?.gearTarget);
        body = (
          <div className="esc-modal-stack">
            <p className="muted-text">{game.powerOn ? txt.powerGaugeOn : txt.powerGaugeOff}</p>
            <div className="esc-schematic-grid">
              {map.switches.map((lbl, i) => {
                const dirIdx = Number(gearTargets[i] || 0);
                const dir = GEAR_DIRS[dirIdx] || GEAR_DIRS[0];
                return (
                  <div key={lbl} className="esc-schematic-cell is-gear">
                    <span className="esc-schematic-label">{lbl}</span>
                    <div
                      className="esc-gear-dial-mini"
                      style={{ transform: `rotate(${dirIdx * 90}deg)` }}
                    >
                      <span className="esc-gear-pointer">▲</span>
                    </div>
                    <strong className="esc-schematic-state">
                      {dir.arrow} {dir.label.split(' ')[0]}
                    </strong>
                  </div>
                );
              })}
            </div>
            {game.powerOn ? (
              <div className="esc-success-banner">{txt.powerGaugeAfter}</div>
            ) : (
              <p className="muted-tiny">
                Tell <strong>{partnerName}</strong> which way each of the 4 Brass Gears must point (↑ / → / ↓ / ←)!
              </p>
            )}
          </div>
        );
      } else if (map.id === 'museum') {
        const laserTargets = normalizeList(game.seed?.laserTarget);
        body = (
          <div className="esc-modal-stack">
            <p className="muted-text">{game.powerOn ? txt.powerGaugeOn : txt.powerGaugeOff}</p>
            <div className="esc-schematic-grid">
              {map.switches.map((lbl, i) => {
                const cIdx = Number(laserTargets[i] || 0);
                const c = LASER_COLORS[cIdx] || LASER_COLORS[0];
                return (
                  <div key={lbl} className={`esc-schematic-cell is-laser-${c.key}`}>
                    <span className="esc-schematic-label">{lbl}</span>
                    <span className="esc-crystal-orb" style={{ background: c.dot, boxShadow: `0 0 12px ${c.dot}` }} />
                    <strong className="esc-schematic-state">{c.label.split(' ')[0]}</strong>
                  </div>
                );
              })}
            </div>
            {game.powerOn ? (
              <div className="esc-success-banner">{txt.powerGaugeAfter}</div>
            ) : (
              <p className="muted-tiny">
                Tell <strong>{partnerName}</strong> the exact color sequence (Ruby / Emerald / Sapphire) for L1–L4!
              </p>
            )}
          </div>
        );
      } else {
        const target = normalizeList(game.seed?.breakerTarget);
        body = (
          <div className="esc-modal-stack">
            <p className="muted-text">{game.powerOn ? txt.powerGaugeOn : txt.powerGaugeOff}</p>
            <div className="esc-schematic-grid">
              {map.switches.map((lbl, i) => {
                const shouldBeOn = Boolean(target[i]);
                return (
                  <div key={lbl} className={`esc-schematic-cell ${shouldBeOn ? 'is-on' : 'is-off'}`}>
                    <span className="esc-schematic-label">{lbl}</span>
                    <strong className="esc-schematic-state">{shouldBeOn ? '▲ ON' : '▼ OFF'}</strong>
                  </div>
                );
              })}
            </div>
            {game.powerOn ? (
              <div className="esc-success-banner">{txt.powerGaugeAfter}</div>
            ) : (
              <p className="muted-tiny">
                Tell <strong>{partnerName}</strong> which of the 4 switches should be ON vs OFF!
              </p>
            )}
          </div>
        );
      }
    } else if (activeSpot === 'breakers') {
      title = txt.breakerTitle;
      if (map.id === 'clockmaker') {
        body = (
          <div className="esc-modal-stack">
            <p className="muted-text">
              {game.powerOn
                ? txt.breakerOn
                : `Tap each Brass Gear to spin it 90° until all 4 pointers match ${partnerName}’s Tension Diagram:`}
            </p>
            <div className="esc-breaker-row">
              {map.switches.map((lbl, i) => {
                const ang = Number(game.gearAngles?.[i] || 0);
                const dir = GEAR_DIRS[ang] || GEAR_DIRS[0];
                return (
                  <button
                    key={lbl}
                    type="button"
                    className={`esc-gear-wheel-btn ${game.powerOn ? 'is-locked-on' : ''}`}
                    disabled={busy || game.powerOn}
                    onClick={() => handleRotateGear(i)}
                  >
                    <div
                      className="esc-gear-dial-big"
                      style={{ transform: `rotate(${ang * 90}deg)` }}
                    >
                      <span className="esc-gear-pointer">▲</span>
                    </div>
                    <strong style={{ color: '#fae0a0', fontSize: 13 }}>{dir.arrow}</strong>
                    <span className="esc-breaker-lbl">{lbl}</span>
                  </button>
                );
              })}
            </div>
            {game.powerOn && <div className="esc-success-banner">{txt.breakerAfter}</div>}
          </div>
        );
      } else if (map.id === 'museum') {
        body = (
          <div className="esc-modal-stack">
            <p className="muted-text">
              {game.powerOn
                ? txt.breakerOn
                : `Tap each Laser Relay crystal to cycle Ruby → Emerald → Sapphire to match ${partnerName}’s Curator Plaque:`}
            </p>
            <div className="esc-breaker-row">
              {map.switches.map((lbl, i) => {
                const cIdx = Number(game.laserChannels?.[i] || 0);
                const c = LASER_COLORS[cIdx] || LASER_COLORS[0];
                return (
                  <button
                    key={lbl}
                    type="button"
                    className={`esc-laser-btn is-laser-${c.key}`}
                    disabled={busy || game.powerOn}
                    onClick={() => handleCycleLaser(i)}
                  >
                    <span
                      className="esc-crystal-orb is-large"
                      style={{ background: c.dot, boxShadow: `0 0 16px ${c.dot}` }}
                    />
                    <strong style={{ fontSize: 12, color: '#fff5e6' }}>{c.label.split(' ')[0]}</strong>
                    <span className="esc-breaker-lbl">{lbl}</span>
                  </button>
                );
              })}
            </div>
            {game.powerOn && <div className="esc-success-banner">{txt.breakerAfter}</div>}
          </div>
        );
      } else {
        body = (
          <div className="esc-modal-stack">
            <p className="muted-text">{game.powerOn ? txt.breakerOn : txt.breakerOff}</p>
            <div className="esc-breaker-row">
              {map.switches.map((lbl, i) => {
                const isOn = Boolean(game.breakers?.[i]);
                return (
                  <button
                    key={lbl}
                    type="button"
                    className={`esc-breaker-switch ${isOn ? 'is-on' : 'is-off'}`}
                    disabled={busy || game.powerOn}
                    onClick={() => handleToggleBreaker(i)}
                  >
                    <span className="esc-breaker-led" />
                    <span className="esc-breaker-lever">{isOn ? 'ON' : 'OFF'}</span>
                    <span className="esc-breaker-lbl">{lbl}</span>
                  </button>
                );
              })}
            </div>
            {game.powerOn && <div className="esc-success-banner">{txt.breakerAfter}</div>}
          </div>
        );
      }
    } else if (activeSpot === 'ledger') {
      title = txt.ledgerTitle;
      const symSeq = normalizeList(game.seed?.symbolCode);
      body = !game.powerOn ? (
        <div className="esc-modal-stack">
          <div className="esc-dark-note">{txt.ledgerDark}</div>
        </div>
      ) : (
        <div className="esc-modal-stack">
          <p className="muted-text">{txt.ledgerPrompt}</p>
          <div className="esc-parchment-book">
            <div className="esc-symbol-strip">
              {symSeq.map((symId, idx) => {
                const meta = map.symbols.find((s) => s.id === symId);
                return (
                  <div key={`${symId}-${idx}`} className="esc-symbol-badge">
                    <span className="esc-symbol-order">#{idx + 1}</span>
                    <EscapeSymbolIcon id={symId} size={44} />
                    <strong>{meta?.label || symId}</strong>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="muted-tiny">
            Describe these 3 symbols in exact order to <strong>{partnerName}</strong>!
          </p>
        </div>
      );
    } else if (activeSpot === 'drawer') {
      title = txt.drawerTitle;
      const wireSeq = normalizeList(game.seed?.wireOrder);
      body = game.drawerUnlocked ? (
        <div className="esc-modal-stack">
          <div className="esc-success-banner">
            🔓 Unlocked! You found the <strong>{map.items.tool.icon} {map.items.tool.name}</strong>.
          </div>
          {map.id === 'museum' && wireSeq.length === 3 && (
            <div className="esc-clue-card">
              <div className="muted-tiny">SECURITY WIRE DISARM STICKER INSIDE CASE:</div>
              <div className="esc-wire-clue-row">
                {wireSeq.map((wId, idx) => {
                  const w = WIRE_META[wId];
                  return (
                    <span key={wId} className="esc-wire-pill" style={{ borderColor: w.hex }}>
                      <span className="esc-wire-dot" style={{ background: w.hex }} />
                      {idx + 1}. {w.label.split(' ')[0]}
                    </span>
                  );
                })}
              </div>
              <p className="muted-tiny" style={{ margin: '6px 0 0' }}>
                Tell <strong>{partnerName}</strong> this exact wire order once they unscrew the Security Locker!
              </p>
            </div>
          )}
          {hasItem('tool') && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleSendViaHatch('tool')}
              disabled={busy}
            >
              ⇄ Slide {map.items.tool.name} through {map.hatchName} to {partnerName}
            </button>
          )}
        </div>
      ) : (
        <div className="esc-modal-stack">
          <p className="muted-text">{txt.drawerPrompt}</p>
          <div className="esc-symbol-lock-row">
            {symbolGuess.map((symId, slotIdx) => {
              const meta = map.symbols.find((s) => s.id === symId);
              return (
                <button
                  key={slotIdx}
                  type="button"
                  className="esc-symbol-dial"
                  onClick={() => {
                    playTumbler();
                    const curPos = map.symbols.findIndex((s) => s.id === symId);
                    const nextSym = map.symbols[(curPos + 1) % map.symbols.length].id;
                    setSymbolGuess((prev) => prev.map((v, i) => (i === slotIdx ? nextSym : v)));
                    setFeedback('');
                  }}
                >
                  <span className="muted-tiny">Slot {slotIdx + 1}</span>
                  <EscapeSymbolIcon id={symId} size={44} />
                  <strong>{meta?.label || symId}</strong>
                  <span className="muted-tiny">Tap to cycle ↻</span>
                </button>
              );
            })}
          </div>
          <button type="button" className="btn btn-primary" onClick={handleTrySymbolLock} disabled={busy}>
            Try Unlocking
          </button>
          {feedback && <p className="error-text">{feedback}</p>}
        </div>
      );
    } else if (activeSpot === 'grinder') {
      title = txt.grinderTitle;
      const ct = game.seed?.clockTarget || { hour: 4, minute: 30 };
      const cutList = normalizeList(game.wiresCut);
      body = game.grinderSolved ? (
        <div className="esc-modal-stack">
          <div className="esc-success-banner">{txt.grinderSolvedBanner}</div>
          <div className="esc-clue-card">
            <div className="muted-tiny">{txt.clockNoteTitle}</div>
            <div className="esc-big-clue">
              🕰️ “{txt.clockNoteLabel} {formatClock(ct.hour, ct.minute)}”
            </div>
            <p className="muted-tiny" style={{ margin: '6px 0 0' }}>
              Tell <strong>{partnerName}</strong> this exact time for their Clock!
            </p>
          </div>
          {hasItem('scanner') && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleSendViaHatch('scanner')}
              disabled={busy}
            >
              ⇄ Slide {map.items.scanner.icon} {map.items.scanner.name} through {map.hatchName} to {partnerName}
            </button>
          )}
        </div>
      ) : map.id === 'museum' && game.lockerUnscrewed ? (
        <div className="esc-modal-stack">
          <p className="muted-text">
            Lid unscrewed! Three live alarm wires guard the UV Flashlight inside. Ask{' '}
            <strong>{partnerName}</strong> for the <strong>Wire Disarm Sticker</strong> inside the
            Crown Case and cut them in exact order ({cutList.length}/3 cut):
          </p>
          <div className="esc-wire-panel">
            {['red', 'gold', 'blue'].map((wId) => {
              const w = WIRE_META[wId];
              const isCut = cutList.includes(wId);
              return (
                <button
                  key={wId}
                  type="button"
                  className={`esc-wire-btn ${isCut ? 'is-cut' : ''}`}
                  disabled={busy || isCut}
                  onClick={() => handleCutMuseumWire(wId)}
                >
                  <span
                    className="esc-wire-cable"
                    style={{ background: isCut ? '#4d4640' : w.hex }}
                  />
                  <strong>{isCut ? `✂ ${w.label} (Cut)` : `✂ Cut ${w.label}`}</strong>
                </button>
              );
            })}
          </div>
          {feedback && <p className="error-text">{feedback}</p>}
        </div>
      ) : (
        <div className="esc-modal-stack">
          <p className="muted-text">{txt.grinderMissing}</p>
          {hasItem('tool') ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleUseToolOnGrinder}
              disabled={busy}
            >
              {txt.grinderAction}
            </button>
          ) : (
            <div className="esc-dark-note">
              You don’t have the <strong>{map.items.tool.name}</strong> yet. Ask{' '}
              <strong>{partnerName}</strong> to find it in {map.roomA.name} and pass it through the{' '}
              {map.hatchName}!
            </div>
          )}
        </div>
      );
    } else if (activeSpot === 'reveal') {
      title = txt.revealTitle;
      const codeChars = String(game.seed?.safeCode || '0000').split('');
      body = !game.powerOn ? (
        <div className="esc-modal-stack">
          <div className="esc-dark-note">{txt.revealDark}</div>
        </div>
      ) : (
        <div className="esc-modal-stack">
          <div
            className={`esc-chalkboard-closeup is-style-${map.scannerStyle} ${
              lensActive ? 'is-lens-on' : ''
            }`}
            style={{
              backgroundImage: `linear-gradient(180deg, rgba(16, 14, 14, 0.52) 0%, rgba(12, 10, 12, 0.72) 100%), url(${map.roomA.image})`,
              backgroundSize: '280%',
              backgroundPosition: `${focusX}% ${focusY}%`,
            }}
          >
            <div className="esc-chalk-header">{txt.revealBoardHeader}</div>
            {txt.revealBoardRows.map(([k, v]) => (
              <div key={k} className="esc-chalk-row">
                <span>{k}</span>
                <span>{v}</span>
              </div>
            ))}

            <div className="esc-chalk-secret-strip">
              {codeChars.map((digit, i) => {
                const posPct = 14 + i * 24;
                const visible = lensActive && Math.abs(lensPos - posPct) < 24;
                const shown = map.id === 'clockmaker' ? ROMAN_DIGITS[digit] || digit : digit;
                return (
                  <span
                    key={i}
                    className={`esc-secret-digit is-style-${map.scannerStyle} ${
                      visible ? 'is-revealed' : ''
                    }`}
                  >
                    {visible ? shown : '·'}
                  </span>
                );
              })}
            </div>

            {lensActive && (
              <div
                className={`esc-amber-glass-circle is-style-${map.scannerStyle}`}
                style={{ left: `${lensPos}%` }}
                aria-hidden="true"
              />
            )}
          </div>

          {hasItem('scanner') ? (
            <div className="esc-lens-controls">
              <button
                type="button"
                className={`btn ${lensActive ? 'btn-secondary' : 'btn-primary'}`}
                onClick={() => setLensActive((v) => !v)}
              >
                {lensActive ? txt.revealPutBtn : txt.revealHoldBtn}
              </button>
              {lensActive && (
                <div className="esc-lens-slider-wrap">
                  <label className="muted-tiny" htmlFor="escape-scanner-slider">
                    {txt.revealSliderLabel}
                  </label>
                  <input
                    id="escape-scanner-slider"
                    type="range"
                    min="8"
                    max="92"
                    value={lensPos}
                    onChange={(e) => setLensPos(Number(e.target.value))}
                    className="spectrum-slider"
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="muted-tiny">{txt.revealNeedHint}</p>
          )}
        </div>
      );
    } else if (activeSpot === 'safe') {
      title = txt.safeTitle;
      body = game.safeUnlocked ? (
        <div className="esc-modal-stack">
          <div className="esc-success-banner">
            🔓 Safe open! You collected the <strong>{map.items.keyB.icon} {map.items.keyB.name}</strong>.
          </div>
          <div className="esc-clue-card">
            <div className="muted-tiny">{txt.safePlateTitle}</div>
            <div className="esc-big-clue">
              🚪 {txt.safeSealName}: <strong>#{game.seed?.doorADialTarget}</strong>
            </div>
            <p className="muted-tiny" style={{ margin: '6px 0 0' }}>
              Tell <strong>{partnerName}</strong> their {txt.safeSealName} number!
            </p>
          </div>
        </div>
      ) : (
        <div className="esc-modal-stack">
          <p className="muted-text">{txt.safePrompt}</p>
          <div className="esc-safe-chassis">
            <div className="esc-safe-display">
              {[0, 1, 2, 3].map((i) => {
                const raw = safeDigits[i];
                const shown = raw
                  ? map.id === 'clockmaker'
                    ? ROMAN_DIGITS[raw] || raw
                    : raw
                  : '•';
                return (
                  <span key={i} className="esc-safe-slot">
                    {shown}
                  </span>
                );
              })}
            </div>
            <div className="esc-keypad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Unlock'].map((key) => {
                if (map.id === 'clockmaker' && key === '0') {
                  return <div key="spacer" />;
                }
                const label =
                  map.id === 'clockmaker' && ROMAN_DIGITS[key] ? ROMAN_DIGITS[key] : key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`esc-key-btn ${key === 'Unlock' ? 'is-submit' : ''} ${
                      key === 'Clear' ? 'is-clear' : ''
                    }`}
                    disabled={busy}
                    onClick={() => {
                      setFeedback('');
                      if (key === 'Clear') {
                        playClick();
                        setSafeDigits('');
                      } else if (key === 'Unlock') {
                        handleTrySafeCode();
                      } else if (safeDigits.length < 4) {
                        playKeyBeep(key);
                        setSafeDigits((d) => d + key);
                      }
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          {feedback && <p className="error-text">{feedback}</p>}
        </div>
      );
    } else if (activeSpot === 'clock') {
      title = txt.clockTitle;
      body = game.clockSolved ? (
        <div className="esc-modal-stack">
          <div className="esc-success-banner">
            {txt.clockSolvedBanner} You took the <strong>{map.items.keyA.icon} {map.items.keyA.name}</strong>.
          </div>
          <div className="esc-clue-card">
            <div className="muted-tiny">{txt.clockPlateTitle}</div>
            <div className="esc-big-clue">
              🚪 {txt.clockSealName}: <strong>#{game.seed?.doorBDialTarget}</strong>
            </div>
            <p className="muted-tiny" style={{ margin: '6px 0 0' }}>
              Tell <strong>{partnerName}</strong> their {txt.clockSealName} number!
            </p>
          </div>
        </div>
      ) : (
        <div className="esc-modal-stack">
          <p className="muted-text">{txt.clockPrompt}</p>
          <div className="esc-clock-wrap">
            <svg viewBox="0 0 180 180" width="184" height="184" className="esc-clock-svg" aria-label="Interactive wall clock">
              <defs>
                <radialGradient id="clockFaceBg" cx="42%" cy="35%" r="68%">
                  <stop offset="0%" stopColor="#fff9eb" />
                  <stop offset="72%" stopColor="#efe0be" />
                  <stop offset="100%" stopColor="#d1ba8e" />
                </radialGradient>
                <linearGradient id="clockBezel" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f0ca72" />
                  <stop offset="50%" stopColor="#b07d2c" />
                  <stop offset="100%" stopColor="#5e3e10" />
                </linearGradient>
              </defs>
              <circle cx="90" cy="90" r="85" fill="#322012" stroke="url(#clockBezel)" strokeWidth="5" />
              <circle cx="90" cy="90" r="76" fill="none" stroke="#855f24" strokeWidth="1.5" />
              <circle cx="90" cy="90" r="71" fill="url(#clockFaceBg)" stroke="#7a5829" strokeWidth="2.5" />
              <circle cx="90" cy="90" r="63" fill="none" stroke="#bda277" strokeWidth="0.9" strokeDasharray="2 3" />
              {['XII', '1', '2', 'III', '4', '5', 'VI', '7', '8', 'IX', '10', '11'].map((num, idx) => {
                const rad = ((idx * 30 - 90) * Math.PI) / 180;
                const tx = 90 + Math.cos(rad) * 53;
                const ty = 90 + Math.sin(rad) * 53 + 4;
                const isMajor = idx % 3 === 0;
                return (
                  <text
                    key={num}
                    x={tx}
                    y={ty}
                    textAnchor="middle"
                    fontSize={isMajor ? '12.5' : '10.5'}
                    fontWeight="800"
                    fontFamily="Georgia, serif"
                    fill="#2e1d0f"
                  >
                    {num}
                  </text>
                );
              })}
              <line
                x1="90"
                y1="90"
                x2={90 + Math.cos(((hourAngle - 90) * Math.PI) / 180) * 35}
                y2={90 + Math.sin(((hourAngle - 90) * Math.PI) / 180) * 35}
                stroke="#23160c"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              <line
                x1="90"
                y1="90"
                x2={90 + Math.cos(((minuteAngle - 90) * Math.PI) / 180) * 51}
                y2={90 + Math.sin(((minuteAngle - 90) * Math.PI) / 180) * 51}
                stroke="#9b2b2b"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <circle cx="90" cy="90" r="6" fill="url(#clockBezel)" stroke="#3a2308" strokeWidth="1.5" />
            </svg>
            <div className="esc-clock-readout">{formatClock(clockHour, clockMinute)}</div>
            <div className="esc-clock-btns">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playTumbler();
                  setClockHour((h) => (h <= 1 ? 12 : h - 1));
                }}
              >
                −1 Hr
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playTumbler();
                  setClockHour((h) => (h >= 12 ? 1 : h + 1));
                }}
              >
                +1 Hr
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playTumbler();
                  setClockMinute((m) => (m === 0 ? 45 : m - 15));
                }}
              >
                −15 Min
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  playTumbler();
                  setClockMinute((m) => (m + 15) % 60);
                }}
              >
                +15 Min
              </button>
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={handleTryClock} disabled={busy}>
            Ring Chime at {formatClock(clockHour, clockMinute)}
          </button>
          {feedback && <p className="error-text">{feedback}</p>}
        </div>
      );
    } else if (activeSpot === 'doorA' || activeSpot === 'doorB') {
      const isA = activeSpot === 'doorA';
      const isAlreadyOpen = isA ? game.doorAUnlocked : game.doorBUnlocked;
      const neededKey = isA ? 'keyA' : 'keyB';
      title = isA ? txt.doorATitle : txt.doorBTitle;
      body = isAlreadyOpen ? (
        <div className="esc-modal-stack">
          <div className="esc-success-banner">
            🔓 Your exit bolt is unlocked!{' '}
            {game.phase === 'escaped'
              ? 'Both exits swung open — you escaped!'
              : `Waiting on ${partnerName} to unlock their door...`}
          </div>
        </div>
      ) : (
        <div className="esc-modal-stack">
          <p className="muted-text">
            Needs both your <strong>{map.items[neededKey].icon} {map.items[neededKey].name}</strong>{' '}
            AND the correct <strong>Seal Number (1–6)</strong> discovered in {partnerName}’s room!
          </p>
          <div className="esc-door-key-row">
            <EscapeItemThumb item={map.items[neededKey]} className="esc-door-key-thumb" />
            <div>
              <div className="muted-tiny">REQUIRED KEY</div>
              {hasItem(neededKey) ? (
                <strong style={{ color: '#69e09b' }}>
                  ✓ Holding {map.items[neededKey].name}
                </strong>
              ) : (
                <span className="muted-text">Missing {map.items[neededKey].name}</span>
              )}
            </div>
          </div>
          <div>
            <div className="muted-tiny" style={{ marginBottom: 8, fontWeight: 700, textAlign: 'center' }}>
              ROTATE BRASS SEAL DIAL:
            </div>
            <div className="esc-dial-row">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`esc-seal-medallion ${doorDial === n ? 'is-active' : ''}`}
                  onClick={() => {
                    setDoorDial(n);
                    setFeedback('');
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={handleTryExitDoor}
          >
            🔓 Unlock Exit Bolt (#{doorDial})
          </button>
          {feedback && <p className="error-text">{feedback}</p>}
        </div>
      );
    }

    return (
      <div className="modal-backdrop esc-modal-backdrop" onClick={() => setActiveSpot(null)}>
        <div className="card modal-card esc-modal-card" onClick={(e) => e.stopPropagation()}>
          <div
            className="esc-modal-hero"
            style={{
              backgroundImage: `url(${myRoomMeta.image})`,
              backgroundPosition: `${focusX}% ${focusY}%`,
            }}
          >
            <div className="esc-modal-hero-shade" />
            <div className="esc-modal-hero-bar">
              <div>
                <div className="esc-modal-kicker">{myRoomMeta.name}</div>
                <h3 className="esc-modal-title">{title}</h3>
              </div>
              <button
                type="button"
                className="esc-modal-close"
                onClick={() => setActiveSpot(null)}
                aria-label="Close close-up"
              >
                ✕
              </button>
            </div>
          </div>
          <div className="modal-body esc-modal-body">{body}</div>
        </div>
      </div>
    );
  };

  const recentHatchForMe =
    game.lastHatchEvent &&
    game.lastHatchEvent.toRoom === myRoomSide &&
    nowMs - game.lastHatchEvent.ts < 12000;

  return (
    <section className="card game-stage">
      <div className="calm-stage-bar">
        <div className="calm-meta">
          <span className="calm-game-name">{map.title}</span>
          <span className="pill pill-warm">{myRoomMeta.short}</span>
          <span className="pill pill-soft">
            ⏱ {formatTimeMMSS(elapsedMs)} · {solvedCount}/5 Solved
          </span>
        </div>
        <div className="stage-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={handleSmartHint}
            disabled={busy || game.phase === 'escaped'}
          >
            💡 Hint
          </button>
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
          <strong>{map.title} (2P Co-op Escape):</strong> You and <strong>{partnerName}</strong>{' '}
          are locked in two separate rooms and cannot see each other’s screens! Click objects in
          your room to discover clues, solve locks, and slide items back and forth through the{' '}
          <strong>{map.hatchName} ⇄</strong>. Codes randomize every match!
        </div>
      )}

      {hintText && (
        <div className="esc-hint-banner">
          <div>
            <strong>💡 Hint:</strong> {hintText}
          </div>
          <button type="button" className="icon-btn" onClick={() => setHintText('')}>
            ✕
          </button>
        </div>
      )}

      {recentHatchForMe && (
        <div className="esc-hatch-toast">
          📬 <strong>{partnerName}</strong> slid{' '}
          <strong>
            {map.items[game.lastHatchEvent.itemId]?.icon}{' '}
            {map.items[game.lastHatchEvent.itemId]?.name}
          </strong>{' '}
          through the {map.hatchName} into your pocket!
        </div>
      )}

      {game.phase === 'escaped' ? (
        <div className="victory-banner">
          <div className="victory-title">{txt.escapedTitle}</div>
          <p className="muted-text" style={{ margin: '4px 0 10px' }}>
            Escaped in <strong>{formatTimeMMSS(elapsedMs)}</strong> ·{' '}
            <strong>{game.hatchCount || 0}</strong> hatch transfers ·{' '}
            <strong>{game.hintsUsed || 0}</strong> hint{(game.hintsUsed || 0) === 1 ? '' : 's'} used
          </p>
          <div className="esc-victory-actions">
            <button type="button" className="btn btn-primary" onClick={() => handlePlayAgain(true)}>
              ⇄ Swap Rooms &amp; Play Again
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleOpenMapPicker}>
              🗺 Choose Another Map
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => handlePlayAgain(false)}>
              ↻ Same Rooms
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* ROOM HEADER SUBTITLE */}
          <div className="esc-room-banner">
            <div>
              <strong>{myRoomMeta.name}</strong>{' '}
              <span className="muted-tiny">
                · {partnerName} is in {partnerRoomMeta.name}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleOpenMapPicker}
                title="Switch to another Escape Map"
              >
                🗺 Maps
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowLabels((v) => !v)}
              >
                {showLabels ? '👁 Hide Labels' : '👁 Show Labels'}
              </button>
            </div>
          </div>

          {/* PAINTED 16:9 ESCAPE ROOM STAGE + SLEEK FLOATING INVENTORY DOCK */}
          <div className="esc-stage-shell">
            <PaintedEscapeRoom
              map={map}
              roomSide={myRoomSide}
              game={game}
              onInspect={(spot) => {
                playClick();
                setActiveSpot(spot);
              }}
              activeSpot={activeSpot}
              showLabels={showLabels}
            />

            <aside className="esc-dock" aria-label="Item inventory dock">
              <div className="esc-dock-title">POCKET</div>

              <div className="esc-dock-slots">
                {myInventory.length === 0 ? (
                  <div className="esc-dock-empty" title="Find items in the room or receive them through the wall hatch">
                    Empty
                  </div>
                ) : (
                  myInventory.map((itemId) => {
                    const it = map.items[itemId];
                    if (!it) return null;
                    return (
                      <div key={itemId} className="esc-dock-slot" title={`${it.name}: ${it.desc}`}>
                        <EscapeItemThumb item={it} className="esc-dock-img" />
                        <span className="esc-dock-name">{it.short}</span>
                        <button
                          type="button"
                          className="esc-dock-send"
                          disabled={busy}
                          onClick={() => handleSendViaHatch(itemId)}
                          title={`Send ${it.name} through ${map.hatchName} to ${partnerName}`}
                        >
                          Send ⇄
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="esc-dock-actions">
                <button
                  type="button"
                  className="esc-dock-action-btn"
                  onClick={() => setActiveSpot('hatch')}
                  title={`Open ${map.hatchName}`}
                >
                  ⇄
                </button>
                <button
                  type="button"
                  className="esc-dock-action-btn is-hint"
                  onClick={handleSmartHint}
                  disabled={busy}
                  title="Get a smart context-aware hint"
                >
                  ?
                </button>
              </div>
            </aside>
          </div>

          {/* SHARED DISCOVERY LOG & TEAM CLUE NOTES */}
          <div className="esc-bottom-grid">
            <div className="esc-log-box">
              <div className="muted-tiny" style={{ fontWeight: 700, marginBottom: 4 }}>
                Shared Discovery Log
              </div>
              <div className="compact-log">
                {normalizeList(game.log)
                  .slice(-5)
                  .map((line, i) => (
                    <div key={i} className="muted-tiny">
                      • {line}
                    </div>
                  ))}
              </div>
            </div>

            <div className="esc-notes-box">
              <div className="muted-tiny" style={{ fontWeight: 700, marginBottom: 6 }}>
                📝 Shared Team Clue Notes
              </div>
              <form className="esc-notes-form" onSubmit={handleAddClueNote}>
                <input
                  type="text"
                  className="input esc-note-input"
                  placeholder="Pin a code or clue (e.g. Safe: 7294)..."
                  maxLength={48}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                />
                <button type="submit" className="btn btn-secondary btn-sm" disabled={busy || !noteDraft.trim()}>
                  Pin
                </button>
              </form>
              <div className="esc-notes-list">
                {normalizeList(game.notes).length === 0 ? (
                  <span className="muted-tiny">No pinned clues yet — both players see notes here!</span>
                ) : (
                  normalizeList(game.notes).map((note) => (
                    <span key={note.id} className="esc-note-chip">
                      <span>
                        <strong>{note.by}:</strong> {note.text}
                      </span>
                      <button
                        type="button"
                        className="esc-note-del"
                        onClick={() => handleDeleteClueNote(note.id)}
                        aria-label="Remove note"
                      >
                        ×
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {renderInspectorModal()}
    </section>
  );
}
