import React, { useEffect, useRef, useState } from 'react';

const PALETTE_STORAGE_KEY = 'tablegames_custom_palette_v2';

export const THEME_PRESETS = [
  {
    id: 'classic',
    name: '☕ Classic',
    mode: 'dark',
    bg: '#d9cab0',
    surface: '#3d2b1f',
    header: '#3d2b1f',
    accent: '#fff5f5',
  },
  {
    id: 'sage',
    name: '🌿 Sage & Emerald',
    mode: 'light',
    bg: '#c6d4c3',
    surface: '#e4ece1',
    header: '#253d31',
    accent: '#9b3333',
  },
  {
    id: 'matcha',
    name: '🍵 Deep Matcha',
    mode: 'light',
    bg: '#b4c6b0',
    surface: '#d7e2d3',
    header: '#1d3328',
    accent: '#8f3030',
  },
  {
    id: 'latte',
    name: '☕ Warm Latte',
    mode: 'light',
    bg: '#cbbba6',
    surface: '#e6dccd',
    header: '#2e2118',
    accent: '#9b3333',
  },
  {
    id: 'oak',
    name: '🪵 Light Oak',
    mode: 'light',
    bg: '#d9cab0',
    surface: '#eee2cc',
    header: '#3d2b1f',
    accent: '#9b3333',
  },
  {
    id: 'slate',
    name: '🌊 Misty Slate',
    mode: 'light',
    bg: '#bfd0ce',
    surface: '#dde8e6',
    header: '#1d3534',
    accent: '#9b3333',
  },
  {
    id: 'night',
    name: '🌙 Night Café',
    mode: 'dark',
    bg: '#17120e',
    surface: '#231b15',
    header: '#1b140f',
    accent: '#c94c4c',
  },
];

function hexToRgb(hex) {
  const clean = String(hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [200, 210, 198];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r, g, b) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

function shiftHex(hex, amount) {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r + amount, g + amount, b + amount);
}

function isDarkHex(hex) {
  const [r, g, b] = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.48;
}

export function loadSavedPalette() {
  try {
    const raw = localStorage.getItem(PALETTE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.bg && parsed.surface && parsed.header && parsed.accent) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return THEME_PRESETS[0];
}

export function applyPaletteToDocument(palette) {
  const root = document.documentElement;
  const darkSurface = palette.mode === 'dark' || isDarkHex(palette.surface);
  const darkBg = isDarkHex(palette.bg);
  const darkAccent = isDarkHex(palette.accent);
  root.dataset.theme = darkSurface ? 'dark' : 'light';

  const schemeValue = darkSurface ? 'only dark' : 'only light';
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  if (metaScheme) metaScheme.setAttribute('content', schemeValue);
  const metaSupported = document.querySelector('meta[name="supported-color-schemes"]');
  if (metaSupported) metaSupported.setAttribute('content', schemeValue);

  const bgLight = shiftHex(palette.bg, darkBg ? 14 : 16);
  const bgDeep = shiftHex(palette.bg, darkBg ? -10 : -14);
  const surfRaised = shiftHex(palette.surface, darkSurface ? 12 : 12);
  const surfSoft = shiftHex(palette.surface, darkSurface ? -10 : -12);
  const borderCol = shiftHex(palette.surface, darkSurface ? 44 : -46);
  const borderSoft = shiftHex(palette.surface, darkSurface ? 28 : -28);
  const headerBot = shiftHex(palette.header, -16);
  const feltTop = shiftHex(palette.header, 8);
  const feltBot = shiftHex(palette.header, -14);

  root.style.setProperty('--bg', palette.bg);
  root.style.setProperty(
    '--bg-glow',
    `radial-gradient(circle at 50% 0%, ${bgLight} 0%, ${bgDeep} 100%)`
  );
  root.style.setProperty('--bg-ink', darkBg ? '#f5ebd8' : '#2b1e14');
  root.style.setProperty('--bg-muted', darkBg ? '#c2ae92' : '#574331');
  root.style.setProperty('--surface', palette.surface);
  root.style.setProperty('--surface-raised', surfRaised);
  root.style.setProperty('--surface-soft', surfSoft);
  root.style.setProperty('--border', borderCol);
  root.style.setProperty('--border-soft', borderSoft);
  root.style.setProperty('--header-top', palette.header);
  root.style.setProperty('--header-bot', headerBot);
  root.style.setProperty('--felt-top', feltTop);
  root.style.setProperty('--felt-bot', feltBot);
  root.style.setProperty('--accent', palette.accent);
  root.style.setProperty(
    '--accent-hover',
    shiftHex(palette.accent, darkAccent ? 16 : -14)
  );
  root.style.setProperty('--crimson', palette.accent);
  root.style.setProperty('--on-accent', darkAccent ? '#fdf2dc' : '#2a1b12');

  try {
    localStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(palette));
  } catch {
    // ignore storage errors
  }
}

