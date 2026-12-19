// TEMPORARY AUTH - replace with real provider
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { isValidRole, normalizeRole, getPermissionsForRole } = require('./rbac.cjs');

const SESSION_COOKIE = 'jal_session';
const SESSION_TTL_SECONDS = 24 * 60 * 60; // 24h expiry
const MAX_USERS = 2000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_MAX_ATTEMPTS = 10;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function safeEqualText(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function publicUser(user, extra = {}) {
  const role = normalizeRole(user.role);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role,
    permissions: getPermissionsForRole(role),
    ...extra,
  };
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try { out[key] = decodeURIComponent(val); } catch { out[key] = val; }
    }
  }
  return out;
}

function signSession(user, secret) {
  const now = Math.floor(Date.now() / 1000);
  const role = normalizeRole(user.role);
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      name: user.name,
      email: user.email,
      role,
      iat: now,
      exp: now + SESSION_TTL_SECONDS,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token, secret) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest();
  let actual;
  try { actual = Buffer.from(sig, 'base64url'); } catch { return null; }
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
  let data;
  try { data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); } catch { return null; }
  if (!data || typeof data.exp !== 'number' || data.exp <= Math.floor(Date.now() / 1000)) return null;
  return data;
}

function formatSessionCookie(token, { secure = false, maxAgeSeconds = SESSION_TTL_SECONDS } = {}) {
  const attrs = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) attrs.push('Secure');
  return attrs.join('; ');
}

