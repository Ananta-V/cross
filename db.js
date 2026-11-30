// SQLite database storage for Crossword Rooms
const path = require('path');
const fs = require('fs');

const isVercel = Boolean(process.env.VERCEL || process.env.NOW_REGION);
const DB_FILE = process.env.SQLITE_DB || (isVercel ? path.join('/tmp', 'crossword.db') : path.join(__dirname, 'crossword.db'));

try {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
} catch (e) {}

let dbEngine = null;

try {
  const { DatabaseSync } = require('node:sqlite');
  const sqlite = new DatabaseSync(DB_FILE);

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY,
      title TEXT,
      puzzle TEXT,
      minutes INTEGER,
      status TEXT,
      started_at INTEGER,
      created_at INTEGER,
      players TEXT
    );
  `);

  const parseRow = row => {
    if (!row) return null;
    let puzzle = {}, players = {};
    try { puzzle = JSON.parse(row.puzzle || '{}'); } catch {}
    try { players = JSON.parse(row.players || '{}'); } catch {}
    const r = {
      code: row.code,
      title: row.title,
      puzzle,
      minutes: Number(row.minutes) || 10,
      status: row.status,
      startedAt: Number(row.started_at) || 0,
      created: Number(row.created_at) || Date.now(),
      players
    };
    // Auto-expire live games if duration passed
    if (r.status === 'live' && Date.now() >= r.startedAt + r.minutes * 60000) {
      r.status = 'ended';
      dbEngine.saveRoom(r);
    }
    return r;
  };

  dbEngine = {
    type: 'sqlite',
    path: DB_FILE,
    getRoom: code => {
      if (!code) return null;
      const stmt = sqlite.prepare('SELECT * FROM rooms WHERE code = ?');
      const row = stmt.get(String(code).toUpperCase());
      return parseRow(row);
    },
    getAllRooms: () => {
      const stmt = sqlite.prepare('SELECT * FROM rooms ORDER BY created_at DESC');
      const rows = stmt.all();
      const map = {};
      for (const row of rows) {
        const r = parseRow(row);
        if (r) map[r.code] = r;
      }
      return map;
    },
    saveRoom: r => {
      if (!r || !r.code) return;
      const stmt = sqlite.prepare(`
        INSERT INTO rooms (code, title, puzzle, minutes, status, started_at, created_at, players)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(code) DO UPDATE SET
          title = excluded.title,
          puzzle = excluded.puzzle,
          minutes = excluded.minutes,
          status = excluded.status,
          started_at = excluded.started_at,
          players = excluded.players
      `);
      stmt.run(
        String(r.code).toUpperCase(),
        String(r.title || 'Crossword').slice(0, 80),
        JSON.stringify(r.puzzle || {}),
        Math.max(1, Math.min(240, Number(r.minutes) || 10)),
        r.status || 'lobby',
        Number(r.startedAt) || 0,
        Number(r.created) || Date.now(),
        JSON.stringify(r.players || {})
      );
    },
    deleteRoom: code => {
      if (!code) return;
      const stmt = sqlite.prepare('DELETE FROM rooms WHERE code = ?');
      stmt.run(String(code).toUpperCase());
    }
  };

  // Migrate legacy data.json if table is empty
  try {
    const rowCount = sqlite.prepare('SELECT count(*) as c FROM rooms').get().c;
    const legacyFile = path.join(__dirname, 'data.json');
    if (rowCount === 0 && fs.existsSync(legacyFile)) {
      const legacyData = JSON.parse(fs.readFileSync(legacyFile, 'utf8'));
      for (const r of Object.values(legacyData)) {
        dbEngine.saveRoom(r);
      }
      console.log('Migrated legacy data.json into SQLite (' + DB_FILE + ')');
    }
  } catch (err) {}

} catch (err) {
  console.warn('SQLite init warning:', err.message, 'Falling back to file storage.');
}

// Fallback if sqlite is unavailable
if (!dbEngine) {
  let memoryRooms = {};
  const fallbackFile = path.join(__dirname, 'data.json');
  try { memoryRooms = JSON.parse(fs.readFileSync(fallbackFile, 'utf8')); } catch {}
  dbEngine = {
    type: 'fallback',
    getRoom: code => memoryRooms[String(code).toUpperCase()] || null,
    getAllRooms: () => ({ ...memoryRooms }),
    saveRoom: r => {
      if (!r || !r.code) return;
      memoryRooms[String(r.code).toUpperCase()] = r;
      try { fs.writeFileSync(fallbackFile, JSON.stringify(memoryRooms)); } catch {}
    },
    deleteRoom: code => {
      delete memoryRooms[String(code).toUpperCase()];
      try { fs.writeFileSync(fallbackFile, JSON.stringify(memoryRooms)); } catch {}
    }
  };
}

module.exports = dbEngine;
