import React, { useRef } from 'react';
import {
  Pencil,
  Sparkles,
  Eraser,
  Minus,
  Square,
  Circle,
  PaintBucket,
  Pipette,
  FlipHorizontal2,
  ImagePlus,
  X,
} from 'lucide-react';
import { PALETTES } from '../data/palettes';
import { STARTER_GUIDES } from '../data/starterGuides';

const TOOLS = [
  { id: 'pen', label: 'Ink', icon: Pencil },
  { id: 'airbrush', label: 'Shade', icon: Sparkles },
  { id: 'eraser', label: 'Erase', icon: Eraser },
  { id: 'fill', label: 'Fill', icon: PaintBucket },
  { id: 'line', label: 'Line', icon: Minus },
  { id: 'rect', label: 'Box', icon: Square },
  { id: 'circle', label: 'Oval', icon: Circle },
  { id: 'eyedropper', label: 'Pick', icon: Pipette },
];

export default function ToolDock({
  tool,
  setTool,
  color,
  setColor,
  brushSize,
  setBrushSize,
  brushOpacity,
  setBrushOpacity,
  mouseSensitivity,
  setMouseSensitivity,
  stabilizer,
  setStabilizer,
  symmetryX,
  setSymmetryX,
  paletteName,
  setPaletteName,
  guideId,
  setGuideId,
  guideOpacity,
  setGuideOpacity,
  customGuideUrl,
  onUploadCustomGuide,
  onClearCustomGuide,
}) {
  const fileInputRef = useRef(null);
  const swatches = PALETTES[paletteName] || PALETTES['Sketchbook Ink'];

  return (
    <aside className="tool-dock">
      {/* Drawing Tools */}
      <div className="dock-section">
        <div className="section-label">
          <span>Tools</span>
          <span style={{ fontWeight: 400, textTransform: 'none' }}>B / E / G / I</span>
        </div>
        <div className="tool-grid">
          {TOOLS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                className={`tool-btn ${tool === t.id ? 'active' : ''}`}
                onClick={() => setTool(t.id)}
                title={t.label}
              >
                <Icon size={16} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mouse Helpers */}
      <div className="dock-section">
        <div className="section-label">Mouse Helpers</div>
        <button
          type="button"
          className={`toggle-chip ${symmetryX ? 'active' : ''}`}
          onClick={() => setSymmetryX((v) => !v)}
          title="Mirror strokes horizontally across center (great for characters & weapons)"
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <FlipHorizontal2 size={15} />
            Mirror Symmetry (X)
          </span>
          <span style={{ fontSize: 10.5 }}>{symmetryX ? 'ON' : 'OFF'}</span>
        </button>

        <div className="slider-row">
          <div className="slider-header">
            <span>Size</span>
            <code>{brushSize}px</code>
          </div>
          <input
            type="range"
            min="1"
            max="72"
            value={brushSize}
            onChange={(e) => setBrushSize(Number(e.target.value))}
          />
        </div>

        <div className="slider-row">
          <div className="slider-header">
            <span>Opacity</span>
            <code>{Math.round(brushOpacity * 100)}%</code>
          </div>
          <input
            type="range"
            min="0.08"
            max="1"
            step="0.02"
            value={brushOpacity}
            onChange={(e) => setBrushOpacity(Number(e.target.value))}
          />
        </div>

        <div className="slider-row">
          <div className="slider-header">
            <span>Mouse Speed</span>
            <code>{Math.round(mouseSensitivity * 100)}%</code>
          </div>
          <input
            type="range"
            min="0.25"
            max="1"
            step="0.05"
            value={mouseSensitivity}
            onChange={(e) => setMouseSensitivity(Number(e.target.value))}
            title="Lower this to slow down brush movement for steadier mouse control"
          />
        </div>

        <div className="slider-row">
          <div className="slider-header">
            <span>Pull-String Stabilizer</span>
            <code>{stabilizer}px</code>
          </div>
          <input
            type="range"
            min="0"
            max="40"
            step="2"
            value={stabilizer}
            onChange={(e) => setStabilizer(Number(e.target.value))}
            title="Pulls the brush on a smooth string to remove mouse jitter"
          />
        </div>
      </div>

      {/* Colors */}
      <div className="dock-section">
        <div className="section-label">
          <span>Ink & Color</span>
        </div>
        <div className="color-current-row">
          <input
            type="color"
            className="color-well"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            title="Pick custom color"
          />
          <input
            type="text"
            className="color-hex"
            value={color.toUpperCase()}
            onChange={(e) => {
              const val = e.target.value;
              if (/^#[0-9a-fA-F]{0,6}$/.test(val)) setColor(val);
            }}
          />
        </div>

        <select
          className="select-input"
          value={paletteName}
          onChange={(e) => setPaletteName(e.target.value)}
        >
          {Object.keys(PALETTES).map((name) => (
            <option key={name} value={name}>
              Palette: {name}
            </option>
          ))}
        </select>

        <div className="swatch-grid">
          {swatches.map((hex) => (
            <button
              key={hex}
              type="button"
              className={`swatch ${color.toLowerCase() === hex.toLowerCase() ? 'active' : ''}`}
              style={{ backgroundColor: hex }}
              onClick={() => setColor(hex)}
              title={hex}
            />
          ))}
        </div>
      </div>

      {/* Trace / Reference Underlay (preview hook for future Reference Hub) */}
      <div className="dock-section">
        <div className="section-label">
          <span>Trace Reference</span>
        </div>
        <select
          className="select-input"
          value={customGuideUrl ? 'custom' : guideId}
          onChange={(e) => {
            if (e.target.value === 'custom') return;
            onClearCustomGuide();
            setGuideId(e.target.value);
          }}
        >
          {STARTER_GUIDES.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
          {customGuideUrl && <option value="custom">Custom Uploaded Ref</option>}
        </select>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className="btn btn-sm"
            style={{ flex: 1 }}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus size={13} />
            Upload Ref Image
          </button>
          {customGuideUrl && (
            <button
              type="button"
              className="btn btn-sm btn-icon"
              onClick={onClearCustomGuide}
              title="Clear custom reference"
            >
              <X size={13} />
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadCustomGuide(file);
              e.target.value = '';
            }}
          />
        </div>

        {(guideId !== 'none' || customGuideUrl) && (
          <div className="slider-row">
            <div className="slider-header">
              <span>Guide Opacity</span>
              <code>{Math.round(guideOpacity * 100)}%</code>
            </div>
            <input
              type="range"
              min="0.08"
              max="0.75"
              step="0.05"
              value={guideOpacity}
              onChange={(e) => setGuideOpacity(Number(e.target.value))}
            />
          </div>
        )}
      </div>
    </aside>
  );
}