function createAuthStore(dataDir, options = {}) {
  const file = path.join(dataDir, 'users.json');
  const secret = options.sessionSecret || process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
  const bootstrapEmail = String(options.bootstrapEmail ?? process.env.TEMP_LOGIN_EMAIL ?? '').trim().toLowerCase();
  const bootstrapPassword = String(options.bootstrapPassword ?? process.env.TEMP_LOGIN_PASSWORD ?? '');
  const loginAttempts = new Map();

  let db = { users: [] };
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(saved.users)) db = { users: saved.users };
  } catch {}

  function persist(next) {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2));
    fs.renameSync(file + '.tmp', file);
    db = next;
  }

  function hasBootstrap() {
    return Boolean(bootstrapEmail && bootstrapPassword);
  }

  function bootstrapUser() {
    return publicUser(
      { id: 'bootstrap', name: 'Demo Admin', email: bootstrapEmail, role: 'admin' },
      { managedByEnv: true }
    );
  }

  function countAdmins() {
    const storedAdmins = db.users.filter(u => normalizeRole(u.role) === 'admin').length;
    return storedAdmins + (hasBootstrap() ? 1 : 0);
  }

  function checkLoginRateLimit(ip) {
    const key = String(ip || 'local');
    const now = Date.now();
    const entry = loginAttempts.get(key);
    if (!entry || now - entry.start > LOGIN_WINDOW_MS) {
      if (loginAttempts.size > 1000) loginAttempts.delete(loginAttempts.keys().next().value);
      loginAttempts.set(key, { start: now, count: 1 });
      return;
    }
    if (entry.count >= LOGIN_MAX_ATTEMPTS) {
      throw Object.assign(new Error('Too many login attempts. Try again in 15 minutes.'), { status: 429 });
    }
    entry.count += 1;
  }

  function signup({ name, email, password }) {
    const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPassword = typeof password === 'string' ? password : '';
    if (cleanName.length < 2 || cleanName.length > 80) {
      throw Object.assign(new Error('Enter your name (2–80 characters).'), { status: 400 });
    }
    if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 160) {
      throw Object.assign(new Error('Enter a valid email address.'), { status: 400 });
    }
    if (rawPassword.length < 8 || rawPassword.length > 128) {
      throw Object.assign(new Error('Password must be at least 8 characters.'), { status: 400 });
    }
    if (db.users.length >= MAX_USERS) {
      throw Object.assign(new Error('Account limit reached on this server.'), { status: 409 });
    }
    if ((bootstrapEmail && cleanEmail === bootstrapEmail) || db.users.some(u => u.email === cleanEmail)) {
      throw Object.assign(new Error('An account with this email already exists.'), { status: 409 });
    }
    // Never accept a role from client input; all new sign-ups start as viewer.
    const user = {
      id: crypto.randomUUID(),
      name: cleanName,
      email: cleanEmail,
      role: 'viewer',
      passwordHash: hashPassword(rawPassword),
      createdAt: new Date().toISOString(),
    };
    persist({ users: [...db.users, user] });
    const pub = publicUser(user);
    return { user: pub, token: signSession(pub, secret) };
  }

  function login({ email, password }, ip) {
    checkLoginRateLimit(ip);
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPassword = typeof password === 'string' ? password : '';
    if (!cleanEmail || !rawPassword) {
      throw Object.assign(new Error('Enter your email and password.'), { status: 400 });
    }
    if (hasBootstrap() && safeEqualText(cleanEmail, bootstrapEmail) && safeEqualText(rawPassword, bootstrapPassword)) {
      const pub = bootstrapUser();
      return { user: pub, token: signSession(pub, secret) };
    }
    const user = db.users.find(u => u.email === cleanEmail);
    if (!user || !verifyPassword(rawPassword, user.passwordHash)) {
      throw Object.assign(new Error('Invalid email or password.'), { status: 401 });
    }
    const pub = publicUser(user);
    return { user: pub, token: signSession(pub, secret) };
  }

  // Re-validate token payload against the live user store so role changes
  // and deletions take effect immediately.
  function getUserFromRequest(req) {
    const cookies = parseCookies(req.headers.cookie);
    const data = verifySession(cookies[SESSION_COOKIE], secret);
    if (!data) return null;
    if (data.sub === 'bootstrap') {
      if (!hasBootstrap() || data.email !== bootstrapEmail) return null;
      return bootstrapUser();
    }
    const user = db.users.find(u => u.id === data.sub);
    if (!user) return null;
    return publicUser(user);
  }

  function listUsers() {
    const stored = db.users.map(u => publicUser(u, { createdAt: u.createdAt, managedByEnv: false }));
    return hasBootstrap() ? [bootstrapUser(), ...stored] : stored;
  }

  function setUserRole(targetId, nextRole, actor) {
    if (!isValidRole(nextRole)) {
      throw Object.assign(new Error('Invalid role. Allowed roles: viewer, reporter, responder, admin.'), { status: 400 });
    }
    if (targetId === 'bootstrap') {
      throw Object.assign(new Error('The bootstrap admin account is managed by environment variables.'), { status: 409 });
    }
    const target = db.users.find(u => u.id === targetId);
    if (!target) {
      throw Object.assign(new Error('User not found.'), { status: 404 });
    }
    if (actor && actor.id === target.id && nextRole !== 'admin') {
      throw Object.assign(new Error('You cannot demote your own admin account.'), { status: 409 });
    }
    if (normalizeRole(target.role) === 'admin' && nextRole !== 'admin' && countAdmins() <= 1) {
      throw Object.assign(new Error('Cannot demote the last remaining admin.'), { status: 409 });
    }
    const updated = { ...target, role: nextRole };
    persist({ users: db.users.map(u => (u.id === targetId ? updated : u)) });
    return publicUser(updated, { createdAt: updated.createdAt, managedByEnv: false });
  }

  function deleteUser(targetId, actor) {
    if (targetId === 'bootstrap') {
      throw Object.assign(new Error('The bootstrap admin account is managed by environment variables.'), { status: 409 });
    }
    const target = db.users.find(u => u.id === targetId);
    if (!target) {
      throw Object.assign(new Error('User not found.'), { status: 404 });
    }
    if (actor && actor.id === target.id) {
      throw Object.assign(new Error('You cannot delete your own account.'), { status: 409 });
    }
    if (normalizeRole(target.role) === 'admin' && countAdmins() <= 1) {
      throw Object.assign(new Error('Cannot delete the last remaining admin.'), { status: 409 });
    }
    persist({ users: db.users.filter(u => u.id !== targetId) });
    return { ok: true, id: targetId };
  }

  return {
    signup,
    login,
    getUserFromRequest,
    listUsers,
    setUserRole,
    deleteUser,
    hasEnvSecret: Boolean(options.sessionSecret || process.env.SESSION_SECRET),
  };
}

module.exports = {
  SESSION_COOKIE,
  createAuthStore,
  formatSessionCookie,
  hashPassword,
  verifyPassword,
  signSession,
  verifySession,
  parseCookies,
};
