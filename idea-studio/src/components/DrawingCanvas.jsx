import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { STARTER_GUIDES } from '../data/starterGuides';

export const CANVAS_SIZE = 800;

function hexToRgba(hex) {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
    255,
  ];
}

function rgbaToHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

// Fast scanline flood fill with tolerance to avoid white halos around anti-aliased ink
function floodFill(ctx, startX, startY, fillHex, tolerance = 36) {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const x0 = Math.floor(startX);
  const y0 = Math.floor(startY);
  if (x0 < 0 || x0 >= width || y0 < 0 || y0 >= height) return;

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const startIdx = (y0 * width + x0) * 4;
  const sr = data[startIdx];
  const sg = data[startIdx + 1];
  const sb = data[startIdx + 2];
  const sa = data[startIdx + 3];

  const [fr, fg, fb, fa] = hexToRgba(fillHex);
  if (
    Math.abs(sr - fr) < 4 &&
    Math.abs(sg - fg) < 4 &&
    Math.abs(sb - fb) < 4 &&
    Math.abs(sa - fa) < 4
  ) {
    return;
  }

  const visited = new Uint8Array(width * height);
  const stack = [[x0, y0]];

  const matches = (idx) =>
    Math.abs(data[idx] - sr) <= tolerance &&
    Math.abs(data[idx + 1] - sg) <= tolerance &&
    Math.abs(data[idx + 2] - sb) <= tolerance &&
    Math.abs(data[idx + 3] - sa) <= tolerance;

  while (stack.length) {
    const [x, y] = stack.pop();
    const pos = y * width + x;
    if (visited[pos]) continue;
    const idx = pos * 4;
    if (!matches(idx)) continue;

    visited[pos] = 1;
    data[idx] = fr;
    data[idx + 1] = fg;
    data[idx + 2] = fb;
    data[idx + 3] = fa;

    if (x > 0) stack.push([x - 1, y]);
    if (x < width - 1) stack.push([x + 1, y]);
    if (y > 0) stack.push([x, y - 1]);
    if (y < height - 1) stack.push([x, y + 1]);
  }

  ctx.putImageData(imgData, 0, 0);
}