export function ThemeMenu({ palette, onChange }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const updateField = (key, val) => {
    const next = {
      ...palette,
      id: 'custom',
      name: 'Custom',
      [key]: val,
    };
    next.mode = isDarkHex(next.surface) ? 'dark' : 'light';
    onChange(next);
  };

  const handleCopyHex = async () => {
    const summary = `bg: ${palette.bg}, cards: ${palette.surface}, header/felt: ${palette.header}, accent: ${palette.accent}`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="theme-menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`theme-toggle-btn ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        title="Customize café colors & theme"
        aria-label="Open color & theme menu"
      >
        🎨
      </button>

      {open && (
        <div className="theme-popover" role="dialog" aria-label="Color and theme picker">
          <div className="theme-pop-head">
            <span>🎨 Café Colors</span>
            <button
              type="button"
              className="ec-menu-x"
              onClick={() => setOpen(false)}
              aria-label="Close color menu"
            >
              ✕
            </button>
          </div>

          <div className="theme-preset-grid">
            {THEME_PRESETS.map((p) => {
              const active = palette.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`theme-preset-btn ${active ? 'is-active' : ''}`}
                  onClick={() => onChange(p)}
                >
                  <span className="theme-swatches" aria-hidden="true">
                    <span style={{ background: p.bg }} />
                    <span style={{ background: p.surface }} />
                    <span style={{ background: p.header }} />
                  </span>
                  <span className="theme-preset-name">{p.name}</span>
                </button>
              );
            })}
          </div>

          <div className="theme-custom-section">
            <div className="theme-custom-title">Custom Colors (Live)</div>
            <div className="theme-picker-rows">
              <label className="theme-picker-row">
                <span>Background</span>
                <div className="theme-picker-right">
                  <code>{palette.bg}</code>
                  <input
                    type="color"
                    value={palette.bg}
                    onChange={(e) => updateField('bg', e.target.value)}
                  />
                </div>
              </label>

              <label className="theme-picker-row">
                <span>Cards</span>
                <div className="theme-picker-right">
                  <code>{palette.surface}</code>
                  <input
                    type="color"
                    value={palette.surface}
                    onChange={(e) => updateField('surface', e.target.value)}
                  />
                </div>
              </label>

              <label className="theme-picker-row">
                <span>Header &amp; Felt</span>
                <div className="theme-picker-right">
                  <code>{palette.header}</code>
                  <input
                    type="color"
                    value={palette.header}
                    onChange={(e) => updateField('header', e.target.value)}
                  />
                </div>
              </label>

              <label className="theme-picker-row">
                <span>Accent</span>
                <div className="theme-picker-right">
                  <code>{palette.accent}</code>
                  <input
                    type="color"
                    value={palette.accent}
                    onChange={(e) => updateField('accent', e.target.value)}
                  />
                </div>
              </label>
            </div>
          </div>

          <div className="theme-pop-footer">
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyHex}>
              {copied ? 'Copied Hex!' : 'Copy Hex'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onChange(THEME_PRESETS[0])}
            >
              Reset
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
