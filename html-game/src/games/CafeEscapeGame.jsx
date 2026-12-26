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

  // Chapter-specific unique puzzle seeds:
  // 1) Café Bean Balance Scale target grams (precise non-5g values; weigh with +1g / +7g / +13g / +29g)
  const beanOptions = [47, 58, 63, 74, 78, 84, 92, 106, 109, 116, 127, 134, 143];
  const beanTargetGrams = beanOptions[cryptoRandInt(beanOptions.length)];

  // 2) Clockmaker 3 Synchronized Pocket Watches target hours (1..12)
  const watchTargetHours = [
    1 + cryptoRandInt(12),
    1 + cryptoRandInt(12),
    1 + cryptoRandInt(12),
  ];

  // 3) Museum 4 CCTV Monitor Loop Frequencies (1..9)
  const cctvTargetChannels = [0, 1, 2, 3].map(() => 1 + cryptoRandInt(9));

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
      beanTargetGrams,
      watchTargetHours,
      cctvTargetChannels,
      symbolCode,
      clockTarget: { hour, minute },
      safeCode,
      doorADialTarget,
      doorBDialTarget,
    },
    pickedA: false,
    pickedB: false,
    fuseInstalled: false,
    deskDrawerUnlocked: false,
    extraSolved: false,
    gramsOnScale: 0,
    pocketWatchHours: [12, 12, 12],
    cctvChannels: [1, 1, 1, 1],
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
      {item.svgKey === 'fuse' && (
        <g transform="rotate(-35 32 32)">
          <rect x="24" y="12" width="16" height="40" rx="5" fill="#2a3538" stroke="#c78342" strokeWidth="2.5" />
          <rect x="24" y="12" width="16" height="9" rx="3" fill="#d9934c" stroke="#784617" strokeWidth="1.5" />
          <rect x="24" y="43" width="16" height="9" rx="3" fill="#d9934c" stroke="#784617" strokeWidth="1.5" />
          <path d="M32 21 L29 29 L35 35 L32 43" fill="none" stroke="#ffdf7a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {item.svgKey === 'scoop' && (
        <g transform="rotate(-30 32 32)">
          <path d="M22 14 H42 V28 C42 34 37.5 38 32 38 C26.5 38 22 34 22 28 Z" fill="#d9a145" stroke="#6e4712" strokeWidth="2" />
          <ellipse cx="32" cy="14" rx="10" ry="3.5" fill="#f3cb74" stroke="#6e4712" strokeWidth="1.6" />
          <rect x="29.5" y="37" width="5" height="17" rx="2.5" fill="#b87e28" stroke="#5e3a0c" strokeWidth="1.5" />
        </g>
      )}
      {item.svgKey === 'wrench' && (
        <g transform="rotate(-40 32 32)">
          <path d="M26 24 V50 C26 53 38 53 38 50 V24 C43 21 44 14 39 10 L36 16 H28 L25 10 C20 14 21 21 26 24 Z" fill="#d49e3a" stroke="#5e3d0c" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="32" cy="46" r="2.6" fill="#1a130e" />
        </g>
      )}
      {item.svgKey === 'desk_key' && (
        <g transform="rotate(-35 32 32)">
          <circle cx="32" cy="18" r="9" fill="none" stroke="#e5b85c" strokeWidth="4" />
          <rect x="29.5" y="26" width="5" height="24" rx="2" fill="#d49e3a" stroke="#5e3d0c" strokeWidth="1.3" />
          <rect x="34" y="40" width="7" height="3.5" rx="1" fill="#e5b85c" />
          <rect x="34" y="46" width="5" height="3.5" rx="1" fill="#e5b85c" />
        </g>
      )}
      {item.svgKey === 'mag_chip' && (
        <g>
          <rect x="13" y="17" width="38" height="30" rx="6" fill="#2c241d" stroke="#d49e3a" strokeWidth="2.4" />
          <rect x="20" y="24" width="14" height="12" rx="2" fill="#e5b85c" stroke="#754f12" strokeWidth="1.4" />
          <path d="M20 30 H34 M27 24 V36" stroke="#754f12" strokeWidth="1.2" />
          <circle cx="43" cy="26" r="2.5" fill="#4ce08a" />
          <rect x="38" y="34" width="9" height="3" rx="1.5" fill="#b8986b" />
        </g>
      )}
      {item.svgKey === 'wire_cutters' && (
        <g>
          <path d="M22 12 C26 18 28 24 32 28 C36 24 38 18 42 12 C37 14 35 19 32 23 C29 19 27 14 22 12 Z" fill="#cfd6de" stroke="#454e57" strokeWidth="1.8" />
          <circle cx="32" cy="28" r="3" fill="#e0b04e" stroke="#4f350c" strokeWidth="1.2" />
          <path d="M30 30 L18 52" stroke="#c9363e" strokeWidth="6" strokeLinecap="round" />
          <path d="M34 30 L46 52" stroke="#c9363e" strokeWidth="6" strokeLinecap="round" />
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

/* Painted 16:9 Room Renderer + Pixel-Mapped Interactive Hotspots + Hidden Hover/Tap Items */
function PaintedEscapeRoom({ map, roomSide, game, onInspect, activeSpot, showLabels }) {
  const power = Boolean(game.powerOn);
  const roomCfg = roomSide === 'roomA' ? map.roomA : map.roomB;
  const rawSpots = roomSide === 'roomA' ? map.hotspotsA : map.hotspotsB;

  const spots = rawSpots
    .filter((sp) => {
      if (sp.kind === 'pickupA' && game.pickedA) return false;
      if (sp.kind === 'pickupB' && game.pickedB) return false;
      return true;
    })
    .map((sp) => {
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
        if (map.id === 'clockmaker') {
          status = game.deskDrawerUnlocked ? '✓' : '🔒';
          solved = Boolean(game.deskDrawerUnlocked);
        } else {
          status = power ? '⚡' : 'OFF';
          solved = power;
        }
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
      } else if (sp.kind === 'extraPuzzle') {
        status = game.extraSolved ? '✓' : '★';
        solved = Boolean(game.extraSolved);
      } else if (sp.kind === 'extraClue') {
        status = game.extraSolved ? '✓' : '🔎';
        solved = Boolean(game.extraSolved);
      } else if (sp.kind === 'pickupA' || sp.kind === 'pickupB') {
        status = '✨';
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
          } ${spot.hidden ? 'is-hidden-pickup' : ''} ${
            showLabels && !spot.hidden ? 'show-label' : ''
          }`}
          style={spot.style}
          onClick={() => onInspect(spot.id)}
          aria-label={`${spot.label}${spot.status ? ` (${spot.status})` : ''}`}
        >
          <span className="esc-spot-pill">
            {spot.hidden ? `✨ Inspect ${spot.label}` : `${spot.label}${spot.status ? ` ${spot.status}` : ''}`}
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
  const [inspectedItemId, setInspectedItemId] = useState(null);
  const [showRules, setShowRules] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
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
    if (game.pickedA && game.pickedB) c += 1;
    if (game.powerOn) c += 1;
    if (game.extraSolved) c += 1;
    if (game.drawerUnlocked && game.grinderSolved) c += 1;
    if (game.safeUnlocked) c += 1;
    if (game.clockSolved) c += 1;
    if (game.doorAUnlocked && game.doorBUnlocked) c += 1;
    return c;
  }, [
    game.pickedA,
    game.pickedB,
    game.powerOn,
    game.extraSolved,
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

  // --- HIDDEN ITEM PICKUP & CHAPTER-SPECIFIC PUZZLE HANDLERS ---
  const handlePickupHidden = async (which) => {
    if (busy) return;
    const isA = which === 'pickupA';
    if (isA && game.pickedA) return;
    if (!isA && game.pickedB) return;
    const itemKey = isA ? 'extraA' : 'extraB';
    playUnlock();
    onActivity?.(`Found ${map.items[itemKey]?.name || 'a hidden item'}!`);
    await mutateGame((current) => {
      const g = current.game;
      if ((isA && g.pickedA) || (!isA && g.pickedB)) return current;
      const curMap = getEscapeMap(g.mapId);
      const side = isA ? 'roomA' : 'roomB';
      const curInv = [...normalizeList(g.inventory?.[side])];
      if (!curInv.includes(itemKey)) curInv.push(itemKey);
      const nextLog = [
        ...normalizeList(g.log),
        `✨ ${nameOf(uid)} ${isA ? curMap.text.pickupALog : curMap.text.pickupBLog}`,
      ];
      return {
        ...current,
        game: {
          ...g,
          pickedA: isA ? true : Boolean(g.pickedA),
          pickedB: !isA ? true : Boolean(g.pickedB),
          inventory: {
            ...g.inventory,
            [side]: curInv,
          },
          log: nextLog.slice(-14),
        },
      };
    });
    setActiveSpot(null);
  };

  const handleInstallPreTool = async (itemId, flagField, logText) => {
    if (busy || !hasItem(itemId)) return;
    playUnlock();
    await mutateGame((current) => {
      const g = current.game;
      if (g[flagField]) return current;
      const side = myRoomSide;
      const nextInv = normalizeList(g.inventory?.[side]).filter((x) => x !== itemId);
      const nextLog = [...normalizeList(g.log), logText];
      return {
        ...current,
        game: {
          ...g,
          [flagField]: true,
          inventory: {
            ...g.inventory,
            [side]: nextInv,
          },
          log: nextLog.slice(-14),
        },
      };
    });
  };

  // Chapter 1 (Café) Unique Puzzle: Bean Balance Gram Scale (+1g / +7g / +13g / +29g + explicit Check!)
  const handleAddBeans = async (delta) => {
    if (busy || game.extraSolved || !hasItem('extraB')) return;
    playTumbler();
    setFeedback('');
    await mutateGame((current) => {
      const g = current.game;
      if (g.extraSolved) return current;
      const nextGrams = delta === 0 ? 0 : Math.min(200, (Number(g.gramsOnScale) || 0) + delta);
      return {
        ...current,
        game: {
          ...g,
          gramsOnScale: nextGrams,
        },
      };
    });
  };

  const handleCheckBeanScale = async () => {
    if (busy || game.extraSolved || !hasItem('extraB')) return;
    const curGrams = Number(game.gramsOnScale) || 0;
    const target = Number(game.seed?.beanTargetGrams || 78);
    if (curGrams !== target) {
      playError();
      setFeedback(
        `The brass needle won’t level at ${curGrams}g — ask ${partnerName} to check the exact Roast Target Weight on the Chalkboard!`
      );
      return;
    }
    playUnlock();
    setFeedback('');
    await mutateGame((current) => {
      const g = current.game;
      if (g.extraSolved) return current;
      const curMap = getEscapeMap(g.mapId);
      const invB = normalizeList(g.inventory?.roomB).filter((x) => x !== 'extraB');
      const nextLog = [
        ...normalizeList(g.log),
        `⚖️ ${nameOf(uid)} ${curMap.text.extraSolvedLog}`,
      ];
      return {
        ...current,
        game: {
          ...g,
          extraSolved: true,
          inventory: { roomA: normalizeList(g.inventory?.roomA), roomB: invB },
          log: nextLog.slice(-14),
        },
      };
    });
  };

  // Chapter 2 (Clockmaker) Unique Puzzle: 3 Synchronized Pocket Watches -> Unlocks Cuckoo Chest & Winding Key!
  const handleTurnPocketWatch = async (watchIdx) => {
    if (busy || game.extraSolved || !game.powerOn) return;
    playTumbler();
    await mutateGame((current) => {
      const g = current.game;
      if (g.extraSolved) return current;
      const curMap = getEscapeMap(g.mapId);
      const nextHours = [0, 1, 2].map((i) => {
        const cur = Number(g.pocketWatchHours?.[i] || 12);
        return i === watchIdx ? (cur >= 12 ? 1 : cur + 1) : cur;
      });
      const target = normalizeList(g.seed?.watchTargetHours);
      const matched =
        target.length === 3 && nextHours.every((val, i) => val === Number(target[i]));
      const invA = [...normalizeList(g.inventory?.roomA)];
      const nextLog = [...normalizeList(g.log)];
      if (matched) {
        if (!invA.includes('tool')) invA.push('tool');
        nextLog.push(`⌚ ${nameOf(uid)} ${curMap.text.extraSolvedLog}`);
      }
      return {
        ...current,
        game: {
          ...g,
          pocketWatchHours: nextHours,
          extraSolved: matched ? true : g.extraSolved,
          drawerUnlocked: matched ? true : g.drawerUnlocked,
          inventory: { roomA: invA, roomB: normalizeList(g.inventory?.roomB) },
          log: nextLog.slice(-14),
        },
      };
    });
  };

  // Chapter 3 (Museum) Unique Puzzle: 4 CCTV Monitor Channel Loop
  const handleTuneCctv = async (camIdx) => {
    if (busy || game.extraSolved || !game.fuseInstalled) return;
    playKeyBeep(String(camIdx + 1));
    await mutateGame((current) => {
      const g = current.game;
      if (g.extraSolved) return current;
      const curMap = getEscapeMap(g.mapId);
      const nextCh = [0, 1, 2, 3].map((i) => {
        const cur = Number(g.cctvChannels?.[i] || 1);
        return i === camIdx ? (cur >= 9 ? 1 : cur + 1) : cur;
      });
      const target = normalizeList(g.seed?.cctvTargetChannels);
      const matched =
        target.length === 4 && nextCh.every((val, i) => val === Number(target[i]));
      const nextLog = [...normalizeList(g.log)];
      if (matched) {
        nextLog.push(`📺 ${nameOf(uid)} ${curMap.text.extraSolvedLog}`);
      }
      return {
        ...current,
        game: {
          ...g,
          cctvChannels: nextCh,
          extraSolved: matched ? true : g.extraSolved,
          log: nextLog.slice(-14),
        },
      };
    });
  };

  // --- GAMEPLAY ACTIONS ---
  const handleToggleBreaker = async (idx) => {
    if (busy || game.powerOn || !game.fuseInstalled) return;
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
    if (busy || game.powerOn || !game.fuseInstalled) return;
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
    if (busy || game.powerOn || !game.extraSolved) return;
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
    if (!hasItem('extraB')) {
      playError();
      setFeedback('Bare hands will trigger the alarm! Search the Security Room floor for Insulated Wire Cutters first.');
      return;
    }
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
      let invB = [...normalizeList(g.inventory?.roomB)];
      const nextLog = [...normalizeList(g.log)];
      if (allCut) {
        invB = invB.filter((x) => x !== 'extraB');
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
    if (map.id === 'cafe') {
      if (!game.pickedA) {
        tip =
          myRoomSide === 'roomA'
            ? 'Search around the Front Counter (hover or tap!) — check under the Glass Croissant Dome for a hidden fuse!'
            : `Ask ${partnerName} to search the Front Counter (especially near the pastry dome) for a missing Copper Fuse Tube.`;
      } else if (!game.fuseInstalled) {
        tip = hasItem('extraA') && myRoomSide === 'roomA'
          ? `Open the ${map.hatchName} on the right wall to slide the Copper Fuse Tube to ${partnerName}!`
          : `Install the Copper Fuse Tube inside the Back Roastery Breaker Box!`;
      } else if (!game.powerOn) {
        tip =
          myRoomSide === 'roomA'
            ? `Inspect ${txt.powerGaugeTitle} and read which of the 4 switches should be ON vs OFF to ${partnerName}.`
            : `Ask ${partnerName} to inspect ${txt.powerGaugeTitle}, then flip the 4 Breaker switches to match!`;
      } else if (!game.pickedB) {
        tip =
          myRoomSide === 'roomB'
            ? 'Search the Back Roastery floor/crates (hover or tap!) for a hidden Brass Bean Scoop!'
            : `Ask ${partnerName} to search around the crates in the Back Roastery for a Brass Bean Scoop.`;
      } else if (!game.extraSolved) {
        tip =
          myRoomSide === 'roomA'
            ? `Inspect the illuminated Menu Chalkboard and read the Roast Target Weight (in grams) to ${partnerName}!`
            : `Open the Bean Scale on the crate and use your Brass Scoop to match the exact Roast Weight from ${partnerName}’s Chalkboard!`;
      } else if (!game.drawerUnlocked) {
        tip =
          myRoomSide === 'roomA'
            ? `Ask ${partnerName} for the 3-symbol order in the unlocked Recipe Ledger, then enter it into the Tip Drawer.`
            : `The Recipe Ledger clasp popped open! Read the 3 symbols in order to ${partnerName}.`;
      } else if (!game.grinderSolved) {
        tip = hasItem('tool') && myRoomSide === 'roomA'
          ? `Open the ${map.hatchName} on the wall to pass the Brass Crank Handle to ${partnerName}!`
          : `Use the Brass Crank Handle on the Antique Roast Grinder in the Back Roastery!`;
      } else if (!game.safeUnlocked) {
        tip = hasItem('scanner') && myRoomSide === 'roomB'
          ? `Open the ${map.hatchName} on the left wall to slide the Amber Glass Lens to ${partnerName}!`
          : `Sweep the Amber Glass Lens across the Menu Chalkboard to read the 4 Safe digits for ${partnerName}!`;
      } else if (!game.clockSolved) {
        tip = `Read the Closing Bell time from the Roast Grinder tray and set the Grand Café Wall Clock to match!`;
      } else {
        tip = `Exchange the Front & Back Exit Seal numbers (found inside the Safe and Clock) and unlock both exit doors!`;
      }
    } else if (map.id === 'clockmaker') {
      if (!game.pickedB) {
        tip =
          myRoomSide === 'roomB'
            ? 'Look closely along the front-left edge of the Gear Room workbench (hover or tap!) for a Tiny Desk Key!'
            : `Ask ${partnerName} to search the front-left workbench in the Gear Room for a Tiny Desk Key.`;
      } else if (!game.deskDrawerUnlocked) {
        tip = hasItem('extraB') && myRoomSide === 'roomB'
          ? `Open the ${map.hatchName} on the left wall to send the Tiny Desk Key to ${partnerName}!`
          : `Use the Tiny Desk Key to unlock the center Desk Drawer in the Study!`;
      } else if (!game.pickedA) {
        tip =
          myRoomSide === 'roomA'
            ? 'Search the back right credenza near the brass orrery (hover or tap!) for a Brass Caliper Wrench!'
            : `Ask ${partnerName} to search the back right shelf in the Study for a Brass Caliper Wrench.`;
      } else if (!game.fuseInstalled) {
        tip = hasItem('extraA') && myRoomSide === 'roomA'
          ? `Open the ${map.hatchName} on the right wall to send the Brass Caliper Wrench to ${partnerName}!`
          : `Use the Brass Caliper Wrench on the jammed 4 Brass Gears in the Gear Room!`;
      } else if (!game.powerOn) {
        tip =
          myRoomSide === 'roomA'
            ? `Read the 4 Brass Gear arrow directions (↑/→/↓/←) inside your unlocked Desk Drawer to ${partnerName}.`
            : `Spin all 4 Brass Gears to match the arrow directions inside ${partnerName}’s Desk Drawer!`;
      } else if (!game.extraSolved) {
        tip =
          myRoomSide === 'roomA'
            ? `Ask ${partnerName} for the 3 Pocket Watch hours from the Horology Manual, then dial the 3 Pocket Watches on your left desk!`
            : `Read the 3 Pocket Watch calibration hours (Solar, Lunar, Astral) from the lit Horology Manual to ${partnerName}!`;
      } else if (!game.grinderSolved) {
        tip = hasItem('tool') && myRoomSide === 'roomA'
          ? `Open the ${map.hatchName} on the wall to pass the Brass Winding Key to ${partnerName}!`
          : `Use the Brass Winding Key on the Pendulum Clockwork Tower!`;
      } else if (!game.safeUnlocked) {
        tip = hasItem('scanner') && myRoomSide === 'roomB'
          ? `Open the ${map.hatchName} on the wall to send the Prism Monocle to ${partnerName}!`
          : `Sweep the Prism Monocle across the Celestial Blueprint for the 4 Roman Numerals, then enter them into the Roman Safe!`;
      } else if (!game.clockSolved) {
        tip = `Read the Grandfather Chime time from the Pendulum Tower and chime the Study’s Grandfather Clock!`;
      } else {
        tip = `Exchange the Study & Gear Vault Seal numbers (inside the Safe and Grandfather Clock) and unlock both exits!`;
      }
    } else {
      // Museum Heist
      if (!game.pickedA) {
        tip =
          myRoomSide === 'roomA'
            ? 'Search around the left Marble Statue in the Gallery (hover or tap!) for a hidden Curator Magnetic Chip!'
            : `Ask ${partnerName} to search beside the left Marble Statue in the Gallery for a Magnetic Chip.`;
      } else if (!game.fuseInstalled) {
        tip = hasItem('extraA') && myRoomSide === 'roomA'
          ? `Open the ${map.hatchName} on the right wall to pass the Curator Magnetic Chip to ${partnerName}!`
          : `Insert the Curator Magnetic Chip into the 4 CCTV Monitors console in the Security Room!`;
      } else if (!game.extraSolved) {
        tip =
          myRoomSide === 'roomA'
            ? `Inspect the small Brass Wall Panel beneath the Marble Hall Clock and read the 4 CCTV channel numbers (CAM 1–4) to ${partnerName}!`
            : `Ask ${partnerName} to check the Brass Wall Panel under the Hall Clock, then tune all 4 CCTV Monitors to match!`;
      } else if (!game.powerOn) {
        tip =
          myRoomSide === 'roomA'
            ? `Inspect the Curator Plaque and tell ${partnerName} the 4 glowing crystal colors (Ruby/Emerald/Sapphire) in order.`
            : `Match the 4 Laser Relay crystals to the colors on ${partnerName}’s Curator Plaque!`;
      } else if (!game.drawerUnlocked) {
        tip =
          myRoomSide === 'roomA'
            ? `Ask ${partnerName} for the 3-emblem sequence in the Artifact Catalog, then unlock the Crown Display Case.`
            : `Read the 3 artifact emblems in the Artifact Catalog to ${partnerName}!`;
      } else if (!game.grinderSolved) {
        if (!game.lockerUnscrewed) {
          tip = hasItem('tool') && myRoomSide === 'roomA'
            ? `Open the ${map.hatchName} on the wall to pass the Brass Screwdriver to ${partnerName}!`
            : `Use the Brass Screwdriver on the bolted Security Locker!`;
        } else if (!game.pickedB) {
          tip =
            myRoomSide === 'roomB'
              ? 'Search the bottom-left floor of the Security Room (hover or tap!) for Insulated Wire Cutters!'
              : `Ask ${partnerName} to search the bottom-left floor of the Security Room for Wire Cutters.`;
        } else {
          tip = `Check the 3-color Wire Disarm Sticker inside the unlocked Crown Case, and cut the wires in order with your Wire Cutters!`;
        }
      } else if (!game.safeUnlocked) {
        tip = hasItem('scanner') && myRoomSide === 'roomB'
          ? `Open the ${map.hatchName} on the left wall to pass the UV Flashlight to ${partnerName}!`
          : `Sweep the UV Flashlight over the Renaissance Painting to read the 4 Archive Safe digits for ${partnerName}!`;
      } else if (!game.clockSolved) {
        tip = `Read the Guard Shift Reset time from the Security Locker and set the Marble Hall Clock to match!`;
      } else {
        tip = `Exchange the Gallery & Security Override Seal numbers (inside the Safe and Clock) and unlock both exits!`;
      }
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

    if (activeSpot === 'pickupA' || activeSpot === 'pickupB') {
      const itemKey = activeSpot === 'pickupA' ? 'extraA' : 'extraB';
      const foundItem = map.items[itemKey];
      title = `Hidden Discovery — ${foundItem?.name || 'Item'}`;
      body = (
        <div className="esc-modal-stack">
          <div className="esc-door-key-row">
            <EscapeItemThumb item={foundItem} className="esc-door-key-thumb" />
            <div>
              <div className="muted-tiny">HIDDEN ITEM FOUND</div>
              <strong>
                {foundItem?.icon} {foundItem?.name}
              </strong>
              <p className="muted-tiny" style={{ margin: '4px 0 0' }}>
                {foundItem?.desc}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => handlePickupHidden(activeSpot)}
          >
            ✋ Take {foundItem?.name} into Pocket
          </button>
        </div>
      );
    } else if (activeSpot === 'extraClue') {
      const cctvTargets = normalizeList(game.seed?.cctvTargetChannels);
      title = 'Gallery Wall — Security Feed Panel';
      body = (
        <div className="esc-modal-stack">
          <p className="muted-text">
            A concealed brass maintenance panel beneath the Marble Clock lists the exact loop-freeze
            channels for the 4 CCTV Monitors in <strong>{partnerName}’s Security Room</strong>:
          </p>
          <div className="esc-schematic-grid">
            {['CAM 1', 'CAM 2', 'CAM 3', 'CAM 4'].map((lbl, i) => (
              <div key={lbl} className="esc-schematic-cell is-on">
                <span className="esc-schematic-label">{lbl}</span>
                <strong className="esc-schematic-state">CH {cctvTargets[i] || 1}</strong>
              </div>
            ))}
          </div>
          <p className="muted-tiny">
            Tell <strong>{partnerName}</strong> these 4 channel numbers so they can loop the CCTV
            monitors and unlock the Laser Relays!
          </p>
        </div>
      );
    } else if (activeSpot === 'extraPuzzle') {
      if (map.id === 'cafe') {
        const curGrams = Number(game.gramsOnScale) || 0;
        const targetGrams = Number(game.seed?.beanTargetGrams || 75);
        title = 'Back Roastery — Bean Balance Scale';
        body = game.extraSolved ? (
          <div className="esc-modal-stack">
            <div className="esc-success-banner">
              ⚖️ Balanced at exactly <strong>{targetGrams}g</strong>! The brass clasp on the Recipe
              Ledger popped open!
            </div>
          </div>
        ) : !game.powerOn ? (
          <div className="esc-modal-stack">
            <div className="esc-dark-note">
              🌑 It’s too dark to read the gram markings on the scale. Restore café power first!
            </div>
          </div>
        ) : !hasItem('extraB') ? (
          <div className="esc-modal-stack">
            <div className="esc-dark-note">
              The brass balance pan is empty — you need a calibrated <strong>Brass Bean Scoop</strong>{' '}
              to measure beans. Search around the crates in your room!
            </div>
          </div>
        ) : (
          <div className="esc-modal-stack">
            <p className="muted-text">
              Ask <strong>{partnerName}</strong> to read today’s <strong>Roast Target Weight</strong>{' '}
              from the illuminated Menu Chalkboard, then scoop beans onto the pan to match it:
            </p>
            <div className="esc-scale-readout">
              <span className="muted-tiny">CURRENT WEIGHT ON SCALE</span>
              <strong>{curGrams} g</strong>
            </div>
            <div className="esc-scale-btns">
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => handleAddBeans(1)}>
                +1g
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => handleAddBeans(7)}>
                +7g
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => handleAddBeans(13)}>
                +13g
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => handleAddBeans(29)}>
                +29g
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                disabled={busy || curGrams === 0}
                onClick={handleCheckBeanScale}
              >
                ⚖️ Check Balance ({curGrams}g)
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy || curGrams === 0}
                onClick={() => handleAddBeans(0)}
              >
                Empty Pan
              </button>
            </div>
            {feedback && <p className="error-text">{feedback}</p>}
          </div>
        );
      } else if (map.id === 'clockmaker') {
        const watchNames = ['Solar Watch', 'Lunar Watch', 'Astral Watch'];
        const curHours = normalizeList(game.pocketWatchHours);
        title = 'Study Desk — Three Synchronized Pocket Watches';
        body = game.extraSolved ? (
          <div className="esc-modal-stack">
            <div className="esc-success-banner">
              ⌚ All 3 Pocket Watches aligned! The Cuckoo Brass Chest sprang open — you took the{' '}
              <strong>{map.items.tool.icon} {map.items.tool.name}</strong>!
            </div>
            <p className="muted-tiny">
              Remember: open the <strong>{map.hatchName}</strong> on your room’s wall whenever you
              want to pass an item to {partnerName}.
            </p>
          </div>
        ) : !game.powerOn ? (
          <div className="esc-modal-stack">
            <div className="esc-dark-note">
              🌑 The pocket watch gears are frozen until the Mainspring Power is restored in the Gear Room!
            </div>
          </div>
        ) : (
          <div className="esc-modal-stack">
            <p className="muted-text">
              Ask <strong>{partnerName}</strong> to read the 3 calibration hours from the lit{' '}
              <strong>Horology Manual</strong>, then tap each Pocket Watch to turn its hour hand:
            </p>
            <div className="esc-watch-row">
              {watchNames.map((wName, i) => {
                const hr = Number(curHours[i] || 12);
                const ang = (hr % 12) * 30;
                return (
                  <button
                    key={wName}
                    type="button"
                    className="esc-watch-btn"
                    disabled={busy}
                    onClick={() => handleTurnPocketWatch(i)}
                  >
                    <span className="muted-tiny">{wName}</span>
                    <div className="esc-watch-face">
                      <span
                        className="esc-watch-hand"
                        style={{ transform: `rotate(${ang}deg)` }}
                      />
                    </div>
                    <strong>{hr}:00</strong>
                    <span className="muted-tiny">Tap +1 Hr</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      } else {
        // Museum 4 CCTV Monitors
        const curCh = normalizeList(game.cctvChannels);
        title = 'Security Room — 4 CCTV Security Monitors';
        body = game.extraSolved ? (
          <div className="esc-modal-stack">
            <div className="esc-success-banner">
              📺 All 4 CCTV cameras are looped and frozen! The <strong>Laser Relay Box</strong>{' '}
              override is now unlocked.
            </div>
          </div>
        ) : !game.fuseInstalled ? (
          <div className="esc-modal-stack">
            <p className="muted-text">
              The CCTV console is locked in Guardian Mode — it needs a{' '}
              <strong>Curator Magnetic Chip</strong> inserted into the reader slot.
            </p>
            {hasItem('extraA') ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  handleInstallPreTool(
                    'extraA',
                    'fuseInstalled',
                    `💳 ${nameOf(uid)} inserted the Curator Magnetic Chip — CCTV channel tuning unlocked!`
                  )
                }
              >
                💳 Insert Curator Magnetic Chip
              </button>
            ) : (
              <div className="esc-dark-note">
                Ask <strong>{partnerName}</strong> to search the Gallery (near the Marble Statues)
                and pass the Magnetic Chip through the {map.hatchName}!
              </div>
            )}
          </div>
        ) : (
          <div className="esc-modal-stack">
            <p className="muted-text">
              Ask <strong>{partnerName}</strong> to inspect the small <strong>Brass Wall Panel</strong>{' '}
              under the Hall Clock for the 4 loop channels, then tap each monitor to tune (CH 1–9):
            </p>
            <div className="esc-cctv-grid">
              {['CAM 1', 'CAM 2', 'CAM 3', 'CAM 4'].map((cam, i) => (
                <button
                  key={cam}
                  type="button"
                  className="esc-cctv-screen"
                  disabled={busy}
                  onClick={() => handleTuneCctv(i)}
                >
                  <span className="esc-cctv-rec">● LIVE</span>
                  <span className="esc-cctv-lbl">{cam}</span>
                  <strong className="esc-cctv-ch">CH {curCh[i] || 1}</strong>
                  <span className="muted-tiny">Tap to tune</span>
                </button>
              ))}
            </div>
          </div>
        );
      }
    } else if (activeSpot === 'hatch') {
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
        body = !game.deskDrawerUnlocked ? (
          <div className="esc-modal-stack">
            <p className="muted-text">
              The Study’s center desk drawer is locked with a tiny brass keyhole.
            </p>
            {hasItem('extraB') ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  handleInstallPreTool(
                    'extraB',
                    'deskDrawerUnlocked',
                    `🗝️ ${nameOf(uid)} unlocked the Study Desk Drawer and uncovered the Gear Alignment Diagram!`
                  )
                }
              >
                🗝️ Unlock Drawer with Tiny Desk Key
              </button>
            ) : (
              <div className="esc-dark-note">
                You need a <strong>Tiny Desk Key</strong>! Ask <strong>{partnerName}</strong> to
                search the Gear Room workbench and pass it through the {map.hatchName}.
              </div>
            )}
          </div>
        ) : (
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
        body = !game.fuseInstalled ? (
          <div className="esc-modal-stack">
            <p className="muted-text">
              The 4 giant Brass Gears are rusted tight and won’t budge by hand!
            </p>
            {hasItem('extraA') ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  handleInstallPreTool(
                    'extraA',
                    'fuseInstalled',
                    `🔧 ${nameOf(uid)} loosened the jammed Brass Gears with the Caliper Wrench!`
                  )
                }
              >
                🔧 Loosen Jammed Gears with Caliper Wrench
              </button>
            ) : (
              <div className="esc-dark-note">
                You need a <strong>Brass Caliper Wrench</strong> to loosen these gears. Ask{' '}
                <strong>{partnerName}</strong> to search the Study shelf and send it via the{' '}
                {map.hatchName}!
              </div>
            )}
          </div>
        ) : (
          <div className="esc-modal-stack">
            <p className="muted-text">
              {game.powerOn
                ? txt.breakerOn
                : `Tap each Brass Gear to spin it 90° until all 4 pointers match ${partnerName}’s Desk Drawer Diagram:`}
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
        body = !game.extraSolved ? (
          <div className="esc-modal-stack">
            <div className="esc-dark-note">
              🚨 <strong>SECURITY LOCKOUT:</strong> The 4 CCTV Monitors are actively watching this
              panel! Loop-freeze all 4 CCTV Monitors first before overriding the Laser Relays.
            </div>
          </div>
        ) : (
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
        body = !game.fuseInstalled ? (
          <div className="esc-modal-stack">
            <p className="muted-text">
              The main fuse socket inside the Breaker Box is blown and empty! The switches have no
              current until a replacement fuse is installed.
            </p>
            {hasItem('extraA') ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  handleInstallPreTool(
                    'extraA',
                    'fuseInstalled',
                    `⚡ ${nameOf(uid)} snapped the Copper Fuse Tube into the Breaker Box!`
                  )
                }
              >
                ⚡ Install Copper Fuse Tube
              </button>
            ) : (
              <div className="esc-dark-note">
                You need a <strong>Copper Fuse Tube</strong>! Ask <strong>{partnerName}</strong> to
                search the Front Counter (hint: check the pastry dome!) and send it through the{' '}
                {map.hatchName}.
              </div>
            )}
          </div>
        ) : (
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
      const watchTargets = normalizeList(game.seed?.watchTargetHours);
      body = !game.powerOn ? (
        <div className="esc-modal-stack">
          <div className="esc-dark-note">{txt.ledgerDark}</div>
        </div>
      ) : map.id === 'cafe' && !game.extraSolved ? (
        <div className="esc-modal-stack">
          <div className="esc-dark-note">
            🔒 The Recipe Ledger is held shut by a brass counterweight clasp wired to the{' '}
            <strong>Bean Balance Scale</strong> on the crates behind you! Weigh out the exact Roast
            Target Weight from {partnerName}’s Chalkboard to release it.
          </div>
        </div>
      ) : map.id === 'clockmaker' ? (
        <div className="esc-modal-stack">
          <p className="muted-text">{txt.ledgerPrompt}</p>
          <div className="esc-parchment-book">
            <div className="esc-symbol-strip">
              {['Solar Watch', 'Lunar Watch', 'Astral Watch'].map((wName, idx) => (
                <div key={wName} className="esc-symbol-badge">
                  <span className="esc-symbol-order">#{idx + 1}</span>
                  <strong style={{ fontSize: 22 }}>{watchTargets[idx] || 12}:00</strong>
                  <span className="muted-tiny">{wName}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="muted-tiny">
            Tell <strong>{partnerName}</strong> these 3 exact hours to synchronize the Pocket Watches
            on the Study desk!
          </p>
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
            🔓 Unlocked! You found the <strong>{map.items.tool.icon} {map.items.tool.name}</strong>{' '}
            (placed in your Pocket).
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
          <p className="muted-tiny">
            Need to send an item to {partnerName}? Close this window and use the{' '}
            <strong>{map.hatchName} ⇄</strong> on your room wall.
          </p>
        </div>
      ) : map.id === 'clockmaker' ? (
        <div className="esc-modal-stack">
          <div className="esc-dark-note">
            🔒 {txt.drawerPrompt}
          </div>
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
              Tell <strong>{partnerName}</strong> this exact time for their Clock! (Use the{' '}
              <strong>{map.hatchName} ⇄</strong> in your room to pass the {map.items.scanner.name}.)
            </p>
          </div>
        </div>
      ) : map.id === 'museum' && game.lockerUnscrewed ? (
        <div className="esc-modal-stack">
          <p className="muted-text">
            Lid unscrewed! Three live alarm wires guard the UV Flashlight inside.{' '}
            {hasItem('extraB')
              ? `Using your Insulated Wire Cutters, cut them in the exact order from ${partnerName}’s Crown Case (${cutList.length}/3 cut):`
              : 'You need Insulated Wire Cutters before touching live wires — search the Security Room floor!'}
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
          {map.id === 'cafe' && (
            <div className="esc-clue-card">
              <div className="muted-tiny">CHALKED AT TOP OF MENU (FOR ROASTERY SCALE):</div>
              <div className="esc-big-clue">
                ⚖️ Tonight’s Roast Target: <strong>{game.seed?.beanTargetGrams || 75}g</strong>
              </div>
            </div>
          )}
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
            ⏱ {formatTimeMMSS(elapsedMs)} · {solvedCount}/7 Solved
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
                  <div
                    className="esc-dock-empty"
                    title="Hover or tap around your room to discover hidden items, or receive them through the wall hatch"
                  >
                    Empty
                  </div>
                ) : (
                  myInventory.map((itemId) => {
                    const it = map.items[itemId];
                    if (!it) return null;
                    return (
                      <button
                        key={itemId}
                        type="button"
                        className="esc-dock-slot is-inspectable"
                        onClick={() => {
                          playClick();
                          setInspectedItemId(itemId);
                        }}
                        title={`${it.name} — tap to inspect`}
                      >
                        <EscapeItemThumb item={it} className="esc-dock-img" />
                        <span className="esc-dock-name">{it.short}</span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="esc-dock-actions">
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

          {inspectedItemId && map.items[inspectedItemId] && (
            <div className="modal-backdrop esc-modal-backdrop" onClick={() => setInspectedItemId(null)}>
              <div className="card modal-card esc-modal-card" onClick={(e) => e.stopPropagation()}>
                <div className="modal-body esc-modal-body">
                  <div className="esc-door-key-row">
                    <EscapeItemThumb item={map.items[inspectedItemId]} className="esc-door-key-thumb" />
                    <div>
                      <div className="muted-tiny">IN YOUR POCKET</div>
                      <strong>
                        {map.items[inspectedItemId].icon} {map.items[inspectedItemId].name}
                      </strong>
                      <p className="muted-tiny" style={{ margin: '4px 0 0' }}>
                        {map.items[inspectedItemId].desc}
                      </p>
                    </div>
                  </div>
                  <p className="muted-tiny" style={{ margin: '10px 0 0' }}>
                    To pass this item to {partnerName}, find and open your room’s{' '}
                    <strong>{map.hatchName}</strong>.
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setInspectedItemId(null)}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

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
