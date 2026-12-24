import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function localRoomSyncPlugin() {
  const rooms = new Map();
  const streams = new Map();

  function getRoomEntry(code) {
    if (!rooms.has(code)) {
      rooms.set(code, { public: null, secrets: {} });
    }
    return rooms.get(code);
  }

  function broadcast(code, payload) {
    const clients = streams.get(code);
    if (!clients || clients.size === 0) return;
    const msg = `data: ${JSON.stringify(payload)}\n\n`;
    for (const res of clients) {
      try {
        res.write(msg);
      } catch {
        clients.delete(res);
      }
    }
  }

  function readJsonBody(req) {
    return new Promise((resolve, reject) => {
      let data = '';
      req.on('data', (chunk) => {
        data += chunk;
        if (data.length > 2 * 1024 * 1024) {
          reject(new Error('Payload too large'));
          req.destroy();
        }
      });
      req.on('end', () => {
        try {
          resolve(data ? JSON.parse(data) : null);
        } catch (err) {
          reject(err);
        }
      });
      req.on('error', reject);
    });
  }

  return {
    name: 'wordparlor-local-room-sync',
    configureServer(server) {
      server.middlewares.use('/__local_rooms', async (req, res, next) => {
        const urlPath = (req.url || '/').split('?')[0];
        const parts = urlPath.split('/').filter(Boolean);
        const code = (parts[0] || '').toUpperCase();
        const section = parts[1] || '';
        const uid = parts[2] || '';

        if (!code) {
          next();
          return;
        }

        res.setHeader('Cache-Control', 'no-store');

        // Real-time SSE stream for room public state
        if (req.method === 'GET' && section === 'stream') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          });
          if (!streams.has(code)) streams.set(code, new Set());
          streams.get(code).add(res);

          const entry = rooms.get(code);
          res.write(`data: ${JSON.stringify(entry?.public || null)}\n\n`);

          const keepAlive = setInterval(() => {
            try {
              res.write(': ping\n\n');
            } catch {
              clearInterval(keepAlive);
            }
          }, 20000);

          req.on('close', () => {
            clearInterval(keepAlive);
            const setForCode = streams.get(code);
            if (setForCode) {
              setForCode.delete(res);
              if (setForCode.size === 0) streams.delete(code);
            }
          });
          return;
        }

        // Public room state GET / PUT
        if (section === 'public') {
          if (req.method === 'GET') {
            const entry = rooms.get(code);
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(entry?.public || null));
            return;
          }
          if (req.method === 'PUT') {
            try {
              const body = await readJsonBody(req);
              const entry = getRoomEntry(code);
              entry.public = body;
              broadcast(code, body);
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(body));
            } catch (err) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: err?.message || 'Bad request' }));
            }
            return;
          }
        }

        // Lightweight per-player activity update (never overwrites activeGame/game)
        if (section === 'activity' && uid && req.method === 'PUT') {
          try {
            const body = await readJsonBody(req);
            const entry = rooms.get(code);
            if (entry?.public) {
              entry.public = {
                ...entry.public,
                activity: {
                  ...(entry.public.activity || {}),
                  [uid]: body,
                },
              };
              broadcast(code, entry.public);
            }
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true }));
          } catch (err) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: err?.message || 'Bad request' }));
          }
          return;
        }

        // Per-player private secrets GET / PUT
        if (section === 'secrets' && uid) {
          if (req.method === 'GET') {
            const entry = rooms.get(code);
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(entry?.secrets?.[uid] ?? null));
            return;
          }
          if (req.method === 'PUT') {
            try {
              const body = await readJsonBody(req);
              const entry = getRoomEntry(code);
              if (body === null) {
                delete entry.secrets[uid];
              } else {
                entry.secrets[uid] = body;
              }
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: true }));
            } catch (err) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: err?.message || 'Bad request' }));
            }
            return;
          }
        }

        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localRoomSyncPlugin()],
  server: {
    port: 5173,
    host: true,
  },
});
