import React from 'react';

export const PLAYER_LOGOS = [
  { id: 'cat', label: 'Cat' },
  { id: 'crown', label: 'Crown' },
  { id: 'coffee', label: 'Coffee Cup' },
  { id: 'fox', label: 'Fox' },
  { id: 'owl', label: 'Owl' },
  { id: 'moon', label: 'Moon' },
  { id: 'mask', label: 'Mask' },
  { id: 'key', label: 'Key' },
  { id: 'die', label: 'Die' },
  { id: 'spade', label: 'Spade' },
  { id: 'leaf', label: 'Matcha' },
  { id: 'compass', label: 'Compass' },
];

export function PlayerLogoIcon({ logoId, size = 20, className = '' }) {
  const props = {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    className: `player-logo-svg ${className}`.trim(),
    'aria-hidden': 'true',
  };

  switch (logoId) {
    case 'cat':
      return (
        <svg {...props}>
          <path
            d="M5 10 L4 4 L9.5 7.5 C11 7 13 7 14.5 7.5 L20 4 L19 10 C20.2 11.4 20.5 13 20 15 C19.2 18 16 20 12 20 C8 20 4.8 18 4 15 C3.5 13 3.8 11.4 5 10 Z"
            fill="currentColor"
          />
          <circle cx="9.2" cy="12.8" r="1.35" fill="#1e120a" />
          <circle cx="14.8" cy="12.8" r="1.35" fill="#1e120a" />
          <path d="M10.8 15.4 L12 16.5 L13.2 15.4" fill="none" stroke="#1e120a" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'crown':
      return (
        <svg {...props}>
          <path
            d="M3.5 17.5 L5 8 L9.5 12 L12 6.5 L14.5 12 L19 8 L20.5 17.5 Z"
            fill="currentColor"
            strokeLinejoin="round"
          />
          <rect x="4.5" y="18.8" width="15" height="2.2" rx="1.1" fill="currentColor" />
          <circle cx="12" cy="4.6" r="1.4" fill="currentColor" />
        </svg>
      );

    case 'coffee':
      return (
        <svg {...props}>
          <path
            d="M4.5 9.5 H16.5 V14.5 C16.5 17.6 14 19.8 10.5 19.8 C7 19.8 4.5 17.6 4.5 14.5 Z"
            fill="currentColor"
          />
          <path
            d="M16.5 11 H18.5 C19.9 11 20.8 12 20.8 13.3 C20.8 14.6 19.9 15.6 18.5 15.6 H16.3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path d="M8.5 7 C8 5.6 9.4 4.8 8.7 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M12.5 7 C12 5.6 13.4 4.8 12.7 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'fox':
      return (
        <svg {...props}>
          <path d="M4.5 4.5 L10 9 L12 8.2 L14 9 L19.5 4.5 L18.5 13.5 L12 20.5 L5.5 13.5 Z" fill="currentColor" />
          <path d="M5.5 13.5 L12 16.2 L18.5 13.5 L12 20.5 Z" fill="#1e120a" fillOpacity="0.22" />
          <circle cx="9.2" cy="12.5" r="1.2" fill="#1e120a" />
          <circle cx="14.8" cy="12.5" r="1.2" fill="#1e120a" />
          <circle cx="12" cy="18.2" r="1.3" fill="#1e120a" />
        </svg>
      );

    case 'owl':
      return (
        <svg {...props}>
          <path
            d="M6 5 L8.5 7.5 C9.6 7 10.8 6.8 12 6.8 C13.2 6.8 14.4 7 15.5 7.5 L18 5 L18.5 13 C18.5 17.5 15.6 20.5 12 20.5 C8.4 20.5 5.5 17.5 5.5 13 Z"
            fill="currentColor"
          />
          <circle cx="9.3" cy="12" r="2.1" fill="#1e120a" />
          <circle cx="14.7" cy="12" r="2.1" fill="#1e120a" />
          <circle cx="9.3" cy="12" r="0.85" fill="currentColor" />
          <circle cx="14.7" cy="12" r="0.85" fill="currentColor" />
          <path d="M10.9 14.6 L12 16.4 L13.1 14.6 Z" fill="#1e120a" />
        </svg>
      );

    case 'moon':
      return (
        <svg {...props}>
          <path
            d="M15.8 16.2 C11.4 16.2 7.8 12.6 7.8 8.2 C7.8 6.5 8.3 4.9 9.2 3.6 C5.6 4.7 3.2 8.1 3.2 12 C3.2 16.8 7.1 20.6 11.9 20.6 C15.6 20.6 18.8 18.2 20 14.9 C18.8 15.7 17.4 16.2 15.8 16.2 Z"
            fill="currentColor"
          />
          <path d="M17.5 4.2 L18.4 6.6 L20.8 7.5 L18.4 8.4 L17.5 10.8 L16.6 8.4 L14.2 7.5 L16.6 6.6 Z" fill="currentColor" />
        </svg>
      );

    case 'mask':
      return (
        <svg {...props}>
          <path
            d="M3 8.5 C6 6.8 9.2 7.2 12 9 C14.8 7.2 18 6.8 21 8.5 L20.2 13.8 C19.5 16.8 16.8 18.5 14.2 17.5 L12 15.5 L9.8 17.5 C7.2 18.5 4.5 16.8 3.8 13.8 Z"
            fill="currentColor"
          />
          <ellipse cx="8.2" cy="12.2" rx="2.1" ry="1.25" fill="#1e120a" />
          <ellipse cx="15.8" cy="12.2" rx="2.1" ry="1.25" fill="#1e120a" />
        </svg>
      );

    case 'key':
      return (
        <svg {...props}>
          <circle cx="8.5" cy="9.5" r="4.6" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <path
            d="M12.2 12.5 L20 19.5 M16.5 16.4 L19.2 13.8 M18.8 18.4 L21 16.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'die':
      return (
        <svg {...props}>
          <rect x="4" y="4" width="16" height="16" rx="3.5" fill="currentColor" />
          <circle cx="8.5" cy="8.5" r="1.45" fill="#1e120a" />
          <circle cx="15.5" cy="8.5" r="1.45" fill="#1e120a" />
          <circle cx="12" cy="12" r="1.45" fill="#1e120a" />
          <circle cx="8.5" cy="15.5" r="1.45" fill="#1e120a" />
          <circle cx="15.5" cy="15.5" r="1.45" fill="#1e120a" />
        </svg>
      );

    case 'spade':
      return (
        <svg {...props}>
          <path
            d="M12 3.2 C12 3.2 19.5 9.8 19.5 14 C19.5 16.8 17.2 18.4 14.8 17.6 C13.7 17.2 13 16.5 12.6 15.8 C12.9 18 14 19.6 15.5 20.6 H8.5 C10 19.6 11.1 18 11.4 15.8 C11 16.5 10.3 17.2 9.2 17.6 C6.8 18.4 4.5 16.8 4.5 14 C4.5 9.8 12 3.2 12 3.2 Z"
            fill="currentColor"
          />
        </svg>
      );

    case 'leaf':
      return (
        <svg {...props}>
          <path
            d="M19.5 4.5 C11.5 4.8 5.8 9.2 5.2 16.5 C5.1 17.8 5.4 18.8 5.4 18.8 C5.4 18.8 12.6 19.2 16.8 15 C19.8 12 19.8 7.5 19.5 4.5 Z"
            fill="currentColor"
          />
          <path d="M5 19.2 L14.5 9.8" fill="none" stroke="#1e120a" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'compass':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 3.8 L14.2 9.8 L20.2 12 L14.2 14.2 L12 20.2 L9.8 14.2 L3.8 12 L9.8 9.8 Z" fill="currentColor" />
          <circle cx="12" cy="12" r="1.6" fill="#1e120a" />
        </svg>
      );

    default:
      return null;
  }
}

export function PlayerAvatar({ name = '', avatar = '', fallback = 'P', className = '', iconSize = 21 }) {
  const hasLogo = Boolean(avatar && PLAYER_LOGOS.some((l) => l.id === avatar));
  const initial = (String(name || '').trim()[0] || fallback).toUpperCase();
  return (
    <div className={`seat-avatar ${className}`.trim()}>
      {hasLogo ? <PlayerLogoIcon logoId={avatar} size={iconSize} /> : initial}
    </div>
  );
}

export function AvatarPicker({ value, onChange, previewName = '' }) {
  const activeMeta = PLAYER_LOGOS.find((l) => l.id === value);
  const initialPreview = (String(previewName || '').trim()[0] || 'A').toUpperCase();

  return (
    <div className="field-group">
      <div className="avatar-picker-head">
        <span className="field-label">Logo (optional)</span>
        <span className="muted-tiny">{activeMeta ? activeMeta.label : 'Initial letter'}</span>
      </div>
      <div className="avatar-picker-grid" role="radiogroup" aria-label="Choose an optional player logo">
        <button
          type="button"
          role="radio"
          aria-checked={!value}
          className={`avatar-pick-btn ${!value ? 'is-selected' : ''}`}
          onClick={() => onChange('')}
          title="Use initial letter (default)"
        >
          <span className="avatar-pick-initial">{initialPreview}</span>
        </button>

        {PLAYER_LOGOS.map((logo) => {
          const selected = value === logo.id;
          return (
            <button
              key={logo.id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`avatar-pick-btn ${selected ? 'is-selected' : ''}`}
              onClick={() => onChange(selected ? '' : logo.id)}
              title={logo.label}
              aria-label={logo.label}
            >
              <PlayerLogoIcon logoId={logo.id} size={19} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