function drawShape(ctx, tool, p1, p2, shiftKey) {
  let x2 = p2.x;
  let y2 = p2.y;
  if (shiftKey) {
    const dx = x2 - p1.x;
    const dy = y2 - p1.y;
    if (tool === 'line') {
      const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      const len = Math.hypot(dx, dy);
      x2 = p1.x + Math.cos(angle) * len;
      y2 = p1.y + Math.sin(angle) * len;
    } else {
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      x2 = p1.x + Math.sign(dx || 1) * side;
      y2 = p1.y + Math.sign(dy || 1) * side;
    }
  }

  ctx.beginPath();
  if (tool === 'line') {
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  } else if (tool === 'rect') {
    ctx.strokeRect(p1.x, p1.y, x2 - p1.x, y2 - p1.y);
  } else if (tool === 'circle') {
    const cx = (p1.x + x2) / 2;
    const cy = (p1.y + y2) / 2;
    const rx = Math.abs(x2 - p1.x) / 2;
    const ry = Math.abs(y2 - p1.y) / 2;
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

const DrawingCanvas = forwardRef(function DrawingCanvas(
  {
    tool,
    color,
    brushSize,
    brushOpacity,
    mouseSensitivity = 0.65,
    stabilizer = 12,
    symmetryX,
    paperBg,
    showGrid,
    zoom,
    layers,
    activeLayerId,
    guideId,
    guideOpacity,
    customGuideUrl,
    onPickColor,
    onDirty,
    onHistoryChange,
  },
  ref
) {
  const layerCanvasRefs = useRef({});
  const previewCanvasRef = useRef(null);
  const drawingRef = useRef({
    active: false,
    points: [],
    start: null,
    prevRaw: null,
    scaledPt: null,
    brushPt: null,
  });

  // Undo / redo history per layer snapshot
  const historyRef = useRef([]);
  const historyIdxRef = useRef(-1);
  const [cursorPos, setCursorPos] = useState(null);
  const [tetherPos, setTetherPos] = useState(null);

  const guideSvgUrl = useMemo(() => {
    if (customGuideUrl) return customGuideUrl;
    const found = STARTER_GUIDES.find((g) => g.id === guideId);
    if (!found?.svg) return null;
    return `data:image/svg+xml;utf8,${encodeURIComponent(found.svg)}`;
  }, [guideId, customGuideUrl]);

  const notifyHistory = () => {
    onHistoryChange?.({
      canUndo: historyIdxRef.current > 0,
      canRedo: historyIdxRef.current < historyRef.current.length - 1,
    });
  };

  const captureSnapshot = () => {
    const snap = {};
    for (const l of layers) {
      const c = layerCanvasRefs.current[l.id];
      if (c) snap[l.id] = c.toDataURL('image/png');
    }
    const nextHistory = historyRef.current.slice(0, historyIdxRef.current + 1);
    nextHistory.push(snap);
    if (nextHistory.length > 30) nextHistory.shift();
    historyRef.current = nextHistory;
    historyIdxRef.current = nextHistory.length - 1;
    notifyHistory();
  };

  const restoreSnapshot = (snap) => {
    if (!snap) return;
    Object.entries(snap).forEach(([layerId, dataUrl]) => {
      const c = layerCanvasRefs.current[layerId];
      if (!c) return;
      const ctx = c.getContext('2d');
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        ctx.drawImage(img, 0, 0);
      };
      img.src = dataUrl;
    });
  };

  // Capture initial blank snapshot once layers mount
  useEffect(() => {
    if (historyRef.current.length === 0 && layers.length > 0) {
      const timer = setTimeout(() => captureSnapshot(), 40);
      return () => clearTimeout(timer);
    }
  }, [layers]);

  useImperativeHandle(ref, () => ({
    undo() {
      if (historyIdxRef.current <= 0) return;
      historyIdxRef.current -= 1;
      restoreSnapshot(historyRef.current[historyIdxRef.current]);
      notifyHistory();
      onDirty?.();
    },
    redo() {
      if (historyIdxRef.current >= historyRef.current.length - 1) return;
      historyIdxRef.current += 1;
      restoreSnapshot(historyRef.current[historyIdxRef.current]);
      notifyHistory();
      onDirty?.();
    },
    clearActiveLayer() {
      const c = layerCanvasRefs.current[activeLayerId];
      if (!c) return;
      c.getContext('2d').clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      captureSnapshot();
      onDirty?.();
    },
    clearAllLayers() {
      for (const l of layers) {
        const c = layerCanvasRefs.current[l.id];
        if (c) c.getContext('2d').clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      }
      historyRef.current = [];
      historyIdxRef.current = -1;
      setTimeout(() => captureSnapshot(), 30);
    },
    exportFlattened(bgMode = paperBg) {
      const out = document.createElement('canvas');
      out.width = CANVAS_SIZE;
      out.height = CANVAS_SIZE;
      const ctx = out.getContext('2d');

      if (bgMode === 'parchment') {
        ctx.fillStyle = '#fbf7ee';
        ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      } else if (bgMode === 'white') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      }

      for (const l of layers) {
        if (!l.visible) continue;
        const c = layerCanvasRefs.current[l.id];
        if (!c) continue;
        ctx.save();
        ctx.globalAlpha = l.opacity;
        ctx.drawImage(c, 0, 0);
        ctx.restore();
      }
      return out.toDataURL('image/png');
    },
    exportLayers() {
      return layers.map((l) => ({
        ...l,
        dataUrl: layerCanvasRefs.current[l.id]?.toDataURL('image/png') || null,
      }));
    },
    loadFromData(savedLayers, fallbackSketchUrl) {
      historyRef.current = [];
      historyIdxRef.current = -1;

      const drawInto = (layerId, url) =>
        new Promise((resolve) => {
          const c = layerCanvasRefs.current[layerId];
          if (!c || !url) return resolve();
          const ctx = c.getContext('2d');
          ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            ctx.drawImage(img, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        });

      setTimeout(async () => {
        if (Array.isArray(savedLayers) && savedLayers.length > 0) {
          await Promise.all(savedLayers.map((l) => drawInto(l.id, l.dataUrl)));
        } else if (fallbackSketchUrl && layers[0]) {
          await drawInto(layers[0].id, fallbackSketchUrl);
        }
        captureSnapshot();
      }, 60);
    },
  }));

  const getPoint = (e) => {
    const preview = previewCanvasRef.current;
    const rect = preview.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_SIZE,
    };
  };

  const applyStrokeStyle = (ctx) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize;
    ctx.globalAlpha = brushOpacity;

    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.shadowBlur = 0;
    } else if (tool === 'airbrush') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = Math.max(8, brushSize * 0.9);
      ctx.globalAlpha = brushOpacity * 0.45;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = color;
      ctx.shadowBlur = 0;
    }
  };

  const drawSegment = (ctx, from, mid, to) => {
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(mid.x, mid.y, to.x, to.y);
    ctx.stroke();

    if (symmetryX) {
      ctx.beginPath();
      ctx.moveTo(CANVAS_SIZE - from.x, from.y);
      ctx.quadraticCurveTo(CANVAS_SIZE - mid.x, mid.y, CANVAS_SIZE - to.x, to.y);
      ctx.stroke();
    }
  };

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPoint(e);

    // Eyedropper samples composited visible layers
    if (tool === 'eyedropper') {
      const tmp = document.createElement('canvas');
      tmp.width = CANVAS_SIZE;
      tmp.height = CANVAS_SIZE;
      const tctx = tmp.getContext('2d');
      if (paperBg === 'parchment') {
        tctx.fillStyle = '#fbf7ee';
        tctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      } else if (paperBg === 'white') {
        tctx.fillStyle = '#ffffff';
        tctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      }
      for (const l of layers) {
        if (!l.visible) continue;
        const c = layerCanvasRefs.current[l.id];
        if (c) {
          tctx.globalAlpha = l.opacity;
          tctx.drawImage(c, 0, 0);
        }
      }
      const px = tctx.getImageData(Math.floor(pt.x), Math.floor(pt.y), 1, 1).data;
      onPickColor?.(rgbaToHex(px[0], px[1], px[2]));
      return;
    }

    const activeCanvas = layerCanvasRefs.current[activeLayerId];
    if (!activeCanvas) return;
    const ctx = activeCanvas.getContext('2d');

    if (tool === 'fill') {
      floodFill(ctx, pt.x, pt.y, color);
      if (symmetryX) {
        floodFill(ctx, CANVAS_SIZE - pt.x, pt.y, color);
      }
      captureSnapshot();
      onDirty?.();
      return;
    }

    drawingRef.current = {
      active: true,
      points: [pt],
      start: pt,
      prevRaw: pt,
      scaledPt: pt,
      brushPt: pt,
    };
    setCursorPos(pt);
    setTetherPos(null);

    if (tool === 'pen' || tool === 'airbrush' || tool === 'eraser') {
      ctx.save();
      applyStrokeStyle(ctx);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(0.5, brushSize / 2), 0, Math.PI * 2);
      if (tool === 'eraser') {
        ctx.fillStyle = 'rgba(0,0,0,1)';
      } else {
        ctx.fillStyle = color;
      }
      ctx.fill();
      if (symmetryX) {
        ctx.beginPath();
        ctx.arc(CANVAS_SIZE - pt.x, pt.y, Math.max(0.5, brushSize / 2), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  };

  const handlePointerMove = (e) => {
    const pt = getPoint(e);

    if (!drawingRef.current.active) {
      setCursorPos(pt);
      setTetherPos(null);
      return;
    }

    // Shape live preview
    if (tool === 'line' || tool === 'rect' || tool === 'circle') {
      setCursorPos(pt);
      const pctx = previewCanvasRef.current.getContext('2d');
      pctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      pctx.save();
      applyStrokeStyle(pctx);
      drawShape(pctx, tool, drawingRef.current.start, pt, e.shiftKey);
      if (symmetryX) {
        drawShape(
          pctx,
          tool,
          { x: CANVAS_SIZE - drawingRef.current.start.x, y: drawingRef.current.start.y },
          { x: CANVAS_SIZE - pt.x, y: pt.y },
          e.shiftKey
        );
      }
      pctx.restore();
      return;
    }

    // 1. Apply mouse speed / sensitivity dampening only for drawing pens (eraser stays instant 1:1)
    const isDrawingPen = tool === 'pen' || tool === 'airbrush';
    const effectiveSpeed = isDrawingPen ? mouseSensitivity : 1;
    const effectiveStabilizer = isDrawingPen ? stabilizer : 0;

    const prevRaw = drawingRef.current.prevRaw || pt;
    const prevScaled = drawingRef.current.scaledPt || pt;
    const nextScaled = isDrawingPen
      ? {
          x: Math.max(0, Math.min(CANVAS_SIZE, prevScaled.x + (pt.x - prevRaw.x) * effectiveSpeed)),
          y: Math.max(0, Math.min(CANVAS_SIZE, prevScaled.y + (pt.y - prevRaw.y) * effectiveSpeed)),
        }
      : pt;
    drawingRef.current.prevRaw = pt;
    drawingRef.current.scaledPt = nextScaled;

    // 2. Apply pull-string stabilizer (lazy brush) only for pens
    const prevBrush = drawingRef.current.brushPt || nextScaled;
    let nextBrush = nextScaled;
    if (effectiveStabilizer > 0) {
      const dx = nextScaled.x - prevBrush.x;
      const dy = nextScaled.y - prevBrush.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= effectiveStabilizer) {
        setCursorPos(prevBrush);
        setTetherPos(nextScaled);
        return;
      }
      const pull = (dist - effectiveStabilizer) / dist;
      nextBrush = {
        x: prevBrush.x + dx * pull,
        y: prevBrush.y + dy * pull,
      };
    }

    drawingRef.current.brushPt = nextBrush;
    setCursorPos(nextBrush);
    setTetherPos(effectiveStabilizer > 0 ? nextScaled : null);
    drawingRef.current.points.push(nextBrush);

    const pts = drawingRef.current.points;
    if (pts.length < 3) return;

    const activeCanvas = layerCanvasRefs.current[activeLayerId];
    if (!activeCanvas) return;
    const ctx = activeCanvas.getContext('2d');

    const p0 = pts[pts.length - 3];
    const p1 = pts[pts.length - 2];
    const p2 = pts[pts.length - 1];
    const mid1 = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    const mid2 = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };

    ctx.save();
    applyStrokeStyle(ctx);
    drawSegment(ctx, mid1, p1, mid2);
    ctx.restore();
  };

  const handlePointerUp = (e) => {
    if (!drawingRef.current.active) return;
    const pt = getPoint(e);
    setTetherPos(null);

    if (tool === 'line' || tool === 'rect' || tool === 'circle') {
      const pctx = previewCanvasRef.current.getContext('2d');
      pctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

      const activeCanvas = layerCanvasRefs.current[activeLayerId];
      if (activeCanvas) {
        const ctx = activeCanvas.getContext('2d');
        ctx.save();
        applyStrokeStyle(ctx);
        drawShape(ctx, tool, drawingRef.current.start, pt, e.shiftKey);
        if (symmetryX) {
          drawShape(
            ctx,
            tool,
            { x: CANVAS_SIZE - drawingRef.current.start.x, y: drawingRef.current.start.y },
            { x: CANVAS_SIZE - pt.x, y: pt.y },
            e.shiftKey
          );
        }
        ctx.restore();
      }
    }

    drawingRef.current.active = false;
    drawingRef.current.points = [];
    captureSnapshot();
    onDirty?.();
  };

  const displaySize = Math.round(620 * zoom);
  const bgClass =
    paperBg === 'white'
      ? 'paper-bg-white'
      : paperBg === 'transparent'
      ? 'paper-bg-transparent'
      : 'paper-bg-parchment';

  return (
    <div
      className={`paper-frame ${bgClass}`}
      style={{
        width: displaySize,
        height: displaySize,
        cursor:
          tool === 'eyedropper'
            ? 'crosshair'
            : tool === 'fill'
            ? 'cell'
            : 'crosshair',
      }}
      onPointerLeave={() => setCursorPos(null)}
    >
      {/* Optional subtle sketch grid */}
      {showGrid && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            backgroundImage:
              'linear-gradient(to right, rgba(140, 123, 105, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(140, 123, 105, 0.14) 1px, transparent 1px)',
            backgroundSize: `${displaySize / 16}px ${displaySize / 16}px`,
          }}
        />
      )}

      {/* Trace / Reference Underlay (non-exported) */}
      {guideSvgUrl && (
        <img
          src={guideSvgUrl}
          alt="Trace guide"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            opacity: guideOpacity,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Drawing Layers */}
      {layers.map((layer) => (
        <canvas
          key={layer.id}
          ref={(el) => {
            if (el) layerCanvasRefs.current[layer.id] = el;
          }}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            opacity: layer.visible ? layer.opacity : 0,
            pointerEvents: 'none',
          }}
        />
      ))}

      {/* Symmetry Center Axis Guide */}
      {symmetryX && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: '50%',
            width: 0,
            borderLeft: '1.5px dashed rgba(184, 83, 50, 0.55)',
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Pull-string stabilizer tether */}
      {cursorPos && tetherPos && (tool === 'pen' || tool === 'airbrush' || tool === 'eraser') && (
        <svg
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
          }}
        >
          <line
            x1={(cursorPos.x / CANVAS_SIZE) * displaySize}
            y1={(cursorPos.y / CANVAS_SIZE) * displaySize}
            x2={(tetherPos.x / CANVAS_SIZE) * displaySize}
            y2={(tetherPos.y / CANVAS_SIZE) * displaySize}
            stroke="rgba(184, 83, 50, 0.55)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
        </svg>
      )}

      {/* Brush ring cursor preview */}
      {cursorPos && (tool === 'pen' || tool === 'airbrush' || tool === 'eraser') && (
        <div
          style={{
            position: 'absolute',
            left: (cursorPos.x / CANVAS_SIZE) * displaySize,
            top: (cursorPos.y / CANVAS_SIZE) * displaySize,
            width: Math.max(4, (brushSize / CANVAS_SIZE) * displaySize),
            height: Math.max(4, (brushSize / CANVAS_SIZE) * displaySize),
            transform: 'translate(-50%, -50%)',
            borderRadius: '50%',
            border: '1.5px solid rgba(45, 35, 26, 0.65)',
            boxShadow: '0 0 0 1px rgba(255, 253, 248, 0.8)',
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Interactive top overlay canvas for shape preview + pointer events */}
      <canvas
        ref={previewCanvasRef}
        width={CANVAS_SIZE}
        height={CANVAS_SIZE}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />
    </div>
  );
});

export default DrawingCanvas;
