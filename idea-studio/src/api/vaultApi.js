const JSON_HEADERS = { 'Content-Type': 'application/json' };

export async function fetchAssets() {
  const res = await fetch('/api/assets');
  if (!res.ok) throw new Error('Failed to load assets');
  return res.json();
}

export async function fetchAssetDetail(id) {
  const res = await fetch(`/api/assets/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error('Failed to load asset detail');
  return res.json();
}

export async function saveAsset(payload) {
  const res = await fetch('/api/assets', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to save asset');
  return data;
}

export async function deleteAsset(id) {
  const res = await fetch(`/api/assets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete asset');
  return res.json();
}

export async function openAssetFolder(id) {
  const res = await fetch(`/api/assets/${encodeURIComponent(id)}/open-folder`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Could not open folder');
  return res.json();
}

export async function fetchSettings() {
  const res = await fetch('/api/settings');
  if (!res.ok) throw new Error('Failed to load settings');
  return res.json();
}

export async function saveSettings(payload) {
  const res = await fetch('/api/settings', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to save settings');
  return data;
}

export async function enhanceAssetWithAI(id, payload) {
  const res = await fetch(`/api/assets/${encodeURIComponent(id)}/enhance`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'AI enhancement failed');
  return data;
}

// Phase 2: Notes & Tasks
export async function fetchNotes() {
  const res = await fetch('/api/notes');
  if (!res.ok) throw new Error('Failed to load notes');
  return res.json();
}

export async function saveNote(payload) {
  const res = await fetch('/api/notes', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to save note');
  return data;
}

export async function deleteNote(category, slug) {
  const res = await fetch(
    `/api/notes/${encodeURIComponent(category)}/${encodeURIComponent(slug)}`,
    { method: 'DELETE' }
  );
  if (!res.ok) throw new Error('Failed to delete note');
  return res.json();
}

export async function fetchTasks() {
  const res = await fetch('/api/tasks');
  if (!res.ok) throw new Error('Failed to load tasks');
  return res.json();
}

export async function saveTask(payload) {
  const res = await fetch('/api/tasks', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to save task');
  return data;
}

export async function deleteTask(id) {
  const res = await fetch(`/api/tasks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete task');
  return res.json();
}
