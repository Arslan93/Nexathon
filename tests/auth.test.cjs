// TEMPORARY AUTH - replace with real provider
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function startServer(extraEnv) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jal-auth-test-'));
  const child = spawn(process.execPath, ['server.cjs'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: '0', JAL_DATA_DIR: dataDir, ...extraEnv },
  });
  const base = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server startup timed out')), 5000);
    child.stdout.on('data', chunk => {
      const m = String(chunk).match(/http:\/\/localhost:\d+/);
      if (m) { clearTimeout(timer); resolve(m[0]); }
    });
    child.on('error', reject);
    child.on('exit', code => { clearTimeout(timer); if (code) reject(new Error(`Exited ${code}`)); });
  });
  return {
    base,
    dataDir,
    stop: () => {
      child.kill();
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

function cookieHeader(res) {
  const setCookie = res.headers.get('set-cookie') || '';
  return setCookie.split(';')[0];
}

test('temporary auth gate: redirect, 401, signup, duplicate, login, wrong password, bootstrap, logout and rate limit', async t => {
  const srv = await startServer({
    AUTH_ENABLED: 'true',
    SESSION_SECRET: 'test-only-hmac-secret-value-not-for-prod',
    TEMP_LOGIN_EMAIL: 'demo@example.com',
    TEMP_LOGIN_PASSWORD: 'DemoPassword123',
  });
  t.after(srv.stop);

  // Public paths remain accessible
  assert.equal((await fetch(srv.base + '/healthz')).status, 200);
  const loginPage = await fetch(srv.base + '/login');
  assert.equal(loginPage.status, 200);
  assert.match(await loginPage.text(), /JalRakshak/);
  assert.equal((await fetch(srv.base + '/brand/icon.svg')).status, 200);

  // Protected routes are gated
  const gatedHtml = await fetch(srv.base + '/', { redirect: 'manual' });
  assert.equal(gatedHtml.status, 302);
  assert.equal(gatedHtml.headers.get('location'), '/login');

  const gatedApi = await fetch(srv.base + '/api/state');
  assert.equal(gatedApi.status, 401);
  assert.match((await gatedApi.json()).error, /Authentication required/);

  // Sign up new user
  const signup = await fetch(srv.base + '/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test User', email: 'User@Example.com', password: 'StrongPassword9' }),
  });
  assert.equal(signup.status, 201);
  const setCookie = signup.headers.get('set-cookie') || '';
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  const cookie = cookieHeader(signup);
  assert.equal((await signup.json()).user.email, 'user@example.com');

  // Password is never stored in plain text
  const usersRaw = fs.readFileSync(path.join(srv.dataDir, 'users.json'), 'utf8');
  assert.doesNotMatch(usersRaw, /StrongPassword9/);

  // Duplicate email rejected
  const dup = await fetch(srv.base + '/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Other', email: 'user@example.com', password: 'AnotherPassword9' }),
  });
  assert.equal(dup.status, 409);

  // Authenticated requests pass gate
  assert.equal((await fetch(srv.base + '/api/state', { headers: { Cookie: cookie } })).status, 200);
  const me = await (await fetch(srv.base + '/api/auth/me', { headers: { Cookie: cookie } })).json();
  assert.equal(me.user.name, 'Test User');

  // Wrong password rejected
  const wrong = await fetch(srv.base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.2' },
    body: JSON.stringify({ email: 'user@example.com', password: 'WrongPassword1' }),
  });
  assert.equal(wrong.status, 401);

  // Valid login succeeds
  const login = await fetch(srv.base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.2' },
    body: JSON.stringify({ email: 'user@example.com', password: 'StrongPassword9' }),
  });
  assert.equal(login.status, 200);
  assert.ok(cookieHeader(login).startsWith('jal_session='));

  // Bootstrap account works without being stored in users.json
  const boot = await fetch(srv.base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.3' },
    body: JSON.stringify({ email: 'demo@example.com', password: 'DemoPassword123' }),
  });
  assert.equal(boot.status, 200);
  assert.equal((await boot.json()).user.id, 'bootstrap');

  // Logout clears cookie and redirects
  const out = await fetch(srv.base + '/logout', { redirect: 'manual' });
  assert.equal(out.status, 302);
  assert.equal(out.headers.get('location'), '/login');
  assert.match(out.headers.get('set-cookie') || '', /Max-Age=0/);

  // Rate limit triggers after 10 attempts per IP in 15 min
  let limited = 0;
  for (let i = 0; i < 11; i++) {
    const r = await fetch(srv.base + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.99' },
      body: JSON.stringify({ email: 'user@example.com', password: 'bad' }),
    });
    limited = r.status;
  }
  assert.equal(limited, 429);
});

test('temporary auth gate is skipped when AUTH_ENABLED=false', async t => {
  const srv = await startServer({ AUTH_ENABLED: 'false' });
  t.after(srv.stop);
  assert.equal((await fetch(srv.base + '/api/state')).status, 200);
});
