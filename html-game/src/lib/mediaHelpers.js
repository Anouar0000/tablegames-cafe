// Lightweight browser-only helpers for photo compression (~25-45 KB) and YouTube/Spotify embeds

export function parseSongInput(raw) {
  const input = String(raw || '').trim();
  if (!input) return null;

  // YouTube (watch, youtu.be, shorts, music.youtube)
  const ytMatch = input.match(
    /(?:youtube\.com\/(?:watch\?.*?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  if (ytMatch) {
    const id = ytMatch[1];
    return {
      provider: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${id}`,
      linkUrl: `https://youtu.be/${id}`,
      label: 'YouTube Track',
    };
  }

  // Spotify (track, album, playlist, episode)
  const spMatch = input.match(
    /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode)\/([A-Za-z0-9]+)/
  );
  if (spMatch) {
    const [, kind, id] = spMatch;
    return {
      provider: 'spotify',
      embedUrl: `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator`,
      linkUrl: `https://open.spotify.com/${kind}/${id}`,
      label: 'Spotify Track',
    };
  }

  // Plain URL fallback (only allow http/https)
  if (/^https?:\/\//i.test(input)) {
    return {
      provider: 'link',
      embedUrl: null,
      linkUrl: input.slice(0, 300),
      label: 'Song Link',
    };
  }

  // Plain song title / artist text
  return {
    provider: 'text',
    embedUrl: null,
    linkUrl: null,
    label: input.slice(0, 120),
  };
}

export function isSafeHttpUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

export function compressImageFile(file, maxDimension = 480, quality = 0.68) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/')) {
      reject(new Error('Please choose a valid image file (JPG, PNG, or WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode this image.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 110000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.48);
        }
        resolve({
          dataUrl,
          kb: Math.round((dataUrl.length * 3) / 4 / 1024),
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
