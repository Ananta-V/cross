// Crossword Rooms: Node server with SQLite and Vercel Serverless compatibility
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');

const PORT = process.env.PORT || 3000;
const clients = {};

const getAdminPassword = () => {
  const raw = process.env.ADMIN_PASSWORD || process.env.ADMIN_PW || '';
  const trimmed = String(raw).trim().replace(/^["']|["']$/g, '');
  return trimmed || 'admin';
};

const checkAdmin = (req, urlObj) => {
  const expected = getAdminPassword();
  let sent = req.headers['x-admin-password'];
  if (!sent && req.headers['authorization']) {
    sent = String(req.headers['authorization']).replace(/^Bearer\s+/i, '');
    try { sent = decodeURIComponent(sent); } catch (e) {}
  }
  if (!sent && urlObj) {
    sent = urlObj.searchParams.get('admin_pw') || urlObj.searchParams.get('pw');
  }

  const cleanSent = String(sent || '').trim().replace(/^["']|["']$/g, '');
  const a = Buffer.from(cleanSent);
  const b = Buffer.from(expected);
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);

  const isEnvSet = Boolean(process.env.ADMIN_PASSWORD || process.env.ADMIN_PW);
  return {
    ok,
    isEnvSet,
    expectedLen: expected.length,
    sentLen: cleanSent.length,
    isDefault: expected === 'admin'
  };
};

const normalizeSettings = raw => {
  const s = raw || {};
  return {
    greenFeedback: s.greenFeedback === undefined ? true : Boolean(s.greenFeedback),
    writeOnce: Boolean(s.writeOnce),
    writeOnceMode: s.writeOnceMode === 'word' ? 'word' : 'letter'
  };
};

const getRoomSettings = r => normalizeSettings(r && r.puzzle && r.puzzle.settings);

const state = r => ({
  code: r.code,
  title: r.title,
  status: r.status,
  startedAt: r.startedAt,
  minutes: r.minutes,
  settings: getRoomSettings(r),
  serverNow: Date.now(),
  players: Object.values(r.players || {}).map(p => ({ name: p.name, score: p.score })).sort((a, b) => b.score - a.score)
});

const push = async code => {
  const r = await db.getRoom(code);
  if (!r) return;
  const s = JSON.stringify(state(r));
  for (const res of clients[code] || []) {
    try { res.write('data: ' + s + '\n\n'); } catch (e) {}
  }
};

const pub = r => {
  const isEnded = r.status === 'ended';
  return {
    ...state(r),
    puzzle: {
      rows: r.puzzle.rows,
      cols: r.puzzle.cols,
      isRevealed: isEnded,
      grid: isEnded ? r.puzzle.grid : r.puzzle.grid.map(s => s.replace(/[A-Z]/g, '#')),
      solutionGrid: isEnded ? r.puzzle.grid : undefined,
      words: r.puzzle.words.map(w => ({
        number: w.number,
        direction: w.direction,
        clue: w.clue,
        row: w.row,
        col: w.col,
        answer: isEnded ? w.answer : '_'.repeat(w.answer.length)
      }))
    }
  };
};

function score(r, entries) {
  let sc = 0;
  const ok = new Set();
  const e = entries || {};
  for (const w of r.puzzle.words) {
    const ks = [];
    let all = true;
    for (let i = 0; i < w.answer.length; i++) {
      const R = w.row + (w.direction === 'down' ? i : 0);
      const C = w.col + (w.direction === 'across' ? i : 0);
      ks.push(R + ',' + C);
      if (String(e[R + ',' + C] || '').toUpperCase() !== w.answer[i]) all = false;
    }
    if (all) {
      sc += w.answer.length;
      ks.forEach(k => ok.add(k));
    }
  }
  return { score: sc, ok: [...ok] };
}

// Background timer ticker (for persistent server)
const roomTimer = setInterval(async () => {
  try {
    const rooms = await db.getAllRooms();
    for (const r of Object.values(rooms)) {
      if (r.status === 'live' && Date.now() >= r.startedAt + r.minutes * 60000) {
        r.status = 'ended';
        await db.saveRoom(r);
        push(r.code);
      }
    }
  } catch (e) {}
}, 1000);
if (roomTimer && roomTimer.unref) roomTimer.unref();

const json = (res, code, o) => {
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*'
  });
  res.end(JSON.stringify(o));
};

const body = req => {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise(ok => {
    let b = '';
    req.on('data', d => {
      b += d;
      if (b.length > 3e6) req.destroy();
    });
    req.on('end', () => {
      try { ok(JSON.parse(b || '{}')); } catch { ok({}); }
    });
  });
};

const handler = async (req, res) => {
  const u = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  let p = u.pathname;
  const m = req.method;

  // Resolve Vercel serverless / rewritten path
  if (p === '/api/index.js' || p === '/api' || p.startsWith('/api/[...path]')) {
    if (u.searchParams.has('path')) {
      const sp = u.searchParams.get('path');
      p = '/api/' + (sp.startsWith('/') ? sp.slice(1) : sp);
    } else if (u.searchParams.has('_rawPath')) {
      p = u.searchParams.get('_rawPath');
    } else if (req.query && req.query.path) {
      const qp = Array.isArray(req.query.path) ? req.query.path.join('/') : req.query.path;
      p = '/api/' + (qp.startsWith('/') ? qp.slice(1) : qp);
    } else if (req.headers['x-forwarded-url']) {
      try {
        p = new URL(req.headers['x-forwarded-url'], 'http://localhost').pathname;
      } catch (e) {}
    } else if (req.headers['x-now-route-matches']) {
      try {
        const matches = new URLSearchParams(req.headers['x-now-route-matches']);
        const match = matches.get('1') || matches.get('path');
        if (match) p = '/api/' + (match.startsWith('/') ? match.slice(1) : match);
      } catch (e) {}
    }
  }

  if (m === 'OPTIONS') {
    res.writeHead(200, {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': '*'
    });
    return res.end();
  }

  // API root / health check
  if ((p === '/api' || p === '/api/' || p === '/api/index.js' || p === '/api/health') && m === 'GET') {
    return json(res, 200, { ok: true, name: 'Crossword Rooms API', db: db.type, time: Date.now() });
  }

  // Public global Word Bank endpoint
  if (p === '/api/words' && m === 'GET') {
    try {
      const rooms = await db.getAllRooms();
      for (const r of Object.values(rooms)) {
        if (r && r.puzzle && Array.isArray(r.puzzle.words)) {
          await db.saveWords(r.puzzle.words, r.title || r.code);
        }
      }
    } catch (e) {}
    const words = await db.getAllWords();
    return json(res, 200, words);
  }

  if (p === '/api/words' && m === 'POST') {
    const b = await body(req);
    if (!Array.isArray(b.words) || b.words.length > 1000) {
      return json(res, 400, { error: 'Expected words array (max 1000)' });
    }
    const added = await db.saveWords(b.words, b.source || 'Direct Add');
    return json(res, 200, { ok: 1, added });
  }

  try {
    // Serve frontend for non-API routes
    if (!p.startsWith('/api/')) {
      const htmlPath = path.join(__dirname, 'public', 'index.html');
      if (fs.existsSync(htmlPath)) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(fs.readFileSync(htmlPath));
      }
    }

    // Admin endpoints
    if (p.startsWith('/api/admin/')) {
      const auth = checkAdmin(req, u);
      if (!auth.ok) {
        const hint = !auth.isEnvSet
          ? "Vercel did NOT supply an ADMIN_PASSWORD environment variable to this deployment! Important: after saving an environment variable in Vercel Settings, you MUST redeploy (Deployments > click '...' > Redeploy) for it to take effect. Until redeployed, the default password is 'admin'."
          : `Password mismatch (configured password length: ${auth.expectedLen}, entered length: ${auth.sentLen}). Make sure there are no accidental spaces or quotes.`;
        return json(res, 401, { error: 'Wrong admin password', hint });
      }

      if (p === '/api/admin/rooms' && m === 'GET') {
        const rooms = await db.getAllRooms();
        const list = Object.values(rooms)
          .sort((a, b) => b.created - a.created)
          .map(r => state(r));
        return json(res, 200, list);
      }

      if (p === '/api/admin/rooms' && m === 'POST') {
        const b = await body(req);
        if (!b.puzzle || !b.puzzle.words || !b.puzzle.grid) {
          return json(res, 400, { error: 'Bad puzzle structure' });
        }
        let code;
        do {
          code = crypto.randomBytes(4).toString('hex').slice(0, 5).toUpperCase();
        } while (await db.getRoom(code));

        const newRoom = {
          code,
          title: String(b.puzzle.title || 'Crossword').slice(0, 80),
          puzzle: { ...b.puzzle, settings: normalizeSettings(b.settings || b.puzzle.settings) },
          minutes: Math.max(1, Math.min(240, Number(b.minutes) || 10)),
          status: 'lobby',
          startedAt: 0,
          created: Date.now(),
          players: {}
        };
        await db.saveRoom(newRoom);
        return json(res, 200, { code });
      }

      const mm = p.match(/^\/api\/admin\/rooms\/(\w+)\/(start|end|delete|settings)$/);
      if (mm && m === 'POST') {
        const code = mm[1].toUpperCase();
        const action = mm[2];
        const r = await db.getRoom(code);
        if (!r) return json(res, 404, { error: 'No room found' });

        if (action === 'settings') {
          const b = await body(req);
          r.puzzle = r.puzzle || {};
          r.puzzle.settings = normalizeSettings({ ...getRoomSettings(r), ...(b || {}) });
          await db.saveRoom(r);
          push(r.code);
          return json(res, 200, { ok: 1, settings: r.puzzle.settings });
        } else if (action === 'start' && r.status === 'lobby') {
          r.status = 'live';
          r.startedAt = Date.now();
          await db.saveRoom(r);
          push(r.code);
        } else if (action === 'end') {
          r.status = 'ended';
          await db.saveRoom(r);
          push(r.code);
        } else if (action === 'delete') {
          r.status = 'deleted';
          push(r.code);
          await db.deleteRoom(r.code);
        }
        return json(res, 200, { ok: 1 });
      }

      if (p === '/api/admin/words' && m === 'GET') {
        try {
          const rooms = await db.getAllRooms();
          for (const r of Object.values(rooms)) {
            if (r && r.puzzle && Array.isArray(r.puzzle.words)) {
              await db.saveWords(r.puzzle.words, r.title || r.code);
            }
          }
        } catch (e) {}
        const words = await db.getAllWords();
        return json(res, 200, words);
      }

      if (p === '/api/admin/words' && m === 'POST') {
        const b = await body(req);
        if (!Array.isArray(b.words)) {
          return json(res, 400, { error: 'Expected words array' });
        }
        const added = await db.saveWords(b.words, b.source || 'Manual');
        return json(res, 200, { ok: 1, added });
      }

      const wm = p.match(/^\/api\/admin\/words\/(\d+)\/delete$/);
      if (wm && m === 'POST') {
        await db.deleteWord(Number(wm[1]));
        return json(res, 200, { ok: 1 });
      }

      return json(res, 404, { error: 'Not found' });
    }

    // Public room endpoints
    const mm = p.match(/^\/api\/rooms\/(\w+)(?:\/(join|answer|events))?$/);
    if (!mm) return json(res, 404, { error: 'Not found' });

    const code = mm[1].toUpperCase();
    const sub = mm[2];
    const r = await db.getRoom(code);
    if (!r) return json(res, 404, { error: 'Room not found' });

    // Room info / state
    if (!sub && m === 'GET') {
      return json(res, 200, r.status === 'lobby' ? state(r) : pub(r));
    }

    // Server-Sent Events (SSE)
    if (sub === 'events') {
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache, no-transform',
        'connection': 'keep-alive',
        'access-control-allow-origin': '*'
      });
      (clients[r.code] = clients[r.code] || new Set()).add(res);
      res.write('data: ' + JSON.stringify(state(r)) + '\n\n');
      const hb = setInterval(() => {
        try { res.write(': hb\n\n'); } catch (e) {}
      }, 15000);
      req.on('close', () => {
        clearInterval(hb);
        clients[r.code] && clients[r.code].delete(res);
      });
      return;
    }

    // Join room
    if (sub === 'join' && m === 'POST') {
      const b = await body(req);
      r.players = r.players || {};
      if (Object.keys(r.players).length >= 500) {
        return json(res, 400, { error: 'Room is full' });
      }
      const pid = crypto.randomBytes(8).toString('hex');
      r.players[pid] = {
        name: String(b.name || 'Player').trim().slice(0, 30) || 'Player',
        score: 0,
        entries: {}
      };
      await db.saveRoom(r);
      push(r.code);
      return json(res, 200, { pid });
    }

    // Submit answers
    if (sub === 'answer' && m === 'POST') {
      const b = await body(req);
      r.players = r.players || {};
      const pl = r.players[b.pid];
      if (!pl) return json(res, 400, { error: 'Join room first' });
      if (r.status !== 'live') {
        if (r.status === 'ended') {
          // If ended, still return score and revealed solution
          const s = score(r, b.entries || pl.entries || {});
          return json(res, 200, { ...s, ended: true, solution: r.puzzle.grid });
        }
        return json(res, 400, { error: 'Game is not live' });
      }
      const settings = getRoomSettings(r);
      const prev = pl.entries || {};
      const next = { ...(b.entries || {}) };
      if (settings.writeOnce) {
        if (settings.writeOnceMode === 'letter') {
          for (const [k, v] of Object.entries(prev)) {
            if (v) next[k] = v;
          }
        } else if (settings.writeOnceMode === 'word') {
          for (const w of (r.puzzle.words || [])) {
            const ks = [];
            let allFilled = true;
            for (let i = 0; i < w.answer.length; i++) {
              const R = w.row + (w.direction === 'down' ? i : 0);
              const C = w.col + (w.direction === 'across' ? i : 0);
              const k = R + ',' + C;
              ks.push(k);
              if (!prev[k]) allFilled = false;
            }
            if (allFilled) {
              ks.forEach(k => { next[k] = prev[k]; });
            }
          }
        }
      }
      const s = score(r, next);
      pl.score = s.score;
      pl.entries = next;
      await db.saveRoom(r);
      push(r.code);
      return json(res, 200, { score: s.score, ok: settings.greenFeedback ? s.ok : [] });
    }

    return json(res, 404, { error: 'Not found' });
  } catch (e) {
    console.error('Server error:', e);
    return json(res, 500, { error: 'Server error' });
  }
};

if (require.main === module) {
  http.createServer(handler).listen(PORT, () => {
    console.log(`Crossword Rooms with SQLite on http://localhost:${PORT} (admin: /admin, password: ${getAdminPassword() === 'admin' ? 'admin (set ADMIN_PASSWORD to change)' : '(custom configured)'})`);
  });
}

module.exports = handler;
