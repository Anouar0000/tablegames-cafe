// Lightweight free dictionary lookup for custom player words (no API key needed, graceful offline fallback)

const cache = new Map();

export async function lookupEnglishWord(rawWord) {
  const clean = String(rawWord || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z-]/g, '');
  if (!clean) return null;
  if (cache.has(clean)) return cache.get(clean);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    if (!res.ok) {
      cache.set(clean, null);
      return null;
    }
    const data = await res.json();
    const entry = Array.isArray(data) ? data[0] : null;
    const meanings = entry?.meanings || [];

    let def = '';
    let example = '';
    let partOfSpeech = '';

    for (const m of meanings) {
      for (const d of m.definitions || []) {
        if (!def && d.definition) {
          def = d.definition;
          partOfSpeech = m.partOfSpeech || '';
        }
        if (!example && d.example) {
          example = d.example;
        }
        if (def && example) break;
      }
      if (def && example) break;
    }

    const result = def
      ? {
          def: partOfSpeech ? `(${partOfSpeech}) ${def}` : def,
          example,
        }
      : null;
    cache.set(clean, result);
    return result;
  } catch {
    clearTimeout(timeout);
    return null;
  }
}
