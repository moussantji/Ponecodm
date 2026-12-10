'use strict';
/** Authentification administrateur : sessions, hachage, CSRF, verrouillage. */
const crypto = require('crypto');
const { all, one, exec, now, uid } = require('./db');
const settings = require('./settings');

const COOKIE = 'fs_sess';
const IDLE_DEFAULT = 30;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored) return false;
  const parts = String(stored).split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hash] = parts;
  const calc = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 });
  const expected = Buffer.from(hash, 'hex');
  return expected.length === calc.length && crypto.timingSafeEqual(expected, calc);
}

function passwordIssues(pw, confirm) {
  const out = [];
  if (!pw || String(pw).length < 10) out.push('Le mot de passe doit contenir au moins 10 caractères.');
  if (pw && !/[A-Za-z]/.test(pw)) out.push('Le mot de passe doit contenir au moins une lettre.');
  if (pw && !/[0-9]/.test(pw)) out.push('Le mot de passe doit contenir au moins un chiffre.');
  if (confirm !== undefined && pw !== confirm) out.push('Les deux mots de passe ne correspondent pas.');
  return out;
}

function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function idleMinutes() {
  const v = parseInt(settings.get('session_idle_minutes', '30'), 10);
  return Number.isFinite(v) && v >= 5 ? v : IDLE_DEFAULT;
}

function createSession(userId, req) {
  const id = crypto.randomBytes(32).toString('hex');
  const csrf = crypto.randomBytes(24).toString('hex');
  const t = now();
  const expires = new Date(Date.now() + idleMinutes() * 60000).toISOString();
  exec(
    `INSERT INTO sessions (id, user_id, csrf_token, ip, user_agent, created_at, last_seen_at, expires_at)
     VALUES (?,?,?,?,?,?,?,?)`,
    [id, userId, csrf, req.ip || '', String(req.get('user-agent') || '').slice(0, 250), t, t, expires]
  );
  return { id, csrf };
}

function destroySession(id) {
  if (id) exec('DELETE FROM sessions WHERE id = ?', [id]);
}

function purgeExpired() {
  exec('DELETE FROM sessions WHERE expires_at < ?', [now()]);
}

const permsCache = new Map();
function permissionsOf(user) {
  if (!user) return new Set();
  if (permsCache.has(user.id)) return permsCache.get(user.id);
  const rows = all(
    `SELECT p.code FROM permissions p
       JOIN role_permissions rp ON rp.permission_id = p.id
       JOIN users u ON u.role_id = rp.role_id
      WHERE u.id = ?
     UNION
     SELECT p.code FROM permissions p
       JOIN user_permissions up ON up.permission_id = p.id
      WHERE up.user_id = ?`,
    [user.id, user.id]
  );
  const set = new Set(rows.map((r) => r.code));
  permsCache.set(user.id, set);
  return set;
}
function clearPermCache(userId) {
  if (userId) permsCache.delete(userId); else permsCache.clear();
}

function can(user, code) {
  if (!user) return false;
  if (user.role_code === 'super_admin') return true;
  return permissionsOf(user).has(code);
}

/** Middleware : charge l'utilisateur connecté + CSRF. */
function sessionMiddleware(req, res, next) {
  req.cookies = parseCookies(req.headers.cookie || '');
  req.sid = req.cookies[COOKIE] || null;
  req.user = null;
  req.csrf = '';
  if (req.sid) {
    const s = one('SELECT * FROM sessions WHERE id = ?', [req.sid]);
    if (s && new Date(s.expires_at).getTime() > Date.now()) {
      const u = one(
        `SELECT u.*, r.code AS role_code, r.name AS role_name
           FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ? AND u.is_active = 1`,
        [s.user_id]
      );
      if (u) {
        req.user = u;
        req.csrf = s.csrf_token;
        // prolonge la session (glissante)
        exec('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?', [
          now(), new Date(Date.now() + idleMinutes() * 60000).toISOString(), s.id,
        ]);
      } else {
        destroySession(s.id);
      }
    } else if (s) {
      destroySession(s.id);
    }
  }
  next();
}

function setSessionCookie(res, sid, secure) {
  const maxAge = idleMinutes() * 60;
  res.append('Set-Cookie', `${COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
}
function clearSessionCookie(res) {
  res.append('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

/** Anti-bruteforce : clé = email+ip, fenêtre glissante en base. */
function rateLimit(key, limit, windowMinutes) {
  const k = key.slice(0, 200);
  const row = one('SELECT * FROM rate_limits WHERE key = ?', [k]);
  const nowMs = Date.now();
  if (!row) {
    exec('INSERT INTO rate_limits (key, count, window_start) VALUES (?,?,?)', [k, 1, now()]);
    return { allowed: true, remaining: limit - 1 };
  }
  const start = new Date(row.window_start).getTime();
  if (nowMs - start > windowMinutes * 60000) {
    exec('UPDATE rate_limits SET count = 1, window_start = ? WHERE key = ?', [now(), k]);
    return { allowed: true, remaining: limit - 1 };
  }
  if (row.count >= limit) {
    return { allowed: false, remaining: 0, retryAfter: Math.ceil((windowMinutes * 60000 - (nowMs - start)) / 60000) };
  }
  exec('UPDATE rate_limits SET count = count + 1 WHERE key = ?', [k]);
  return { allowed: true, remaining: limit - row.count - 1 };
}
function resetRateLimit(key) { exec('DELETE FROM rate_limits WHERE key = ?', [key]); }

function logActivity(req, action, target = '', details = '') {
  exec(
    'INSERT INTO activity_logs (id, user_id, user_name, action, target, details, ip, created_at) VALUES (?,?,?,?,?,?,?,?)',
    [uid(), req.user ? req.user.id : null, req.user ? req.user.full_name : 'système',
      action, String(target).slice(0, 200), String(details || '').slice(0, 2000), req.ip || '', now()]
  );
}

/** Super administrateurs actifs (garantie : au moins un). */
function activeSuperAdmins() {
  return all(`SELECT u.* FROM users u JOIN roles r ON r.id=u.role_id WHERE r.code='super_admin' AND u.is_active=1`);
}

module.exports = {
  hashPassword, verifyPassword, passwordIssues, parseCookies,
  createSession, destroySession, purgeExpired, sessionMiddleware,
  setSessionCookie, clearSessionCookie, can, permissionsOf, clearPermCache,
  rateLimit, resetRateLimit, logActivity, activeSuperAdmins, idleMinutes, COOKIE,
};
