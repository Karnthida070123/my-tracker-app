// server.js - Express server with SQLite backend for logs and places
const path = require('path');
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const fs = require('fs');
const Database = require('better-sqlite3');

const app = express();
const PORT = process.env.PORT || 8080;
app.use(cors());
app.use(bodyParser.json());

// Initialize DB
const DB_DIR = path.join(__dirname, 'server_data');
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR);
const DB_PATH = path.join(DB_DIR, 'db.sqlite');
const db = new Database(DB_PATH);

function initDb() {
  db.exec(`
      CREATE TABLE IF NOT EXISTS places (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        lat REAL,
        lng REAL,
        created_at INTEGER,
        updated_at INTEGER
      );
    CREATE TABLE IF NOT EXISTS logs (
      id TEXT PRIMARY KEY,
      start TEXT NOT NULL,
      end TEXT,
      note TEXT,
      placeId TEXT,
      created_at INTEGER DEFAULT (strftime('%s','now')),
      updated_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_logs_start ON logs(start);
  `);
}
initDb();

// Ensure updated_at columns exist if DB was created with an older schema
try{
  const placInfo = db.prepare("PRAGMA table_info(places)").all();
  if(!placInfo.find(c => c.name === 'updated_at')){ db.exec('ALTER TABLE places ADD COLUMN updated_at INTEGER'); }
  const logInfo = db.prepare("PRAGMA table_info(logs)").all();
  if(!logInfo.find(c => c.name === 'updated_at')){ db.exec('ALTER TABLE logs ADD COLUMN updated_at INTEGER'); }
}catch(e){ console.warn('DB migration skipped', e.message); }

// Serve static files from workspace root
app.use(express.static(path.resolve(__dirname)));

// API endpoints
app.get('/api/ping', (req, res) => res.json({ ok: true }));

// Logs
app.get('/api/logs', (req, res) => {
  const rows = db.prepare('SELECT * FROM logs ORDER BY start DESC').all();
  res.json(rows);
});

app.post('/api/logs', (req, res) => {
  const { id, start, end, note, placeId, updated_at } = req.body;
  const nid = id || (Math.random().toString(36).slice(2,11));
  const now = Math.floor(Date.now() / 1000);
  const stmt = db.prepare('INSERT INTO logs (id, start, end, note, placeId, created_at, updated_at) VALUES (?, ?, ?, ?, ?, strftime("%s","now"), ?)');
  stmt.run(nid, start, end || null, note || '', placeId || null, updated_at || now);
  const row = db.prepare('SELECT * FROM logs WHERE id = ?').get(nid);
  res.json(row);
});

app.put('/api/logs/:id', (req, res) => {
  const id = req.params.id;
  const { start, end, note, placeId, updated_at } = req.body;
  const now = Math.floor(Date.now() / 1000);
  const stmt = db.prepare('UPDATE logs SET start = ?, end = ?, note = ?, placeId = ?, updated_at = ? WHERE id = ?');
  stmt.run(start, end || null, note || '', placeId || null, updated_at || now, id);
  const row = db.prepare('SELECT * FROM logs WHERE id = ?').get(id);
  res.json(row);
});

