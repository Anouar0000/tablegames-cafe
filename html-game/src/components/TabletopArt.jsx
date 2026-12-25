import React from 'react';

/* ==========================================================================
   7 DISTINCT ILLUSTRATED GAME EMBLEMS FOR CAFÉ LOUNGE
   ========================================================================== */
export function GameEmblem({ gameId, size = 48 }) {
  switch (gameId) {
    case 'spectrum':
      return (
        <svg viewBox="0 0 64 64" width={size} height={size} className="game-emblem-svg" aria-hidden="true">
          <rect x="3" y="3" width="58" height="58" rx="14" fill="#f7eed9" stroke="#caa159" strokeWidth="2" />
          <path d="M12 42 A20 20 0 0 1 52 42" fill="none" stroke="#d8c39b" strokeWidth="7" strokeLinecap="round" />
          <path d="M24 24 A20 20 0 0 1 40 24" fill="none" stroke="#9b3333" strokeWidth="7" strokeLinecap="round" />
          <path d="M32 42 L41 25" stroke="#3a2a1e" strokeWidth="3" strokeLinecap="round" />
          <circle cx="32" cy="42" r="4.5" fill="#9b3333" stroke="#f7eed9" strokeWidth="1.8" />
          <text x="12" y="53" fontSize="9" fontWeight="700" fill="#7c6344" fontFamily="serif">1</text>
          <text x="45" y="53" fontSize="9" fontWeight="700" fill="#7c6344" fontFamily="serif">50</text>
        </svg>
      );

    case 'liars-tavern':
      return (
        <svg viewBox="0 0 64 64" width={size} height={size} className="game-emblem-svg" aria-hidden="true">
          <rect x="3" y="3" width="58" height="58" rx="14" fill="#412b1f" stroke="#c99a45" strokeWidth="2" />
          <g transform="rotate(-12 24 28)">
            <rect x="13" y="13" width="21" height="29" rx="3.5" fill="#faf2df" stroke="#caa159" strokeWidth="1.4" />
            <path d="M23.5 22 L27 27 L23.5 32 L20 27 Z" fill="#9b3333" />
          </g>
          <path d="M29 31 H48 V40 C48 45 44 49 38.5 49 C33 49 29 45 29 40 Z" fill="#fcf5e6" stroke="#7a2626" strokeWidth="1.5" />
          <path d="M48 34 H51 C53 34 54.5 35.5 54.5 37.8 C54.5 40 53 41.5 51 41.5 H47.8" fill="none" stroke="#fcf5e6" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M35 26 C34 23 36.5 21.5 35 18.5" fill="none" stroke="#f0c86e" strokeWidth="2" strokeLinecap="round" />
          <path d="M42 25 C41 22 43.5 20.5 42 17.5" fill="none" stroke="#f0c86e" strokeWidth="2" strokeLinecap="round" />
          <path d="M26 51 Q38.5 55 51 51" fill="none" stroke="#d9ae5b" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'bluff-cards':
      return (
        <svg viewBox="0 0 64 64" width={size} height={size} className="game-emblem-svg" aria-hidden="true">
          <rect x="3" y="3" width="58" height="58" rx="14" fill="#f5e9d1" stroke="#b98a3e" strokeWidth="2" />
          <rect x="16" y="10" width="32" height="44" rx="5" fill="#fffaf0" stroke="#9b3333" strokeWidth="2" />
          <rect x="20" y="14" width="24" height="36" rx="2.5" fill="none" stroke="#d5ae62" strokeWidth="1" />
          <path d="M23 35 L25 25 L32 30 L39 25 L41 35 Z" fill="#c99335" stroke="#734c11" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="25" cy="23.5" r="1.8" fill="#9b3333" />
          <circle cx="32" cy="22" r="2" fill="#9b3333" />
          <circle cx="39" cy="23.5" r="1.8" fill="#9b3333" />
          <rect x="24" y="36.5" width="16" height="3" rx="1.5" fill="#9b3333" />
        </svg>
      );

    case 'taboo':
      return (
        <svg viewBox="0 0 64 64" width={size} height={size} className="game-emblem-svg" aria-hidden="true">
          <rect x="3" y="3" width="58" height="58" rx="14" fill="#f3e7ce" stroke="#a68553" strokeWidth="2" />
          <rect x="13" y="14" width="30" height="36" rx="4" fill="#fffaf0" stroke="#8f7044" strokeWidth="1.8" />
          <line x1="19" y1="23" x2="36" y2="23" stroke="#9b3333" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="19" y1="30" x2="33" y2="30" stroke="#c3ae8b" strokeWidth="2" strokeLinecap="round" />
          <line x1="19" y1="36" x2="31" y2="36" stroke="#c3ae8b" strokeWidth="2" strokeLinecap="round" />
          <path d="M51 14 C44 17 37 26 33 42 L38 41 C43 32 49 24 51 14 Z" fill="#9b3333" stroke="#5b1717" strokeWidth="1.3" />
          <path d="M33 42 L29 48" stroke="#3a2a1e" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'word-duel':
      return (
        <svg viewBox="0 0 64 64" width={size} height={size} className="game-emblem-svg" aria-hidden="true">
          <rect x="3" y="3" width="58" height="58" rx="14" fill="#efe2c6" stroke="#8a7454" strokeWidth="2" />
          <rect x="11" y="15" width="18" height="18" rx="4" fill="#2f7a4c" />
          <rect x="35" y="15" width="18" height="18" rx="4" fill="#c99335" />
          <rect x="11" y="36" width="18" height="18" rx="4" fill="#7d6b56" />
          <rect x="35" y="36" width="18" height="18" rx="4" fill="#2f7a4c" />
          <text x="16" y="28" fontSize="11" fontWeight="700" fill="#fff" fontFamily="serif">W</text>
          <text x="40" y="28" fontSize="11" fontWeight="700" fill="#fff" fontFamily="serif">O</text>
          <text x="16" y="49" fontSize="11" fontWeight="700" fill="#fff" fontFamily="serif">R</text>
          <text x="40" y="49" fontSize="11" fontWeight="700" fill="#fff" fontFamily="serif">D</text>
        </svg>
      );

    case 'guess-who':
      return (
        <svg viewBox="0 0 64 64" width={size} height={size} className="game-emblem-svg" aria-hidden="true">
          <rect x="3" y="3" width="58" height="58" rx="14" fill="#f4e8d0" stroke="#9e7f50" strokeWidth="2" />
          <circle cx="28" cy="27" r="13" fill="#fffaf0" stroke="#b98a3e" strokeWidth="3.2" />
          <circle cx="28" cy="23.5" r="4.2" fill="#9b3333" />
          <path d="M21 34 C22 29.5 34 29.5 35 34" fill="#9b3333" />
          <line x1="38" y1="37" x2="50" y2="49" stroke="#5b3d22" strokeWidth="5" strokeLinecap="round" />
          <line x1="38" y1="37" x2="50" y2="49" stroke="#d5ae62" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'cafe-escape':
      return (
        <svg viewBox="0 0 64 64" width={size} height={size} className="game-emblem-svg" aria-hidden="true">
          <rect x="3" y="3" width="58" height="58" rx="14" fill="#3a281c" stroke="#d49e3a" strokeWidth="2" />
          {/* Ornate brass keyhole plate */}
          <rect x="16" y="12" width="32" height="40" rx="16" fill="#c99232" stroke="#664510" strokeWidth="2" />
          <rect x="20" y="16" width="24" height="32" rx="12" fill="#e5b85c" stroke="#855a14" strokeWidth="1.4" />
          <circle cx="32" cy="27" r="6" fill="#2b1b10" />
          <path d="M29 31 L27 43 H37 L35 31 Z" fill="#2b1b10" />
          {/* Little golden sparkle */}
          <path d="M48 12 L49.5 16 L53.5 17.5 L49.5 19 L48 23 L46.5 19 L42.5 17.5 L46.5 16 Z" fill="#fff0b5" />
        </svg>
      );

    case 'exploding-cats':
      return (
        <svg viewBox="0 0 64 64" width={size} height={size} className="game-emblem-svg" aria-hidden="true">
          <rect x="3" y="3" width="58" height="58" rx="14" fill="#3b261c" stroke="#d9a64c" strokeWidth="2" />
          {/* Cute mischievous cat ears & round bomb body */}
          <path d="M19 32 L17 19 L28 26 Z" fill="#1e1815" stroke="#d9a64c" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M45 32 L47 19 L36 26 Z" fill="#1e1815" stroke="#d9a64c" strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="32" cy="39" r="15" fill="#231c18" stroke="#d9a64c" strokeWidth="1.6" />
          {/* Wide bright cat eyes */}
          <circle cx="26.5" cy="38" r="3.4" fill="#fae08c" />
          <circle cx="37.5" cy="38" r="3.4" fill="#fae08c" />
          <ellipse cx="26.5" cy="38" rx="1.2" ry="2.6" fill="#1e1815" />
          <ellipse cx="37.5" cy="38" rx="1.2" ry="2.6" fill="#1e1815" />
          <path d="M30.5 43 L32 44.5 L33.5 43" fill="none" stroke="#f0a090" strokeWidth="1.6" strokeLinecap="round" />
          {/* Sizzling fuse + star spark */}
          <path d="M32 24 C32 17 39 16 42 12" fill="none" stroke="#d9a64c" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M44 9 L45.5 13 L49.5 13.5 L46.2 16 L47 20 L44 17.5 L41 20 L41.8 16 L38.5 13.5 L42.5 13 Z" fill="#e6533c" stroke="#ffdf7a" strokeWidth="1" />
        </svg>
      );

    case 'word-grid':
    default:
      return (
        <svg viewBox="0 0 64 64" width={size} height={size} className="game-emblem-svg" aria-hidden="true">
          <rect x="3" y="3" width="58" height="58" rx="14" fill="#f3e7cf" stroke="#8f754e" strokeWidth="2" />
          <rect x="11" y="11" width="19" height="19" rx="4" fill="#9b3333" />
          <rect x="34" y="11" width="19" height="19" rx="4" fill="#2b5e8f" />
          <rect x="11" y="34" width="19" height="19" rx="4" fill="#2f7a4c" />
          <rect x="34" y="34" width="19" height="19" rx="4" fill="#d9c8a6" stroke="#a6906d" strokeWidth="1.5" />
          <circle cx="20.5" cy="20.5" r="3" fill="#fae2a8" />
          <circle cx="43.5" cy="20.5" r="3" fill="#d9ecff" />
          <path d="M17 43.5 L19.8 46.2 L24.5 40.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

/* ==========================================================================
   REAL ILLUSTRATED PLAYING-CARD ART FOR LIAR'S CAFÉ
   ========================================================================== */
export function LiarsCardArt({ cardKey }) {
  if (cardKey === 'KING') {
    return (
      <svg viewBox="0 0 80 86" className="liar-card-svg" aria-hidden="true">
        <rect x="5" y="5" width="70" height="76" rx="8" fill="#fdf6e7" stroke="#d2a858" strokeWidth="1.6" />
        <path d="M18 52 L22 30 L32 41 L40 24 L48 41 L58 30 L62 52 Z" fill="#c99232" stroke="#6b440e" strokeWidth="2" strokeLinejoin="round" />
        <rect x="20" y="54" width="40" height="7" rx="3" fill="#9b3333" stroke="#5d1717" strokeWidth="1.5" />
        <circle cx="40" cy="20" r="3.5" fill="#9b3333" />
        <circle cx="22" cy="27" r="2.8" fill="#9b3333" />
        <circle cx="58" cy="27" r="2.8" fill="#9b3333" />
        <circle cx="40" cy="46" r="3.5" fill="#faf0d7" />
        <path d="M30 68 H50" stroke="#c99232" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (cardKey === 'QUEEN') {
    return (
      <svg viewBox="0 0 80 86" className="liar-card-svg" aria-hidden="true">
        <rect x="5" y="5" width="70" height="76" rx="8" fill="#fdf6e7" stroke="#d2a858" strokeWidth="1.6" />
        <path d="M22 44 C26 28 34 24 40 20 C46 24 54 28 58 44 Z" fill="none" stroke="#c99232" strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx="40" cy="18" r="3.2" fill="#e6bd64" stroke="#855a12" strokeWidth="1.2" />
        <circle cx="28" cy="27" r="2.4" fill="#e6bd64" stroke="#855a12" strokeWidth="1" />
        <circle cx="52" cy="27" r="2.4" fill="#e6bd64" stroke="#855a12" strokeWidth="1" />
        {/* Stylized crimson Tudor rose */}
        <circle cx="40" cy="52" r="13" fill="#9b3333" stroke="#5e1919" strokeWidth="1.6" />
        <circle cx="40" cy="52" r="7.5" fill="#c74a4a" />
        <circle cx="40" cy="52" r="3.5" fill="#f7d88b" />
        <path d="M24 62 Q30 57 34 62 M56 62 Q50 57 46 62" fill="none" stroke="#357a4c" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (cardKey === 'ACE') {
    return (
      <svg viewBox="0 0 80 86" className="liar-card-svg" aria-hidden="true">
        <rect x="5" y="5" width="70" height="76" rx="8" fill="#fdf6e7" stroke="#d2a858" strokeWidth="1.6" />
        <path d="M40 16 C40 16 61 35 61 48 C61 56 54 61 47 59 C44 58 42 56 41 54 C42 61 46 66 50 69 H30 C34 66 38 61 39 54 C38 56 36 58 33 59 C26 61 19 56 19 48 C19 35 40 16 40 16 Z" fill="#3a2a1e" stroke="#c99232" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M40 30 L45 40 L40 48 L35 40 Z" fill="#e5ba62" />
      </svg>
    );
  }

  if (cardKey === 'JOKER') {
    return (
      <svg viewBox="0 0 80 86" className="liar-card-svg" aria-hidden="true">
        <defs>
          <linearGradient id="joker-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff3cf" />
            <stop offset="100%" stopColor="#f2d68d" />
          </linearGradient>
        </defs>
        <rect x="5" y="5" width="70" height="76" rx="8" fill="url(#joker-bg)" stroke="#b88122" strokeWidth="2" />
        {/* Jester 3-point hat */}
        <path d="M22 54 C20 38 26 26 34 34 C37 22 43 22 46 34 C54 26 60 38 58 54 Z" fill="#9b3333" stroke="#5a1818" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M40 24 C40 34 40 44 40 54" stroke="#f5d27a" strokeWidth="2" />
        <circle cx="20" cy="31" r="4" fill="#e8b84e" stroke="#7a4e0f" strokeWidth="1.4" />
        <circle cx="40" cy="18" r="4.2" fill="#e8b84e" stroke="#7a4e0f" strokeWidth="1.4" />
        <circle cx="60" cy="31" r="4" fill="#e8b84e" stroke="#7a4e0f" strokeWidth="1.4" />
        <rect x="21" y="54" width="38" height="6" rx="3" fill="#3a2a1e" />
        <path d="M40 64 L42 69 L47 69 L43 72 L44.5 77 L40 74 L35.5 77 L37 72 L33 69 L38 69 Z" fill="#9b3333" />
      </svg>
    );
  }

  // Ornate Face-Down Card Back
  return (
    <svg viewBox="0 0 64 84" className="liar-card-back-svg" aria-hidden="true">
      <rect x="2" y="2" width="60" height="80" rx="8" fill="#8b2929" stroke="#ddb462" strokeWidth="2.4" />
      <rect x="7" y="7" width="50" height="70" rx="4.5" fill="none" stroke="#f2d590" strokeOpacity="0.6" strokeWidth="1.2" />
      <path d="M32 18 L48 42 L32 66 L16 42 Z" fill="none" stroke="#f2d590" strokeWidth="1.6" />
      <path d="M32 28 L40 42 L32 56 L24 42 Z" fill="#d4a44a" />
      <circle cx="32" cy="42" r="3.5" fill="#7a2020" />
    </svg>
  );
}

/* ==========================================================================
   ILLUSTRATED PORCELAIN CAFÉ CUP FOR LIAR'S CAFÉ 6-CUP RACK
   ========================================================================== */
export function MysteryCupArt({ state = 'full', size = 28 }) {
  if (state === 'cursed') {
    return (
      <svg viewBox="0 0 36 36" width={size} height={size} aria-hidden="true">
        <path d="M8 14 H25 V22 C25 26.5 21.5 29.5 16.5 29.5 C11.5 29.5 8 26.5 8 22 Z" fill="#9b3333" stroke="#4d1414" strokeWidth="1.6" />
        <path d="M25 16.5 H27.5 C29.5 16.5 30.5 17.8 30.5 19.5 C30.5 21.2 29.5 22.5 27.5 22.5 H25" fill="none" stroke="#9b3333" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="14" cy="21" r="1.6" fill="#fff" />
        <circle cx="19" cy="21" r="1.6" fill="#fff" />
        <path d="M14 25.5 H19" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M13 10 L19 5 M19 10 L13 5" stroke="#9b3333" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (state === 'safe') {
    return (
      <svg viewBox="0 0 36 36" width={size} height={size} aria-hidden="true">
        <circle cx="18" cy="18" r="13" fill="#e0f0e5" stroke="#4d9468" strokeWidth="1.8" />
        <path d="M12.5 18.5 L16.2 22.2 L24 14" fill="none" stroke="#2f7a4c" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 36 36" width={size} height={size} className="cup-steaming" aria-hidden="true">
      <path className="cup-steam-1" d="M13 11 C12 9 14 7.5 13 5.5" fill="none" stroke="#c59745" strokeWidth="1.7" strokeLinecap="round" />
      <path className="cup-steam-2" d="M19 10.5 C18 8.5 20 7 19 5" fill="none" stroke="#c59745" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M8 14 H25 V22 C25 26.5 21.5 29.5 16.5 29.5 C11.5 29.5 8 26.5 8 22 Z" fill="#fcf5e6" stroke="#7c5d3a" strokeWidth="1.6" />
      <path d="M25 16.5 H27.5 C29.5 16.5 30.5 17.8 30.5 19.5 C30.5 21.2 29.5 22.5 27.5 22.5 H25" fill="none" stroke="#7c5d3a" strokeWidth="2" strokeLinecap="round" />
      <path d="M6 31 Q16.5 34 27 31" fill="none" stroke="#b58d4b" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/* ==========================================================================
   ILLUSTRATED ROYAL COURT MEDALLIONS FOR MINIMAL BLUFF CARDS (VALUES 1–8)
   ========================================================================== */
export function BluffCardArt({ value }) {
  return (
    <svg viewBox="0 0 64 48" className="bluff-card-svg" aria-hidden="true">
      <rect x="4" y="3" width="56" height="42" rx="7" fill="#f9f0dc" stroke="#d4b378" strokeWidth="1.4" />
      {value === 1 && (
        /* Scout: brass spyglass */
        <g>
          <path d="M16 32 L46 16" stroke="#8f6324" strokeWidth="7" strokeLinecap="round" />
          <path d="M16 32 L46 16" stroke="#e4bc69" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="48" cy="15" r="4" fill="#9b3333" stroke="#5d1a1a" strokeWidth="1.4" />
        </g>
      )}
      {value === 2 && (
        /* Spy: wax-sealed letter */
        <g>
          <rect x="16" y="12" width="32" height="24" rx="3" fill="#fffaf0" stroke="#8a6c43" strokeWidth="1.8" />
          <path d="M16 14 L32 25 L48 14" fill="none" stroke="#8a6c43" strokeWidth="1.6" />
          <circle cx="32" cy="25" r="4.5" fill="#9b3333" />
        </g>
      )}
      {value === 3 && (
        /* Duelist: crossed blades */
        <g>
          <path d="M19 36 L45 12 M45 36 L19 12" stroke="#524134" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M21 29 L27 35 M43 29 L37 35" stroke="#c99232" strokeWidth="3" strokeLinecap="round" />
          <circle cx="32" cy="24" r="3.5" fill="#9b3333" />
        </g>
      )}
      {value === 4 && (
        /* Shield: heraldic kite shield */
        <g>
          <path d="M32 9 L47 14 V24 C47 32 40 38 32 41 C24 38 17 32 17 24 V14 Z" fill="#2f7a4c" stroke="#1b4d2e" strokeWidth="1.8" />
          <path d="M32 13 V37 M21 22 H43" stroke="#f0cf80" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
      {value === 5 && (
        /* Courier: winged scroll */
        <g>
          <path d="M13 24 C16 16 24 16 27 22 M51 24 C48 16 40 16 37 22" fill="none" stroke="#c99232" strokeWidth="2.6" strokeLinecap="round" />
          <rect x="23" y="13" width="18" height="22" rx="3" fill="#fffaf0" stroke="#8a6c43" strokeWidth="1.8" />
          <line x1="27" y1="20" x2="37" y2="20" stroke="#9b3333" strokeWidth="2" strokeLinecap="round" />
          <line x1="27" y1="26" x2="35" y2="26" stroke="#b99c70" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
      {value === 6 && (
        /* Trickster: twin masquerade masks */
        <g>
          <path d="M15 17 H33 V26 C33 32 28 36 24 36 C20 36 15 32 15 26 Z" fill="#9b3333" stroke="#5b1818" strokeWidth="1.5" />
          <path d="M31 13 H49 V22 C49 28 44 32 40 32 C36 32 31 28 31 22 Z" fill="#d9aa4d" stroke="#785212" strokeWidth="1.5" />
          <circle cx="21" cy="24" r="1.8" fill="#fff" />
          <circle cx="27" cy="24" r="1.8" fill="#fff" />
          <circle cx="37" cy="20" r="1.8" fill="#3a2a1e" />
          <circle cx="43" cy="20" r="1.8" fill="#3a2a1e" />
        </g>
      )}
      {value === 7 && (
        /* Noble: gold signet ring & laurel */
        <g>
          <circle cx="32" cy="26" r="11" fill="none" stroke="#c99232" strokeWidth="3.5" />
          <path d="M26 14 L32 9 L38 14 L32 18 Z" fill="#9b3333" stroke="#5d1a1a" strokeWidth="1.3" />
          <circle cx="32" cy="26" r="4" fill="#e8c370" />
        </g>
      )}
      {value === 8 && (
        /* Crown: sovereign jeweled crown */
        <g>
          <path d="M16 33 L19 16 L27 24 L32 12 L37 24 L45 16 L48 33 Z" fill="#d49e35" stroke="#6b440e" strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="17" y="34" width="30" height="5" rx="2.5" fill="#9b3333" />
          <circle cx="32" cy="11" r="2.6" fill="#9b3333" />
          <circle cx="19" cy="14" r="2.2" fill="#9b3333" />
          <circle cx="45" cy="14" r="2.2" fill="#9b3333" />
        </g>
      )}
    </svg>
  );
}

/* ==========================================================================
   DARK-FOLKLORE SILHOUETTE & ENGRAVED GOLD TAROT ART FOR EXPLODING CATS
   ========================================================================== */
const EC_ART_PATHS = {
  BACK: '/cards/ec/back.jpg',
  BOMB: '/cards/ec/bomb.jpg',
  DEFUSE: '/cards/ec/defuse.jpg',
  NOPE: '/cards/ec/nope.jpg',
  ATTACK: '/cards/ec/attack.jpg',
  SKIP: '/cards/ec/skip.jpg',
  REVERSE: '/cards/ec/reverse.jpg',
  SEE_FUTURE: '/cards/ec/see-future.jpg',
  SHUFFLE: '/cards/ec/shuffle.jpg',
  DRAW_BOTTOM: '/cards/ec/draw-bottom.jpg',
  FAVOR: '/cards/ec/favor.jpg',
  CAT_BARISTA: '/cards/ec/cat-barista.jpg',
  CAT_CROISSANT: '/cards/ec/cat-croissant.jpg',
  CAT_WIZARD: '/cards/ec/cat-wizard.jpg',
  CAT_NAP: '/cards/ec/cat-nap.jpg',
  CAT_MATCHA: '/cards/ec/cat-matcha.jpg',
};

export function ExplodingCatCardArt({ type }) {
  const src = EC_ART_PATHS[type] || EC_ART_PATHS.BACK;
  if (type === 'BACK') {
    return (
      <img
        src={src}
        alt="Exploding Cats deck back"
        className="ec-deck-back-img"
        draggable={false}
      />
    );
  }

  return (
    <img
      src={src}
      alt={type}
      className="ec-tarot-img"
      draggable={false}
      loading="eager"
    />
  );
}
