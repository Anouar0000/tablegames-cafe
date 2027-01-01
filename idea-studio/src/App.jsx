import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Feather,
  Compass,
  BookOpen,
  Music,
  Save,
  FilePlus2,
  Undo2,
  Redo2,
  Grid,
  ZoomIn,
  ZoomOut,
  Columns2,
  PenTool,
  Check,
  Copy,
  FolderOpen,
} from 'lucide-react';
import ToolDock from './components/ToolDock';
import DrawingCanvas from './components/DrawingCanvas';
import InspectorPanel from './components/InspectorPanel';
import ComingSoonView from './components/ComingSoonView';
import NotesTasksView from './components/NotesTasksView';
import { AI_PRESETS } from './data/aiPresets';
import {
  deleteAsset,
  enhanceAssetWithAI,
  fetchAssetDetail,
  fetchAssets,
  fetchSettings,
  openAssetFolder,
  saveAsset,
  saveSettings,
} from './api/vaultApi';

function createDefaultLayers() {
  return [
    { id: 'layer-color', name: 'Base Color', visible: true, opacity: 1 },
    { id: 'layer-ink', name: 'Sketch / Ink', visible: true, opacity: 1 },
  ];
}

export default function App() {
  const canvasRef = useRef(null);

  // Navigation
  const [navTab, setNavTab] = useState('studio'); // studio | references | notes | audio
  const [inspectorTab, setInspectorTab] = useState('ai'); // layers | blender | ai | library
  const [compareRender, setCompareRender] = useState(null);

  // Drawing tool state
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState('#231b15');
  const [brushSize, setBrushSize] = useState(6);
  const [brushOpacity, setBrushOpacity] = useState(1);
  const [mouseSensitivity, setMouseSensitivity] = useState(0.6);
  const [stabilizer, setStabilizer] = useState(12);
  const [symmetryX, setSymmetryX] = useState(false);
  const [paletteName, setPaletteName] = useState('Sketchbook Ink');

  // Canvas view & trace guide
  const [paperBg, setPaperBg] = useState('parchment'); // parchment | white | transparent
  const [showGrid, setShowGrid] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef(null);
  const [guideId, setGuideId] = useState('none');
  const [guideOpacity, setGuideOpacity] = useState(0.28);
  const [customGuideUrl, setCustomGuideUrl] = useState(null);

  // Layers
  const [layers, setLayers] = useState(createDefaultLayers);
  const [activeLayerId, setActiveLayerId] = useState('layer-ink');
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });

  // Asset vault state
  const [assets, setAssets] = useState([]);
  const [currentAsset, setCurrentAsset] = useState(null);
  const [title, setTitle] = useState('Untitled Asset');
  const [category, setCategory] = useState('Prop');
  const [tagsText, setTagsText] = useState('');
  const [blenderNotes, setBlenderNotes] = useState('');
  const [aiPrompt, setAiPrompt] = useState(AI_PRESETS[0].prompt);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // AI settings
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash-image');
  const [enhancing, setEnhancing] = useState(false);

  // Toast
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const refreshAssets = useCallback(
    async (silent = false) => {
      try {
        const data = await fetchAssets();
        setAssets(data.assets || []);
        if (currentAsset) {
          const updated = (data.assets || []).find((a) => a.id === currentAsset.id);
          if (updated) setCurrentAsset(updated);
        }
        if (!silent) showToast('Vault refreshed');
      } catch (err) {
        if (!silent) showToast(err.message);
      }
    },
    [currentAsset, showToast]
  );

  // Auto-refresh vault when returning to this browser tab (picks up Antigravity renders automatically)
  useEffect(() => {
    const onFocus = () => {
      refreshAssets(true);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshAssets]);

  // Initial load
  useEffect(() => {
    (async () => {
      try {
        const [assetsRes, settingsRes] = await Promise.all([
          fetchAssets(),
          fetchSettings(),
        ]);
        setAssets(assetsRes.assets || []);
        setHasGeminiKey(Boolean(settingsRes.hasGeminiKey));
        if (settingsRes.geminiModel) setGeminiModel(settingsRes.geminiModel);
      } catch {
        showToast('Vault server not reachable yet — start with npm run dev');
      }
    })();
  }, [showToast]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (
        e.target.tagName === 'INPUT' ||
        e.target.tagName === 'TEXTAREA' ||
        e.target.tagName === 'SELECT'
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) canvasRef.current?.redo();
        else canvasRef.current?.undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        canvasRef.current?.redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      } else if (e.key.toLowerCase() === 'b') {
        setTool('pen');
      } else if (e.key.toLowerCase() === 'e') {
        setTool('eraser');
      } else if (e.key.toLowerCase() === 'g') {
        setTool('fill');
      } else if (e.key.toLowerCase() === 'i') {
        setTool('eyedropper');
      } else if (e.key === '[') {
        setBrushSize((s) => Math.max(1, s - 2));
      } else if (e.key === ']') {
        setBrushSize((s) => Math.min(72, s + 2));
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        setZoom((z) => Math.min(3, +(z + 0.15).toFixed(2)));
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setZoom((z) => Math.max(0.4, +(z - 0.15).toFixed(2)));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
        setPan({ x: 0, y: 0 });
      } else if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
        setIsPanning(false);
        panStartRef.current = null;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  const handleSave = async () => {
    if (!canvasRef.current) return null;
    setSaving(true);
    try {
      const sketchDataUrl = canvasRef.current.exportFlattened(paperBg);
      const exportedLayers = canvasRef.current.exportLayers();
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await saveAsset({
        id: currentAsset?.id,
        title,
        category,
        tags,
        blenderNotes,
        aiPrompt,
        sketchDataUrl,
        layers: exportedLayers,
      });

      setCurrentAsset(res.asset);
      setDirty(false);
      await refreshAssets(true);
      showToast(`Saved "${res.asset.title}" to vault/assets/${res.asset.id}`);
      return res.asset;
    } catch (err) {
      showToast(err.message);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleNewSketch = () => {
    if (dirty && !window.confirm('Start a new sketch? Unsaved strokes will be cleared.')) {
      return;
    }
    const freshLayers = createDefaultLayers();
    setLayers(freshLayers);
    setActiveLayerId('layer-ink');
    setCurrentAsset(null);
    setTitle('Untitled Asset');
    setCategory('Prop');
    setTagsText('');
    setBlenderNotes('');
    setAiPrompt(AI_PRESETS[0].prompt);
    setCompareRender(null);
    setDirty(false);
    setTimeout(() => canvasRef.current?.clearAllLayers(), 20);
    showToast('New blank sketchbook page ready');
  };

  const handleSelectAsset = async (id) => {
    try {
      const { asset, layers: savedLayers } = await fetchAssetDetail(id);
      setCurrentAsset(asset);
      setTitle(asset.title);
      setCategory(asset.category || 'Prop');
      setTagsText((asset.tags || []).join(', '));
      setBlenderNotes(asset.blenderNotes || '');
      setAiPrompt(asset.aiPrompt || AI_PRESETS[0].prompt);
      setCompareRender(null);
      setDirty(false);

      if (Array.isArray(savedLayers) && savedLayers.length > 0) {
        const metaLayers = savedLayers.map(({ id: lid, name, visible, opacity }) => ({
          id: lid,
          name,
          visible,
          opacity,
        }));
        setLayers(metaLayers);
        setActiveLayerId(metaLayers[metaLayers.length - 1].id);
        canvasRef.current?.loadFromData(savedLayers, asset.sketchUrl);
      } else {
        const fresh = createDefaultLayers();
        setLayers(fresh);
        setActiveLayerId('layer-ink');
        canvasRef.current?.loadFromData(null, asset.sketchUrl);
      }
      showToast(`Loaded "${asset.title}"`);
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleDeleteCurrentAsset = async (id) => {
    if (!window.confirm(`Delete "${title}" permanently from vault/assets?`)) return;
    try {
      await deleteAsset(id);
      handleNewSketch();
      await refreshAssets(true);
      showToast('Asset deleted from vault');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleCopyPath = async (filePath) => {
    try {
      await navigator.clipboard.writeText(filePath);
      showToast('Copied file path for Blender!');
    } catch {
      showToast(filePath);
    }
  };

  const handleOpenFolder = async (id) => {
    try {
      await openAssetFolder(id);
      showToast('Opened asset folder in Explorer');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.exportFlattened(paperBg);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(currentAsset?.id || title || 'sketch').replace(/\s+/g, '-')}.png`;
    a.click();
  };

  const handleCopyAntigravityPrompt = async () => {
    let asset = currentAsset;
    if (!asset || dirty) {
      asset = await handleSave();
      if (!asset) return;
    }

    const promptText = [
      `Please enhance my game asset sketch "${asset.title}" (${asset.category}) for Blender reference:`,
      `- Source sketch: ${asset.sketchPath}`,
      `- Save enhanced image into: ${asset.folderPath}\\enhanced.png`,
      `- Style instructions: ${aiPrompt}`,
      blenderNotes ? `- Blender notes: ${blenderNotes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(promptText);
      showToast('Copied Antigravity prompt! Paste it in chat.');
    } catch {
      showToast('Saved! Ask Antigravity to enhance ' + asset.sketchPath);
    }
  };

  const handleRunInAppEnhance = async () => {
    let asset = currentAsset;
    if (!asset || dirty) {
      asset = await handleSave();
      if (!asset) return;
    }
    setEnhancing(true);
    try {
      const res = await enhanceAssetWithAI(asset.id, { prompt: aiPrompt });
      setCurrentAsset(res.asset);
      await refreshAssets(true);
      if (res.asset.enhanced?.[0]) {
        setCompareRender(res.asset.enhanced[0]);
      }
      showToast(`Enhanced render saved: ${res.fileName}`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setEnhancing(false);
    }
  };

  const handleSaveApiSettings = async (payload) => {
    try {
      const res = await saveSettings(payload);
      setHasGeminiKey(Boolean(res.hasGeminiKey));
      setGeminiModel(res.geminiModel);
      showToast('Local Gemini API settings saved');
    } catch (err) {
      showToast(err.message);
    }
  };

  // Layer actions
  const handleAddLayer = () => {
    const id = `layer-${Date.now()}`;
    const next = { id, name: `Layer ${layers.length + 1}`, visible: true, opacity: 1 };
    setLayers((prev) => [...prev, next]);
    setActiveLayerId(id);
    setDirty(true);
  };

  const handleToggleLayerVisibility = (id) => {
    setLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l))
    );
    setDirty(true);
  };

  const handleChangeLayerOpacity = (id, opacity) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, opacity } : l)));
    setDirty(true);
  };

  const handleDeleteLayer = (id) => {
    if (layers.length <= 1) return;
    setLayers((prev) => {
      const next = prev.filter((l) => l.id !== id);
      if (activeLayerId === id) setActiveLayerId(next[next.length - 1].id);
      return next;
    });
    setDirty(true);
  };

  const handleUploadCustomGuide = (file) => {
    const reader = new FileReader();
    reader.onload = () => {
      setCustomGuideUrl(reader.result);
      showToast('Loaded reference image underlay');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="studio-shell">
      {/* Top Sketchbook Header */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Feather size={17} />
          </div>
          <span className="brand-title">Idea Studio</span>
        </div>

        <nav className="nav-tabs">
          <button
            type="button"
            className={`nav-tab ${navTab === 'studio' ? 'active' : ''}`}
            onClick={() => setNavTab('studio')}
          >
            <PenTool size={14} />
            Sketch Studio
          </button>
          <button
            type="button"
            className={`nav-tab ${navTab === 'references' ? 'active' : ''}`}
            onClick={() => setNavTab('references')}
          >
            <Compass size={14} />
            Reference Hub
            <span className="pill-soon">Soon</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${navTab === 'notes' ? 'active' : ''}`}
            onClick={() => setNavTab('notes')}
          >
            <BookOpen size={14} />
            Notes & Tasks
          </button>
          <button
            type="button"
            className={`nav-tab ${navTab === 'audio' ? 'active' : ''}`}
            onClick={() => setNavTab('audio')}
          >
            <Music size={14} />
            Audio Vault
            <span className="pill-soon">Ph 3</span>
          </button>
        </nav>

        <div className="topbar-actions">
          {navTab === 'studio' && (
            <>
              <input
                type="text"
                className="asset-title-input"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setDirty(true);
                }}
                placeholder="Asset name..."
              />
              <button type="button" className="btn" onClick={handleNewSketch}>
                <FilePlus2 size={14} />
                New
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSave}
                disabled={saving}
              >
                <Save size={14} />
                {saving ? 'Saving...' : dirty ? 'Save Sketch *' : 'Save Sketch'}
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content */}
      {navTab === 'notes' ? (
        <NotesTasksView
          assets={assets}
          onOpenAssetInStudio={(assetId) => {
            setNavTab('studio');
            handleSelectAsset(assetId);
          }}
          showToast={showToast}
        />
      ) : navTab !== 'studio' ? (
        <ComingSoonView tab={navTab} onBack={() => setNavTab('studio')} />
      ) : (
        <div className="workspace">
          {/* Left Tool Dock */}
          <ToolDock
            tool={tool}
            setTool={setTool}
            color={color}
            setColor={setColor}
            brushSize={brushSize}
            setBrushSize={setBrushSize}
            brushOpacity={brushOpacity}
            setBrushOpacity={setBrushOpacity}
            mouseSensitivity={mouseSensitivity}
            setMouseSensitivity={setMouseSensitivity}
            stabilizer={stabilizer}
            setStabilizer={setStabilizer}
            symmetryX={symmetryX}
            setSymmetryX={setSymmetryX}
            paletteName={paletteName}
            setPaletteName={setPaletteName}
            guideId={guideId}
            setGuideId={setGuideId}
            guideOpacity={guideOpacity}
            setGuideOpacity={setGuideOpacity}
            customGuideUrl={customGuideUrl}
            onUploadCustomGuide={handleUploadCustomGuide}
            onClearCustomGuide={() => setCustomGuideUrl(null)}
          />

          {/* Center Canvas Stage */}
          <main className="canvas-stage">
            <div className="canvas-toolbar">
              <div className="toolbar-group">
                <button
                  type="button"
                  className="btn btn-sm btn-icon"
                  disabled={!historyState.canUndo}
                  onClick={() => canvasRef.current?.undo()}
                  title="Undo (Ctrl+Z)"
                >
                  <Undo2 size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-icon"
                  disabled={!historyState.canRedo}
                  onClick={() => canvasRef.current?.redo()}
                  title="Redo (Ctrl+Y)"
                >
                  <Redo2 size={14} />
                </button>
                <div className="toolbar-divider" />
                <button
                  type="button"
                  className={`btn btn-sm ${showGrid ? 'btn-sage' : ''}`}
                  onClick={() => setShowGrid((v) => !v)}
                  title="Toggle sketch grid"
                >
                  <Grid size={13} /> Grid
                </button>
                <select
                  className="select-input"
                  style={{ width: 'auto', padding: '4px 8px', fontSize: 11.5 }}
                  value={paperBg}
                  onChange={(e) => setPaperBg(e.target.value)}
                  title="Paper export background"
                >
                  <option value="parchment">Warm Parchment</option>
                  <option value="white">Clean White</option>
                  <option value="transparent">Transparent PNG (Blender)</option>
                </select>
              </div>

              <div className="toolbar-group">
                {currentAsset?.enhanced?.length > 0 && (
                  <button
                    type="button"
                    className={`btn btn-sm ${compareRender ? 'btn-brass' : ''}`}
                    onClick={() =>
                      setCompareRender((prev) =>
                        prev ? null : currentAsset.enhanced[0]
                      )
                    }
                  >
                    <Columns2 size={13} />
                    {compareRender ? 'Back to Canvas' : 'Compare AI Ref'}
                  </button>
                )}
                <div className="toolbar-divider" />
                <button
                  type="button"
                  className="btn btn-sm btn-icon"
                  onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.15).toFixed(2)))}
                  title="Zoom out (-)"
                >
                  <ZoomOut size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    minWidth: 46,
                    padding: '3px 6px',
                  }}
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  title="Click or press 0 to reset zoom & center"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-icon"
                  onClick={() => setZoom((z) => Math.min(3, +(z + 0.15).toFixed(2)))}
                  title="Zoom in (+)"
                >
                  <ZoomIn size={14} />
                </button>
              </div>
            </div>

            <div
              className="canvas-viewport"
              style={{
                overflow: 'hidden',
                cursor: isPanning ? 'grabbing' : spacePressed ? 'grab' : 'default',
              }}
              onWheel={(e) => {
                if (compareRender) return;
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.12 : -0.12;
                setZoom((z) => Math.min(3, Math.max(0.4, +(z + delta).toFixed(2))));
              }}
              onMouseDown={(e) => {
                // Middle mouse button OR Space + Left Click pans the canvas
                if (e.button === 1 || (spacePressed && e.button === 0)) {
                  e.preventDefault();
                  setIsPanning(true);
                  panStartRef.current = {
                    x: e.clientX - pan.x,
                    y: e.clientY - pan.y,
                  };
                }
              }}
              onMouseMove={(e) => {
                if (!isPanning || !panStartRef.current) return;
                setPan({
                  x: e.clientX - panStartRef.current.x,
                  y: e.clientY - panStartRef.current.y,
                });
              }}
              onMouseUp={() => {
                if (isPanning) {
                  setIsPanning(false);
                  panStartRef.current = null;
                }
              }}
              onMouseLeave={() => {
                if (isPanning) {
                  setIsPanning(false);
                  panStartRef.current = null;
                }
              }}
            >
              {compareRender && currentAsset ? (
                <div className="compare-stage">
                  <div className="compare-card">
                    <div className="section-label">
                      <span>Your Sketch</span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => handleCopyPath(currentAsset.sketchPath)}
                      >
                        <Copy size={12} /> Copy Path
                      </button>
                    </div>
                    <img
                      src={`${currentAsset.sketchUrl}?t=${Date.now()}`}
                      alt="Your sketch"
                    />
                  </div>
                  <div className="compare-card">
                    <div className="section-label">
                      <span>AI Render: {compareRender.fileName}</span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => handleCopyPath(compareRender.filePath)}
                        >
                          <Copy size={12} /> Copy Path
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-brass"
                          onClick={() => handleOpenFolder(currentAsset.id)}
                        >
                          <FolderOpen size={12} /> Folder
                        </button>
                      </div>
                    </div>
                    <img
                      src={`${compareRender.url}?t=${Date.now()}`}
                      alt="AI enhanced render"
                    />
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px)`,
                    pointerEvents: spacePressed || isPanning ? 'none' : 'auto',
                  }}
                >
                  <DrawingCanvas
                    ref={canvasRef}
                    tool={tool}
                    color={color}
                    brushSize={brushSize}
                    brushOpacity={brushOpacity}
                    mouseSensitivity={mouseSensitivity}
                    stabilizer={stabilizer}
                    symmetryX={symmetryX}
                    paperBg={paperBg}
                    showGrid={showGrid}
                    zoom={zoom}
                    layers={layers}
                    activeLayerId={activeLayerId}
                    guideId={guideId}
                    guideOpacity={guideOpacity}
                    customGuideUrl={customGuideUrl}
                    onPickColor={(hex) => {
                      setColor(hex);
                      setTool('pen');
                      showToast(`Picked ${hex.toUpperCase()}`);
                    }}
                    onDirty={() => setDirty(true)}
                    onHistoryChange={setHistoryState}
                  />
                </div>
              )}
            </div>
          </main>

          {/* Right Inspector */}
          <InspectorPanel
            activeTab={inspectorTab}
            setActiveTab={setInspectorTab}
            layers={layers}
            activeLayerId={activeLayerId}
            setActiveLayerId={setActiveLayerId}
            onAddLayer={handleAddLayer}
            onToggleLayerVisibility={handleToggleLayerVisibility}
            onChangeLayerOpacity={handleChangeLayerOpacity}
            onDeleteLayer={handleDeleteLayer}
            onClearActiveLayer={() => canvasRef.current?.clearActiveLayer()}
            currentAsset={currentAsset}
            title={title}
            category={category}
            setCategory={(v) => {
              setCategory(v);
              setDirty(true);
            }}
            tagsText={tagsText}
            setTagsText={(v) => {
              setTagsText(v);
              setDirty(true);
            }}
            blenderNotes={blenderNotes}
            setBlenderNotes={(v) => {
              setBlenderNotes(v);
              setDirty(true);
            }}
            aiPrompt={aiPrompt}
            setAiPrompt={setAiPrompt}
            onCopyPath={handleCopyPath}
            onOpenFolder={handleOpenFolder}
            onDownloadPng={handleDownloadPng}
            onDeleteCurrentAsset={handleDeleteCurrentAsset}
            hasGeminiKey={hasGeminiKey}
            geminiModel={geminiModel}
            onSaveApiSettings={handleSaveApiSettings}
            onRunInAppEnhance={handleRunInAppEnhance}
            enhancing={enhancing}
            onCopyAntigravityPrompt={handleCopyAntigravityPrompt}
            onRefreshAssets={() => refreshAssets(false)}
            onOpenCompare={(item) => setCompareRender(item)}
            onUseRenderAsGuide={(item) => {
              setCustomGuideUrl(`${item.url}?t=${Date.now()}`);
              setCompareRender(null);
              showToast(`Loaded ${item.fileName} as Trace Reference`);
            }}
            assets={assets}
            onSelectAsset={handleSelectAsset}
          />
        </div>
      )}

      {toast && (
        <div className="toast">
          <Check size={14} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
