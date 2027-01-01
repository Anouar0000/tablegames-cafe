import React, { useState } from 'react';
import {
  Layers,
  Box,
  Sparkles,
  FolderOpen,
  Plus,
  Eye,
  EyeOff,
  Trash2,
  Copy,
  RefreshCw,
  Wand2,
  KeyRound,
  Download,
  Columns2,
  Search,
} from 'lucide-react';
import { ASSET_CATEGORIES } from '../data/palettes';
import { AI_PRESETS } from '../data/aiPresets';

export default function InspectorPanel({
  activeTab,
  setActiveTab,
  // Layers
  layers,
  activeLayerId,
  setActiveLayerId,
  onAddLayer,
  onToggleLayerVisibility,
  onChangeLayerOpacity,
  onDeleteLayer,
  onClearActiveLayer,
  // Current asset meta
  currentAsset,
  title,
  category,
  setCategory,
  tagsText,
  setTagsText,
  blenderNotes,
  setBlenderNotes,
  aiPrompt,
  setAiPrompt,
  onCopyPath,
  onOpenFolder,
  onDownloadPng,
  onDeleteCurrentAsset,
  // AI Enhance
  hasGeminiKey,
  geminiModel,
  onSaveApiSettings,
  onRunInAppEnhance,
  enhancing,
  onCopyAntigravityPrompt,
  onRefreshAssets,
  onOpenCompare,
  onUseRenderAsGuide,
  // Library
  assets,
  onSelectAsset,
}) {
  const [showKeyForm, setShowKeyForm] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelInput, setModelInput] = useState(geminiModel || 'gemini-2.5-flash-image');
  const [searchQuery, setSearchQuery] = useState('');
  const [catFilter, setCatFilter] = useState('All');

  const filteredAssets = assets.filter((a) => {
    const matchesCat = catFilter === 'All' || a.category === catFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQ =
      !q ||
      a.title.toLowerCase().includes(q) ||
      (a.tags || []).some((t) => t.toLowerCase().includes(q));
    return matchesCat && matchesQ;
  });

  const activeLayer = layers.find((l) => l.id === activeLayerId);

  return (
    <aside className="inspector">
      <div className="inspector-tabs">
        <button
          type="button"
          className={`inspector-tab ${activeTab === 'layers' ? 'active' : ''}`}
          onClick={() => setActiveTab('layers')}
        >
          <Layers size={15} />
          <span>Layers</span>
        </button>
        <button
          type="button"
          className={`inspector-tab ${activeTab === 'blender' ? 'active' : ''}`}
          onClick={() => setActiveTab('blender')}
        >
          <Box size={15} />
          <span>Blender</span>
        </button>
        <button
          type="button"
          className={`inspector-tab ${activeTab === 'ai' ? 'active' : ''}`}
          onClick={() => setActiveTab('ai')}
        >
          <Sparkles size={15} />
          <span>AI Ref</span>
        </button>
        <button
          type="button"
          className={`inspector-tab ${activeTab === 'library' ? 'active' : ''}`}
          onClick={() => setActiveTab('library')}
        >
          <FolderOpen size={15} />
          <span>Vault ({assets.length})</span>
        </button>
      </div>

      <div className="inspector-body">
        {/* LAYERS TAB */}
        {activeTab === 'layers' && (
          <>
            <div className="section-label">
              <span>Sketch Layers</span>
              <button type="button" className="btn btn-sm" onClick={onAddLayer}>
                <Plus size={13} /> Add Layer
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {[...layers].reverse().map((layer) => (
                <div
                  key={layer.id}
                  className={`layer-item ${layer.id === activeLayerId ? 'active' : ''}`}
                  onClick={() => setActiveLayerId(layer.id)}
                >
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    style={{ width: 26, height: 26 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLayerVisibility(layer.id);
                    }}
                    title={layer.visible ? 'Hide layer' : 'Show layer'}
                  >
                    {layer.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                  </button>
                  <span className="layer-name">{layer.name}</span>
                  <span style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                    {Math.round(layer.opacity * 100)}%
                  </span>
                  {layers.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      style={{ width: 24, height: 24 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteLayer(layer.id);
                      }}
                      title="Delete layer"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {activeLayer && (
              <div className="info-card">
                <div className="section-label">Active: {activeLayer.name}</div>
                <div className="slider-row">
                  <div className="slider-header">
                    <span>Layer Opacity</span>
                    <code>{Math.round(activeLayer.opacity * 100)}%</code>
                  </div>
                  <input
                    type="range"
                    min="0.05"
                    max="1"
                    step="0.05"
                    value={activeLayer.opacity}
                    onChange={(e) =>
                      onChangeLayerOpacity(activeLayer.id, Number(e.target.value))
                    }
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={onClearActiveLayer}
                >
                  Clear Active Layer
                </button>
              </div>
            )}
          </>
        )}

        {/* BLENDER & METADATA TAB */}
        {activeTab === 'blender' && (
          <>
            <div className="dock-section">
              <div className="section-label">Asset Category</div>
              <select
                className="select-input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {ASSET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="dock-section">
              <div className="section-label">Tags (comma separated)</div>
              <input
                type="text"
                className="text-input"
                placeholder="orb, sword, stylized, boss..."
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
              />
            </div>

            <div className="dock-section">
              <div className="section-label">Blender Modeling Notes</div>
              <textarea
                className="textarea-input"
                placeholder="Dimensions, poly budget, materials, silhouette notes for Blender..."
                value={blenderNotes}
                onChange={(e) => setBlenderNotes(e.target.value)}
              />
            </div>

            <div className="info-card">
              <div className="section-label">Blender Reference Files</div>
              {currentAsset ? (
                <>
                  <div className="path-box">{currentAsset.sketchPath}</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onCopyPath(currentAsset.sketchPath)}
                    >
                      <Copy size={13} /> Copy Path
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-brass"
                      onClick={() => onOpenFolder(currentAsset.id)}
                    >
                      <FolderOpen size={13} /> Open Folder
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={onDownloadPng}
                    >
                      <Download size={13} /> PNG
                    </button>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)', lineHeight: 1.45 }}>
                    In Blender: press <code>Shift + A</code> → <b>Image → Reference</b> and
                    paste this path, or drag straight from the opened folder.
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  Click <b>Save Sketch</b> in the top bar first to create your local asset
                  folder for Blender & Antigravity.
                </div>
              )}
            </div>

            {currentAsset && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => onDeleteCurrentAsset(currentAsset.id)}
              >
                <Trash2 size={13} /> Delete "{title}" from Vault
              </button>
            )}
          </>
        )}

        {/* AI ENHANCE TAB */}
        {activeTab === 'ai' && (
          <>
            <div className="dock-section">
              <div className="section-label">Blender Style Presets</div>
              <div className="preset-grid">
                {AI_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`preset-pill ${aiPrompt === p.prompt ? 'active' : ''}`}
                    onClick={() => setAiPrompt(p.prompt)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="dock-section">
              <div className="section-label">Enhancement Prompt</div>
              <textarea
                className="textarea-input"
                style={{ minHeight: 96 }}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Describe how AI should enhance this sketch into a Blender reference..."
              />
            </div>

            {/* Option 1: Antigravity Zero-Setup Handoff */}
            <div className="info-card">
              <div className="section-label">
                <span>1. Enhance via Antigravity</span>
                <span className="badge badge-sage">Zero Setup</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                Copies a prompt with your exact <code>sketch.png</code> path. Paste it in
                Antigravity chat — when I save the render into your asset folder, hit
                Refresh!
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ flex: 1 }}
                  onClick={onCopyAntigravityPrompt}
                >
                  <Copy size={13} /> Copy Prompt for Antigravity
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-icon"
                  onClick={onRefreshAssets}
                  title="Refresh vault to detect new AI renders"
                >
                  <RefreshCw size={13} />
                </button>
              </div>
            </div>

            {/* Option 2: In-App Gemini API */}
            <div className="info-card">
              <div className="section-label">
                <span>2. In-App Gemini API</span>
                <span className={`badge ${hasGeminiKey ? 'badge-sage' : ''}`}>
                  {hasGeminiKey ? 'Key Saved' : 'Optional'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-brass btn-sm"
                  style={{ flex: 1 }}
                  disabled={enhancing || !currentAsset}
                  onClick={onRunInAppEnhance}
                >
                  <Wand2 size={13} />
                  {enhancing ? 'Enhancing...' : 'Enhance in App'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-icon"
                  onClick={() => setShowKeyForm((v) => !v)}
                  title="Configure Gemini API key"
                >
                  <KeyRound size={13} />
                </button>
              </div>

              {showKeyForm && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                  <input
                    type="password"
                    className="text-input"
                    placeholder="Paste Gemini API key (stored locally)"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                  />
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Model (e.g. gemini-2.5-flash-image)"
                    value={modelInput}
                    onChange={(e) => setModelInput(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={async () => {
                      await onSaveApiSettings({
                        geminiApiKey: apiKeyInput,
                        geminiModel: modelInput,
                      });
                      setApiKeyInput('');
                      setShowKeyForm(false);
                    }}
                  >
                    Save Local API Settings
                  </button>
                </div>
              )}
            </div>

            {/* Enhanced Renders List */}
            <div className="dock-section">
              <div className="section-label">
                <span>AI Renders ({currentAsset?.enhanced?.length || 0})</span>
                {currentAsset?.enhanced?.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onOpenCompare(currentAsset.enhanced[0])}
                  >
                    <Columns2 size={12} /> Compare
                  </button>
                )}
              </div>

              {currentAsset?.enhanced?.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {currentAsset.enhanced.map((item) => (
                    <div
                      key={item.fileName}
                      className="info-card"
                      style={{ padding: 6, gap: 5 }}
                    >
                      <img
                        src={`${item.url}?t=${Date.now()}`}
                        alt={item.fileName}
                        style={{
                          width: '100%',
                          aspectRatio: 1,
                          objectFit: 'contain',
                          borderRadius: 4,
                          background: 'var(--bg-paper)',
                          cursor: 'pointer',
                        }}
                        onClick={() => onOpenCompare(item)}
                        title="Click to compare side-by-side with your sketch"
                      />
                      <span
                        style={{
                          fontSize: 10,
                          color: 'var(--ink-muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.fileName}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ fontSize: 10.5, padding: '3px 6px' }}
                        onClick={() => onUseRenderAsGuide(item)}
                        title="Load this render onto your canvas as a low-opacity tracing reference"
                      >
                        Use as Trace Ref
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                  No AI renders yet. Save your sketch and use Antigravity or Gemini API above.
                </div>
              )}
            </div>
          </>
        )}

        {/* VAULT LIBRARY TAB */}
        {activeTab === 'library' && (
          <>
            <div style={{ display: 'flex', gap: 6 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search
                  size={13}
                  style={{
                    position: 'absolute',
                    left: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--ink-muted)',
                  }}
                />
                <input
                  type="text"
                  className="text-input"
                  style={{ paddingLeft: 26 }}
                  placeholder="Search assets..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="btn btn-icon"
                onClick={onRefreshAssets}
                title="Refresh vault"
              >
                <RefreshCw size={14} />
              </button>
            </div>

            <select
              className="select-input"
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
            >
              <option value="All">All Categories</option>
              {ASSET_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="asset-list">
              {filteredAssets.length === 0 ? (
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--ink-muted)',
                    textAlign: 'center',
                    padding: '24px 8px',
                  }}
                >
                  No saved sketches yet. Draw something and click <b>Save Sketch</b>!
                </div>
              ) : (
                filteredAssets.map((a) => (
                  <div
                    key={a.id}
                    className={`asset-card ${currentAsset?.id === a.id ? 'active' : ''}`}
                    onClick={() => onSelectAsset(a.id)}
                  >
                    {a.sketchUrl ? (
                      <img
                        className="asset-thumb"
                        src={`${a.sketchUrl}?t=${encodeURIComponent(a.updatedAt || '')}`}
                        alt={a.title}
                      />
                    ) : (
                      <div className="asset-thumb" />
                    )}
                    <div className="asset-meta">
                      <div className="asset-card-title">{a.title}</div>
                      <div className="asset-card-sub">
                        <span className="badge">{a.category}</span>
                        {a.enhanced?.length > 0 && (
                          <span className="badge badge-brass">
                            {a.enhanced.length} AI
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