app.delete('/api/logs/:id', (req, res) => {
  const id = req.params.id;
  db.prepare('DELETE FROM logs WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Places
app.get('/api/places', (req, res) => {
  const rows = db.prepare('SELECT * FROM places ORDER BY name').all();
  res.json(rows);
});

app.post('/api/places', (req, res) => {
  const { name, lat, lng, id: idIn, updated_at } = req.body;
  const id = Math.random().toString(36).slice(2,11);
  const now = Math.floor(Date.now() / 1000);
  const nid = idIn || id;
  db.prepare('INSERT INTO places (id, name, lat, lng, created_at, updated_at) VALUES (?, ?, ?, ?, strftime("%s","now"), ?)').run(nid, name, lat || null, lng || null, updated_at || now);
  res.json(db.prepare('SELECT * FROM places WHERE id = ?').get(id));
});

app.put('/api/places/:id', (req, res) => {
  const id = req.params.id; const { name, lat, lng, updated_at } = req.body;
  const now = Math.floor(Date.now() / 1000);
  db.prepare('UPDATE places SET name = ?, lat = ?, lng = ?, updated_at = ? WHERE id = ?').run(name, lat, lng, updated_at || now, id);
  res.json(db.prepare('SELECT * FROM places WHERE id = ?').get(id));
});

app.delete('/api/places/:id', (req, res) => { db.prepare('DELETE FROM places WHERE id = ?').run(req.params.id); res.json({ ok: true }); });

// Stats: weekly/monthly per place
app.get('/api/stats', (req, res) => {
  const range = req.query.range || '14';
  const group = req.query.group || 'day';
  const days = parseInt(range, 10) || 14;
  const rows = db.prepare('SELECT * FROM logs ORDER BY start DESC').all();
  // group by day for past `days` days; optionally filter by placeId
  const now = new Date(); now.setHours(0,0,0,0);
  const ranges = [];
  for (let i = days-1; i >= 0; i--) { const d = new Date(now.getTime() - i*86400000); ranges.push(d.toISOString().slice(0,10)); }
  const totals = ranges.map(() => 0);
  rows.forEach(l => {
    const s = new Date(l.start); const e = l.end ? new Date(l.end) : new Date();
    ranges.forEach((r, idx) => {
      const dayStart = new Date(r + 'T00:00:00Z');
      const dayEnd = new Date(dayStart.getTime() + 86400000);
      const overlap = Math.max(0, Math.min(e.getTime(), dayEnd.getTime()) - Math.max(s.getTime(), dayStart.getTime()));
      if (overlap > 0) totals[idx] += overlap;
    });
  });
  res.json({ ranges, totals });
});

// Backup/Sync endpoint stub
app.post('/api/backup', (req, res) => {
  // In a real app this would send data to Google Sheets/Firebase; here we write to a file; return status
  const payload = req.body;
  fs.writeFileSync(path.join(DB_DIR, 'backup.json'), JSON.stringify(payload, null, 2));
  res.json({ ok: true });
});

// Sync endpoint - accept client logs/places and merge based on updated_at timestamps
app.post('/api/sync', (req, res) => {
  const { logs: clientLogs, places: clientPlaces } = req.body || {};
  const now = Math.floor(Date.now() / 1000);
  // Merge places
  if(Array.isArray(clientPlaces)){
    for(const p of clientPlaces){
      const serverP = db.prepare('SELECT * FROM places WHERE id = ?').get(p.id);
      const clientUpdated = p.updated_at ? parseInt(p.updated_at, 10) : now;
      if(serverP){
        const serverUpdated = serverP.updated_at || serverP.created_at || 0;
        if(clientUpdated > serverUpdated){
          db.prepare('UPDATE places SET name = ?, lat = ?, lng = ?, updated_at = ? WHERE id = ?').run(p.name, p.lat, p.lng, clientUpdated, p.id);
        }
      } else {
        db.prepare('INSERT INTO places (id, name, lat, lng, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
          .run(p.id, p.name, p.lat || null, p.lng || null, p.created_at || now, p.updated_at || clientUpdated);
      }
    }
  }
  // Merge logs
  if(Array.isArray(clientLogs)){
    for(const l of clientLogs){
      const serverL = db.prepare('SELECT * FROM logs WHERE id = ?').get(l.id);
      const clientUpdated = l.updated_at ? parseInt(l.updated_at, 10) : now;
      if(serverL){
        const serverUpdated = serverL.updated_at || serverL.created_at || 0;
        if(clientUpdated > serverUpdated){
          db.prepare('UPDATE logs SET start = ?, end = ?, note = ?, placeId = ?, updated_at = ? WHERE id = ?')
            .run(l.start, l.end || null, l.note || '', l.placeId || null, clientUpdated, l.id);
        }
      } else {
        db.prepare('INSERT INTO logs (id, start, end, note, placeId, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(l.id, l.start, l.end || null, l.note || '', l.placeId || null, l.created_at || now, l.updated_at || clientUpdated);
      }
    }
  }
  // Return current server dataset
  const allPlaces = db.prepare('SELECT * FROM places ORDER BY name').all();
  const allLogs = db.prepare('SELECT * FROM logs ORDER BY start DESC').all();
  res.json({ places: allPlaces, logs: allLogs });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
