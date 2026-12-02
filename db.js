// Database storage for Crossword Rooms: SQLite + Supabase hybrid support
const path = require('path');
const fs = require('fs');

const isVercel = Boolean(process.env.VERCEL || process.env.NOW_REGION);
const DB_FILE = process.env.SQLITE_DB || (isVercel ? path.join('/tmp', 'crossword.db') : path.join(__dirname, 'crossword.db'));

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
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
    CREATE TABLE IF NOT EXISTS word_bank (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      word TEXT NOT NULL,
      question TEXT NOT NULL,
      letters INTEGER NOT NULL,
      source TEXT DEFAULT '',
      created_at INTEGER NOT NULL,
      UNIQUE(word, question)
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
    },
    saveWords: (words, source = '') => {
      if (!Array.isArray(words) || !words.length) return 0;
      const stmt = sqlite.prepare(`
        INSERT OR IGNORE INTO word_bank (word, question, letters, source, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      const now = Date.now();
      const src = String(source || '').slice(0, 80);
      let added = 0;
      for (const item of words) {
        const w = String(item.answer || item.word || '').toUpperCase().replace(/[^A-Z]/g, '');
        const q = String(item.clue || item.question || '').trim();
        if (w.length < 2 || !q) continue;
        const info = stmt.run(w, q, w.length, src, now);
        if (info && info.changes > 0) added++;
      }
      return added;
    },
    getAllWords: () => {
      const stmt = sqlite.prepare('SELECT id, word, question, letters, source, created_at FROM word_bank ORDER BY word ASC, id ASC');
      return stmt.all().map(row => ({
        id: row.id,
        word: row.word,
        question: row.question,
        letters: Number(row.letters) || String(row.word || '').length,
        source: row.source || '',
        createdAt: Number(row.created_at) || 0
      }));
    },
    deleteWord: id => {
      if (!id) return;
      const stmt = sqlite.prepare('DELETE FROM word_bank WHERE id = ?');
      stmt.run(Number(id));
    }
  };

  // Backfill word_bank from existing rooms if any
  try {
    const existingRooms = sqliteEngine.getAllRooms();
    for (const r of Object.values(existingRooms)) {
      if (r && r.puzzle && Array.isArray(r.puzzle.words)) {
        sqliteEngine.saveWords(r.puzzle.words, r.title || r.code);
      }
    }
  } catch (err) {}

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
let memWords = [];
let memWordId = 1;
if (!sqliteEngine) {
  sqliteEngine = {
    getRoom: code => memRooms[String(code).toUpperCase()] || null,
    getAllRooms: () => ({ ...memRooms }),
    saveRoom: r => { if (r && r.code) memRooms[String(r.code).toUpperCase()] = r; },
    deleteRoom: code => { delete memRooms[String(code).toUpperCase()]; },
    saveWords: (words, source = '') => {
      if (!Array.isArray(words) || !words.length) return 0;
      const now = Date.now();
      const src = String(source || '').slice(0, 80);
      let added = 0;
      for (const item of words) {
        const w = String(item.answer || item.word || '').toUpperCase().replace(/[^A-Z]/g, '');
        const q = String(item.clue || item.question || '').trim();
        if (w.length < 2 || !q) continue;
        if (memWords.some(x => x.word === w && x.question === q)) continue;
        memWords.push({ id: memWordId++, word: w, question: q, letters: w.length, source: src, createdAt: now });
        added++;
      }
      return added;
    },
    getAllWords: () => [...memWords].sort((a, b) => a.word.localeCompare(b.word) || a.id - b.id),
    deleteWord: id => { memWords = memWords.filter(x => x.id !== Number(id)); }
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
    if (r.puzzle && Array.isArray(r.puzzle.words)) {
      await db.saveWords(r.puzzle.words, r.title || r.code);
    }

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
  },

  saveWords: async (words, source = '') => {
    if (!Array.isArray(words) || !words.length) return 0;
    const addedLocal = sqliteEngine.saveWords(words, source);

    if (hasSupabase) {
      const now = Date.now();
      const src = String(source || '').slice(0, 80);
      const seen = new Set();
      const rows = [];
      for (const item of words) {
        const w = String(item.answer || item.word || '').toUpperCase().replace(/[^A-Z]/g, '');
        const q = String(item.clue || item.question || '').trim();
        if (w.length < 2 || !q) continue;
        const key = w + '||' + q;
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({ word: w, question: q, letters: w.length, source: src, created_at: now });
      }
      if (rows.length) {
        try {
          await fetch(`${SUPABASE_URL}/rest/v1/crossword_word_bank?on_conflict=word,question`, {
            method: 'POST',
            headers: {
              ...sbHeaders(),
              'Prefer': 'resolution=ignore-duplicates'
            },
            body: JSON.stringify(rows)
          });
        } catch (e) {
          console.warn('Supabase saveWords error:', e.message);
        }
      }
    }
    return addedLocal;
  },

  getAllWords: async () => {
    if (hasSupabase) {
      try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/crossword_word_bank?select=id,word,question,letters,source,created_at&order=word.asc,id.asc&limit=5000`, {
          headers: sbHeaders()
        });
        if (res.ok) {
          const rows = await res.json();
          if (Array.isArray(rows)) {
            return rows.map(row => ({
              id: Number(row.id),
              word: row.word,
              question: row.question,
              letters: Number(row.letters) || String(row.word || '').length,
              source: row.source || '',
              createdAt: Number(row.created_at) || 0
            }));
          }
        }
      } catch (e) {
        console.warn('Supabase getAllWords error, falling back to local:', e.message);
      }
    }
    return sqliteEngine.getAllWords();
  },

  deleteWord: async id => {
    if (!id) return;
    sqliteEngine.deleteWord(id);
    if (hasSupabase) {
      try {
        await fetch(`${SUPABASE_URL}/rest/v1/crossword_word_bank?id=eq.${encodeURIComponent(String(id))}`, {
          method: 'DELETE',
          headers: sbHeaders()
        });
      } catch (e) {
        console.warn('Supabase deleteWord error:', e.message);
      }
    }
  }
};

module.exports = db;
