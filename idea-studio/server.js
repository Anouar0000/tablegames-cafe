import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3456;
const VAULT_DIR = path.join(__dirname, 'vault');
const ASSETS_DIR = path.join(VAULT_DIR, 'assets');
const NOTES_DIR = path.join(VAULT_DIR, 'notes');
const TASKS_DIR = path.join(VAULT_DIR, 'tasks');
const AUDIO_DIR = path.join(VAULT_DIR, 'audio');
const SETTINGS_FILE = path.join(VAULT_DIR, '.local-settings.json');
const TASKS_FILE = path.join(TASKS_DIR, 'tasks.json');
const NOTE_CATEGORIES = ['story', 'mechanics', 'world', 'art', 'general'];

// Ensure vault directories exist
for (const dir of [VAULT_DIR, ASSETS_DIR, NOTES_DIR, TASKS_DIR, AUDIO_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}
for (const cat of NOTE_CATEGORIES) {
  fs.mkdirSync(path.join(NOTES_DIR, cat), { recursive: true });
}
if (!fs.existsSync(TASKS_FILE)) {
  fs.writeFileSync(TASKS_FILE, JSON.stringify([], null, 2));
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Serve vault files with no-cache so AI-enhanced updates appear immediately
app.use(
  '/vault-files',
  express.static(VAULT_DIR, {
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'no-store');
    },
  })
);

function slugify(text) {
  return (
    String(text || 'untitled-asset')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'untitled-asset'
  );
}

function safeId(id) {
  return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');
}

function readSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    }
  } catch {
    // ignore malformed settings
  }
  return { geminiApiKey: '', geminiModel: 'gemini-2.5-flash-image' };
}

function readAsset(id) {
  const folder = path.join(ASSETS_DIR, id);
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) return null;

  const metaPath = path.join(folder, 'meta.json');
  let meta = {
    id,
    title: id.replace(/-/g, ' '),
    category: 'Prop',
    tags: [],
    blenderNotes: '',
    aiPrompt: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (fs.existsSync(metaPath)) {
    try {
      meta = { ...meta, ...JSON.parse(fs.readFileSync(metaPath, 'utf8')), id };
    } catch {
      // fallback to default meta
    }
  }

  const files = fs.readdirSync(folder);
  const hasSketch = files.includes('sketch.png');
  const hasLayers = files.includes('layers.json');

  // Auto-discover any enhanced / turnaround / render images dropped by Antigravity or in-app AI
  const enhancedFiles = files
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f) && f !== 'sketch.png')
    .sort()
    .reverse();

  return {
    ...meta,
    folderPath: folder,
    sketchPath: path.join(folder, 'sketch.png'),
    sketchUrl: hasSketch ? `/vault-files/assets/${id}/sketch.png` : null,
    hasLayers,
    enhanced: enhancedFiles.map((fileName) => ({
      fileName,
      filePath: path.join(folder, fileName),
      url: `/vault-files/assets/${id}/${fileName}`,
    })),
  };
}

// Health & vault info
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, vaultDir: VAULT_DIR, assetsDir: ASSETS_DIR });
});

