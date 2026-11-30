// Database storage for Crossword Rooms: SQLite + Supabase hybrid support
const path = require('path');
const fs = require('fs');

const isVercel = Boolean(process.env.VERCEL || process.env.NOW_REGION);
const DB_FILE = process.env.SQLITE_DB || (isVercel ? path.join('/tmp', 'crossword.db') : path.join(__dirname, 'crossword.db'));

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || process.env.SUPABASE_ANON_KEY || '';
const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);

try {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
} catch (e) {}

let sqliteEngine = null;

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
    try { puzzle = typeof row.puzzle === 'string' ? JSON.parse(row.puzzle || '{}') : (row.puzzle || {}); } catch {}
    try { players = typeof row.players === 'string' ? JSON.parse(row.players || '{}') : (row.players || {}); } catch {}
    const r = {
      code: row.code,
      title: row.title,
      puzzle,
      minutes: Number(row.minutes) || 10,
      status: row.status,
      startedAt: Number(row.started_at || row.startedAt) || 0,
      created: Number(row.created_at || row.created) || Date.now(),
      players
    };
    if (r.status === 'live' && Date.now() >= r.startedAt + r.minutes * 60000) {
      r.status = 'ended';
      sqliteEngine.saveRoom(r);
    }
    return r;
  };

  sqliteEngine = {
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
        sqliteEngine.saveRoom(r);
      }
    }
  } catch (err) {}
} catch (err) {
  console.warn('SQLite init warning:', err.message);
}

// In-memory fallback
let memRooms = {};
if (!sqliteEngine) {
  sqliteEngine = {
    getRoom: code => memRooms[String(code).toUpperCase()] || null,
    getAllRooms: () => ({ ...memRooms }),
    saveRoom: r => { if (r && r.code) memRooms[String(r.code).toUpperCase()] = r; },
    deleteRoom: code => { delete memRooms[String(code).toUpperCase()]; }
  };
}

// Supabase REST helper
const sbHeaders = () => ({
  'apikey': SUPABASE_KEY,
  'Authorization': `Bearer ${SUPABASE_KEY}`,
  'Content-Type': 'application/json'
});

const db = {
  type: hasSupabase ? 'supabase+sqlite' : 'sqlite',

  getRoom: async code => {
    if (!code) return null;
    const cleanCode = String(code).toUpperCase();

    if (hasSupabase) {
      try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/crossword_rooms?code=eq.${encodeURIComponent(cleanCode)}&select=*`, {
          headers: sbHeaders()
        });
        if (res.ok) {
          const rows = await res.json();
          if (rows && rows.length > 0) {
            const row = rows[0];
            const r = {
              code: row.code,
              title: row.title,
              puzzle: typeof row.puzzle === 'string' ? JSON.parse(row.puzzle) : row.puzzle,
              minutes: Number(row.minutes) || 10,
              status: row.status,
              startedAt: Number(row.started_at) || 0,
              created: Number(row.created_at) || Date.now(),
              players: typeof row.players === 'string' ? JSON.parse(row.players) : (row.players || {})
            };
            sqliteEngine.saveRoom(r);
            return r;
          }
        }
      } catch (e) {
        console.warn('Supabase getRoom error, falling back to local:', e.message);
      }
    }

    return sqliteEngine.getRoom(cleanCode);
  },

  getAllRooms: async () => {
    if (hasSupabase) {
      try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/crossword_rooms?select=*&order=created_at.desc`, {
          headers: sbHeaders()
        });
        if (res.ok) {
          const rows = await res.json();
          const map = {};
          for (const row of rows) {
            const r = {
              code: row.code,
              title: row.title,
              puzzle: typeof row.puzzle === 'string' ? JSON.parse(row.puzzle) : row.puzzle,
              minutes: Number(row.minutes) || 10,
              status: row.status,
              startedAt: Number(row.started_at) || 0,
              created: Number(row.created_at) || Date.now(),
              players: typeof row.players === 'string' ? JSON.parse(row.players) : (row.players || {})
            };
            map[r.code] = r;
            sqliteEngine.saveRoom(r);
          }
          return map;
        }
      } catch (e) {
        console.warn('Supabase getAllRooms error, falling back to local:', e.message);
      }
    }

    return sqliteEngine.getAllRooms();
  },

  saveRoom: async r => {
    if (!r || !r.code) return;
    sqliteEngine.saveRoom(r);

    if (hasSupabase) {
      try {
        await fetch(`${SUPABASE_URL}/rest/v1/crossword_rooms`, {
          method: 'POST',
          headers: {
            ...sbHeaders(),
            'Prefer': 'resolution=merge-duplicates'
          },
          body: JSON.stringify({
            code: String(r.code).toUpperCase(),
            title: String(r.title || 'Crossword').slice(0, 80),
            puzzle: r.puzzle || {},
            minutes: Number(r.minutes) || 10,
            status: r.status || 'lobby',
            started_at: Number(r.startedAt) || 0,
            created_at: Number(r.created) || Date.now(),
            players: r.players || {}
          })
        });
      } catch (e) {
        console.warn('Supabase saveRoom error:', e.message);
      }
    }
  },

  deleteRoom: async code => {
    if (!code) return;
    const cleanCode = String(code).toUpperCase();
    sqliteEngine.deleteRoom(cleanCode);

    if (hasSupabase) {
      try {
        await fetch(`${SUPABASE_URL}/rest/v1/crossword_rooms?code=eq.${encodeURIComponent(cleanCode)}`, {
          method: 'DELETE',
          headers: sbHeaders()
        });
      } catch (e) {
        console.warn('Supabase deleteRoom error:', e.message);
      }
    }
  }
};

module.exports = db;
