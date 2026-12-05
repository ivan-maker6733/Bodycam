import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

interface PlayerRecord {
  id: string;
  callsign: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  lean: number;
  crouching: boolean;
  weaponId: 'm4a1' | 'glock17';
  flashlightOn: boolean;
  laserOn: boolean;
  uniform: string;
  helmetNvg: boolean;
  plateCarrier: string;
  patch: string;
  hp: number;
}

const players = new Map<string, PlayerRecord>();
const sockets = new Map<string, WebSocket>();

function broadcast(senderId: string | null, payload: unknown) {
  const raw = JSON.stringify(payload);
  for (const [id, ws] of sockets.entries()) {
    if (id !== senderId && ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', activePlayers: players.size });
  });

  app.get('/BODYCAM_OFFLINE.html', (req, res, next) => {
    const filePath = path.resolve(__dirname, isProd ? 'dist' : 'public', 'BODYCAM_OFFLINE.html');
    if (fs.existsSync(filePath)) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      if (req.query.download === '1') {
        res.setHeader('Content-Disposition', 'attachment; filename="BODYCAM_OFFLINE.html"');
      }
      return res.sendFile(filePath);
    }
    return next();
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const id = `op-${Math.random().toString(36).slice(2, 8)}`;
    sockets.set(id, ws);

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data));
        if (msg.type === 'join' && msg.player) {
          const p: PlayerRecord = {
            id,
            callsign: String(msg.player.callsign || 'OP-01').slice(0, 16),
            x: Number(msg.player.x) || 0,
            y: Number(msg.player.y) || 0,
            z: Number(msg.player.z) || 14,
            yaw: Number(msg.player.yaw) || 0,
            pitch: Number(msg.player.pitch) || 0,
            lean: Number(msg.player.lean) || 0,
            crouching: Boolean(msg.player.crouching),
            weaponId: msg.player.weaponId === 'glock17' ? 'glock17' : 'm4a1',
            flashlightOn: Boolean(msg.player.flashlightOn),
            laserOn: Boolean(msg.player.laserOn),
            uniform: String(msg.player.uniform || 'black'),
            helmetNvg: Boolean(msg.player.helmetNvg),
            plateCarrier: String(msg.player.plateCarrier || 'heavy'),
            patch: String(msg.player.patch || 'SPECTRE'),
            hp: 100,
          };
          players.set(id, p);
          ws.send(
            JSON.stringify({
              type: 'init',
              selfId: id,
              players: Array.from(players.values()).filter((item) => item.id !== id),
            }),
          );
          broadcast(id, { type: 'player:joined', player: p });
        } else if (msg.type === 'state' && players.has(id)) {
          const existing = players.get(id)!;
          Object.assign(existing, {
            x: Number(msg.x ?? existing.x),
            y: Number(msg.y ?? existing.y),
            z: Number(msg.z ?? existing.z),
            yaw: Number(msg.yaw ?? existing.yaw),
            pitch: Number(msg.pitch ?? existing.pitch),
            lean: Number(msg.lean ?? existing.lean),
            crouching: Boolean(msg.crouching ?? existing.crouching),
            weaponId: msg.weaponId === 'glock17' ? 'glock17' : 'm4a1',
            flashlightOn: Boolean(msg.flashlightOn ?? existing.flashlightOn),
            laserOn: Boolean(msg.laserOn ?? existing.laserOn),
            hp: Number(msg.hp ?? existing.hp),
          });
          broadcast(id, { type: 'player:state', player: existing });
        } else if (msg.type === 'shoot') {
          broadcast(id, {
            type: 'player:shot',
            id,
            weaponId: msg.weaponId,
            origin: msg.origin,
            dir: msg.dir,
          });
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      sockets.delete(id);
      if (players.has(id)) {
        players.delete(id);
        broadcast(id, { type: 'player:left', id });
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Tactical server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