// List all assets
app.get('/api/assets', (_req, res) => {
  try {
    const entries = fs.readdirSync(ASSETS_DIR, { withFileTypes: true });
    const assets = entries
      .filter((e) => e.isDirectory())
      .map((e) => readAsset(e.name))
      .filter(Boolean)
      .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
    res.json({ assets, vaultDir: VAULT_DIR });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single asset + optional editable layers
app.get('/api/assets/:id', (req, res) => {
  const id = safeId(req.params.id);
  const asset = readAsset(id);
  if (!asset) return res.status(404).json({ error: 'Asset not found' });

  let layers = null;
  const layersPath = path.join(ASSETS_DIR, id, 'layers.json');
  if (fs.existsSync(layersPath)) {
    try {
      layers = JSON.parse(fs.readFileSync(layersPath, 'utf8'));
    } catch {
      layers = null;
    }
  }
  res.json({ asset, layers });
});

// Save or update an asset
app.post('/api/assets', (req, res) => {
  try {
    const {
      id: existingId,
      title = 'Untitled Sketch',
      category = 'Prop',
      tags = [],
      blenderNotes = '',
      aiPrompt = '',
      sketchDataUrl,
      layers = null,
    } = req.body;

    let id = existingId ? safeId(existingId) : '';
    if (!id) {
      const base = slugify(title);
      id = base;
      let counter = 2;
      while (fs.existsSync(path.join(ASSETS_DIR, id))) {
        id = `${base}-${counter++}`;
      }
    }

    const folder = path.join(ASSETS_DIR, id);
    fs.mkdirSync(folder, { recursive: true });

    // Save flattened sketch.png
    if (sketchDataUrl && sketchDataUrl.startsWith('data:image/')) {
      const base64 = sketchDataUrl.replace(/^data:image\/\w+;base64,/, '');
      fs.writeFileSync(path.join(folder, 'sketch.png'), Buffer.from(base64, 'base64'));
    }

    // Save editable layers.json if provided
    if (Array.isArray(layers)) {
      fs.writeFileSync(path.join(folder, 'layers.json'), JSON.stringify(layers));
    }

    const metaPath = path.join(folder, 'meta.json');
    let prev = {};
    if (fs.existsSync(metaPath)) {
      try {
        prev = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      } catch {
        prev = {};
      }
    }

    const now = new Date().toISOString();
    const meta = {
      id,
      title: title.trim() || 'Untitled Sketch',
      category,
      tags: Array.isArray(tags) ? tags : [],
      blenderNotes,
      aiPrompt,
      createdAt: prev.createdAt || now,
      updatedAt: now,
    };

    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));
    res.json({ asset: readAsset(id) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete an asset
app.delete('/api/assets/:id', (req, res) => {
  try {
    const id = safeId(req.params.id);
    const folder = path.join(ASSETS_DIR, id);
    if (!fs.existsSync(folder)) {
      return res.status(404).json({ error: 'Asset not found' });
    }
    fs.rmSync(folder, { recursive: true, force: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Open asset folder in Windows Explorer (for instant drag-and-drop into Blender)
app.post('/api/assets/:id/open-folder', (req, res) => {
  const id = safeId(req.params.id);
  const folder = path.join(ASSETS_DIR, id);
  if (!fs.existsSync(folder)) {
    return res.status(404).json({ error: 'Asset folder not found' });
  }
  exec(`explorer.exe "${folder}"`);
  res.json({ ok: true, folder });
});

// Settings (local Gemini API key)
app.get('/api/settings', (_req, res) => {
  const s = readSettings();
  res.json({
    hasGeminiKey: Boolean(s.geminiApiKey),
    geminiModel: s.geminiModel || 'gemini-2.5-flash-image',
  });
});

app.post('/api/settings', (req, res) => {
  try {
    const current = readSettings();
    const updated = {
      geminiApiKey:
        typeof req.body.geminiApiKey === 'string'
          ? req.body.geminiApiKey.trim()
          : current.geminiApiKey,
      geminiModel: req.body.geminiModel || current.geminiModel || 'gemini-2.5-flash-image',
    };
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(updated, null, 2));
    res.json({
      ok: true,
      hasGeminiKey: Boolean(updated.geminiApiKey),
      geminiModel: updated.geminiModel,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// In-app AI Sketch Enhancement via Gemini API (optional — Antigravity handoff works without any key)
app.post('/api/assets/:id/enhance', async (req, res) => {
  try {
    const id = safeId(req.params.id);
    const folder = path.join(ASSETS_DIR, id);
    const sketchPath = path.join(folder, 'sketch.png');

    if (!fs.existsSync(sketchPath)) {
      return res.status(404).json({ error: 'Save your sketch first before enhancing.' });
    }

    const settings = readSettings();
    const apiKey = req.body.apiKey?.trim() || settings.geminiApiKey;
    const model = req.body.model || settings.geminiModel || 'gemini-2.5-flash-image';

    if (!apiKey) {
      return res.status(400).json({
        error:
          'No Gemini API key configured. Add one in AI Settings, or use the "Copy Prompt for Antigravity" button for zero-setup enhancement!',
      });
    }

    const prompt =
      req.body.prompt?.trim() ||
      'Turn this rough sketch into a clean, stylized 3D game asset concept render on a neutral background, suitable as a modeling reference in Blender.';

    const imageBase64 = fs.readFileSync(sketchPath).toString('base64');

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: 'image/png',
                  data: imageBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ['TEXT', 'IMAGE'],
        },
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || 'Gemini API request failed.',
      });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const imgPart = parts.find((p) => p.inlineData?.data);
    if (!imgPart) {
      return res.status(502).json({
        error: 'Gemini did not return an image. Try a different prompt or image-capable model.',
      });
    }

    const mime = imgPart.inlineData.mimeType || 'image/png';
    const ext = mime.includes('jpeg') ? 'jpg' : mime.includes('webp') ? 'webp' : 'png';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const fileName = `enhanced-${stamp}.${ext}`;
    fs.writeFileSync(path.join(folder, fileName), Buffer.from(imgPart.inlineData.data, 'base64'));

    res.json({ ok: true, fileName, asset: readAsset(id) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// PHASE 2: NOTES (Markdown in vault/notes/)
// ==========================================

function parseNoteFile(category, fileName) {
  const filePath = path.join(NOTES_DIR, category, fileName);
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  const slug = fileName.replace(/\.md$/i, '');
  const stat = fs.statSync(filePath);

  let title = slug.replace(/-/g, ' ');
  let tags = [];
  let linkedAsset = '';
  let updatedAt = stat.mtime.toISOString();
  let body = raw;

  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (fmMatch) {
    const fmLines = fmMatch[1].split(/\r?\n/);
    body = fmMatch[2] || '';
    for (const line of fmLines) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim();
      if (key === 'title' && val) title = val.replace(/^["']|["']$/g, '');
      else if (key === 'linkedAsset') linkedAsset = val.replace(/^["']|["']$/g, '');
      else if (key === 'updatedAt' && val) updatedAt = val.replace(/^["']|["']$/g, '');
      else if (key === 'tags') {
        const cleaned = val.replace(/^\[|\]$/g, '');
        tags = cleaned
          .split(',')
          .map((t) => t.trim().replace(/^["']|["']$/g, ''))
          .filter(Boolean);
      }
    }
  }

  return {
    id: `${category}/${slug}`,
    slug,
    category,
    title,
    tags,
    linkedAsset,
    body,
    updatedAt,
    filePath,
  };
}

function serializeNote({ title, category, tags, linkedAsset, updatedAt, body }) {
  const safeTags = (Array.isArray(tags) ? tags : [])
    .map((t) => String(t).trim())
    .filter(Boolean);
  const fm = [
    '---',
    `title: ${title}`,
    `category: ${category}`,
    `tags: [${safeTags.join(', ')}]`,
    `linkedAsset: ${linkedAsset || ''}`,
    `updatedAt: ${updatedAt}`,
    '---',
    '',
    body || '',
  ].join('\n');
  return fm;
}

app.get('/api/notes', (_req, res) => {
  try {
    const notes = [];
    for (const cat of NOTE_CATEGORIES) {
      const catDir = path.join(NOTES_DIR, cat);
      if (!fs.existsSync(catDir)) continue;
      const files = fs.readdirSync(catDir).filter((f) => f.endsWith('.md'));
      for (const f of files) {
        const parsed = parseNoteFile(cat, f);
        if (parsed) notes.push(parsed);
      }
    }
    notes.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    res.json({ notes, notesDir: NOTES_DIR });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/notes', (req, res) => {
  try {
    const {
      prevId = '',
      title = 'Untitled Note',
      category: rawCat = 'general',
      tags = [],
      linkedAsset = '',
      body = '',
    } = req.body;

    const category = NOTE_CATEGORIES.includes(rawCat) ? rawCat : 'general';
    const now = new Date().toISOString();

    let slug = '';
    if (prevId && prevId.includes('/')) {
      const [oldCat, oldSlug] = prevId.split('/');
      const safeOldSlug = safeId(oldSlug);
      slug = safeOldSlug;
      if (oldCat !== category && NOTE_CATEGORIES.includes(oldCat)) {
        const oldPath = path.join(NOTES_DIR, oldCat, `${safeOldSlug}.md`);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
    }

    if (!slug) {
      const base = slugify(title);
      slug = base;
      let counter = 2;
      while (fs.existsSync(path.join(NOTES_DIR, category, `${slug}.md`))) {
        slug = `${base}-${counter++}`;
      }
    }

    const filePath = path.join(NOTES_DIR, category, `${slug}.md`);
    fs.writeFileSync(
      filePath,
      serializeNote({
        title: title.trim() || 'Untitled Note',
        category,
        tags,
        linkedAsset,
        updatedAt: now,
        body,
      }),
      'utf8'
    );

    res.json({ note: parseNoteFile(category, `${slug}.md`) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/notes/:category/:slug', (req, res) => {
  try {
    const category = NOTE_CATEGORIES.includes(req.params.category)
      ? req.params.category
      : null;
    const slug = safeId(req.params.slug);
    if (!category || !slug) return res.status(400).json({ error: 'Invalid note path' });

    const filePath = path.join(NOTES_DIR, category, `${slug}.md`);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// PHASE 2: TASKS (JSON in vault/tasks/tasks.json)
// ==========================================

function readTasks() {
  try {
    if (fs.existsSync(TASKS_FILE)) {
      const data = JSON.parse(fs.readFileSync(TASKS_FILE, 'utf8'));
      return Array.isArray(data) ? data : [];
    }
  } catch {
    // ignore malformed json
  }
  return [];
}

function writeTasks(tasks) {
  fs.writeFileSync(TASKS_FILE, JSON.stringify(tasks, null, 2), 'utf8');
}

app.get('/api/tasks', (_req, res) => {
  res.json({ tasks: readTasks(), tasksFile: TASKS_FILE });
});

app.post('/api/tasks', (req, res) => {
  try {
    const tasks = readTasks();
    const {
      id,
      title = '',
      description = '',
      category = 'General',
      status = 'todo',
      priority = 'medium',
      linkedAsset = '',
      linkedNote = '',
    } = req.body;

    if (!title.trim()) {
      return res.status(400).json({ error: 'Task title is required' });
    }

    const now = new Date().toISOString();
    const existingIdx = id ? tasks.findIndex((t) => t.id === id) : -1;

    if (existingIdx >= 0) {
      tasks[existingIdx] = {
        ...tasks[existingIdx],
        title: title.trim(),
        description,
        category,
        status,
        priority,
        linkedAsset,
        linkedNote,
        updatedAt: now,
      };
      writeTasks(tasks);
      return res.json({ task: tasks[existingIdx], tasks });
    }

    const newTask = {
      id: `task-${Date.now()}`,
      title: title.trim(),
      description,
      category,
      status,
      priority,
      linkedAsset,
      linkedNote,
      createdAt: now,
      updatedAt: now,
    };
    tasks.unshift(newTask);
    writeTasks(tasks);
    res.json({ task: newTask, tasks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/tasks/:id', (req, res) => {
  try {
    const tasks = readTasks().filter((t) => t.id !== req.params.id);
    writeTasks(tasks);
    res.json({ ok: true, tasks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`[Idea Studio] Vault server running on http://localhost:${PORT}`);
  console.log(`[Idea Studio] Vault directory: ${VAULT_DIR}`);
});
