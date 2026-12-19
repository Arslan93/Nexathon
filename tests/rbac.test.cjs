// TEMPORARY AUTH - replace with real provider
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function startEnv() {
  const mockRisk = http.createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, path: req.url, method: req.method, body: body ? JSON.parse(body) : null }));
  });
  await new Promise(resolve => mockRisk.listen(0, '127.0.0.1', resolve));

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jal-rbac-test-'));
  const child = spawn(process.execPath, ['server.cjs'], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      PORT: '0',
      JAL_DATA_DIR: dataDir,
      RISK_API_URL: `http://127.0.0.1:${mockRisk.address().port}`,
      AUTH_ENABLED: 'true',
      SESSION_SECRET: 'rbac-test-hmac-secret-not-for-production',
      TEMP_LOGIN_EMAIL: 'admin@example.com',
      TEMP_LOGIN_PASSWORD: 'AdminPassword123',
    },
  });

  const base = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Gateway timeout')), 5000);
    child.stdout.on('data', chunk => {
      const m = String(chunk).match(/http:\/\/localhost:\d+/);
      if (m) { clearTimeout(timer); resolve(m[0]); }
    });
    child.on('error', reject);
  });

  return {
    base,
    dataDir,
    stop: () => {
      child.kill();
      mockRisk.closeAllConnections();
      mockRisk.close();
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

const cookieFrom = res => (res.headers.get('set-cookie') || '').split(';')[0];
const req = (base, p, { method = 'GET', cookie, body, ip = '10.1.0.1' } = {}) =>
  fetch(base + p, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      'X-Forwarded-For': ip,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

test('RBAC: role hierarchy, privilege escalation prevention, immediate re-validation, 401 vs 403, and last-admin protection', async t => {
  const env = await startEnv();
  t.after(env.stop);
  const { base } = env;

  const sampleReport = { lat: 22.75, lng: 75.89, category: 'Waterlogging', severity: 'high', note: 'Water across road', observed: true };

  // 1. Unauthenticated requests get 401 (never 403)
  assert.equal((await req(base, '/api/segments?horizon=0')).status, 401);
  assert.equal((await req(base, '/api/reports', { method: 'POST', body: sampleReport })).status, 401);
  assert.equal((await req(base, '/api/admin/users')).status, 401);

  // 2. Client cannot self-assign admin role on signup
  const up = await req(base, '/api/auth/signup', {
    method: 'POST',
    body: { name: 'Alice', email: 'alice@example.com', password: 'AlicePassword1', role: 'admin' },
  });
  assert.equal(up.status, 201);
  const aliceCookie = cookieFrom(up);
  const aliceData = (await up.json()).user;
  assert.equal(aliceData.role, 'viewer');

  // Verify /api/auth/me returns name, email, role, permissions
  const me = await (await req(base, '/api/auth/me', { cookie: aliceCookie })).json();
  assert.equal(me.name, 'Alice');
  assert.equal(me.email, 'alice@example.com');
  assert.equal(me.role, 'viewer');
  assert.ok(Array.isArray(me.permissions) && me.permissions.includes('map:view'));
  assert.ok(!me.permissions.includes('observation:create'));

  // 3. VIEWER: can view maps/routes/live, denied observation:create (403 + required_role)
  assert.equal((await req(base, '/api/segments?horizon=0', { cookie: aliceCookie })).status, 200);
  assert.equal((await req(base, '/api/risk/routes', { method: 'POST', cookie: aliceCookie, body: {} })).status, 200);
  assert.equal((await req(base, '/api/state', { cookie: aliceCookie })).status, 200);
  const vDeny = await req(base, '/api/reports', { method: 'POST', cookie: aliceCookie, body: sampleReport });
  assert.equal(vDeny.status, 403);
  assert.equal((await vDeny.json()).required_role, 'reporter');
  assert.equal((await req(base, '/api/health', { cookie: aliceCookie })).status, 403);
  assert.equal((await req(base, '/admin/users', { cookie: aliceCookie })).status, 403);

  // 4. Bootstrap login is always ADMIN
  const adminLogin = await req(base, '/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@example.com', password: 'AdminPassword123' },
    ip: '10.1.0.2',
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = cookieFrom(adminLogin);
  assert.equal((await adminLogin.json()).user.role, 'admin');
  assert.equal((await req(base, '/admin/users', { cookie: adminCookie })).status, 200);

  // Invalid role value rejected
  assert.equal((await req(base, `/api/admin/users/${aliceData.id}/role`, { method: 'PATCH', cookie: adminCookie, body: { role: 'superadmin' } })).status, 400);

  // 5. Promote Alice -> REPORTER (takes effect immediately on existing cookie!)
  assert.equal((await req(base, `/api/admin/users/${aliceData.id}/role`, { method: 'PATCH', cookie: adminCookie, body: { role: 'reporter' } })).status, 200);
  const created = await req(base, '/api/reports', { method: 'POST', cookie: aliceCookie, body: sampleReport });
  assert.equal(created.status, 201);
  const reportId = (await created.json()).id;

  const rDenyReview = await req(base, `/api/reports/${reportId}`, { method: 'PATCH', cookie: aliceCookie, body: { status: 'verified' } });
  assert.equal(rDenyReview.status, 403);
  assert.equal((await rDenyReview.json()).required_role, 'responder');

  const rDenyClose = await req(base, '/api/risk/segments/osm-1/status', { method: 'PATCH', cookie: aliceCookie, body: { status: 'closed', revision: 'r0' } });
  assert.equal(rDenyClose.status, 403);
  assert.equal((await rDenyClose.json()).required_role, 'responder');

  // 6. Promote Alice -> RESPONDER (can review + create/remove closures, denied admin actions)
  assert.equal((await req(base, `/api/admin/users/${aliceData.id}/role`, { method: 'PATCH', cookie: adminCookie, body: { role: 'responder' } })).status, 200);
  assert.equal((await req(base, `/api/reports/${reportId}`, { method: 'PATCH', cookie: aliceCookie, body: { status: 'verified' } })).status, 200);
  assert.equal((await req(base, '/api/risk/segments/osm-1/status', { method: 'PATCH', cookie: aliceCookie, body: { status: 'closed', revision: 'r0' } })).status, 200);
  assert.equal((await req(base, '/api/risk/segments/osm-1/status', { method: 'PATCH', cookie: aliceCookie, body: { status: 'unverified', revision: 'r1' } })).status, 200);

  const respDenyStatus = await req(base, '/api/risk/health', { cookie: aliceCookie });
  assert.equal(respDenyStatus.status, 403);
  assert.equal((await respDenyStatus.json()).required_role, 'admin');

  const respDenyUsers = await req(base, '/api/admin/users', { cookie: aliceCookie });
  assert.equal(respDenyUsers.status, 403);
  assert.equal((await respDenyUsers.json()).required_role, 'admin');

  // 7. Promote Alice -> ADMIN (can access status + user management; cannot demote/delete self or bootstrap)
  assert.equal((await req(base, `/api/admin/users/${aliceData.id}/role`, { method: 'PATCH', cookie: adminCookie, body: { role: 'admin' } })).status, 200);
  assert.equal((await req(base, '/api/risk/health', { cookie: aliceCookie })).status, 200);
  assert.equal((await req(base, '/api/health', { cookie: aliceCookie })).status, 200);
  assert.equal((await req(base, '/api/admin/users', { cookie: aliceCookie })).status, 200);

  assert.equal((await req(base, `/api/admin/users/${aliceData.id}/role`, { method: 'PATCH', cookie: aliceCookie, body: { role: 'viewer' } })).status, 409);
  assert.equal((await req(base, `/api/admin/users/${aliceData.id}`, { method: 'DELETE', cookie: aliceCookie })).status, 409);
  assert.equal((await req(base, '/api/admin/users/bootstrap/role', { method: 'PATCH', cookie: aliceCookie, body: { role: 'viewer' } })).status, 409);
  assert.equal((await req(base, '/api/admin/users/bootstrap', { method: 'DELETE', cookie: aliceCookie })).status, 409);

  // 8. Deleting a user immediately invalidates their active session
  assert.equal((await req(base, `/api/admin/users/${aliceData.id}`, { method: 'DELETE', cookie: adminCookie })).status, 200);
  assert.equal((await req(base, '/api/segments?horizon=0', { cookie: aliceCookie })).status, 401);
});

test('RBAC: last remaining stored admin cannot be demoted or deleted (without bootstrap)', async t => {
  const { createAuthStore } = require('../auth.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jal-last-admin-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const store = createAuthStore(dir, { sessionSecret: 's', bootstrapEmail: '', bootstrapPassword: '' });
  const { user: a } = store.signup({ name: 'Only Admin', email: 'only@example.com', password: 'Password123' });
  // Directly promote in store to simulate single remaining admin (bootstrap disabled)
  const file = path.join(dir, 'users.json');
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  raw.users[0].role = 'admin';
  fs.writeFileSync(file, JSON.stringify(raw, null, 2));

  const reloaded = createAuthStore(dir, { sessionSecret: 's', bootstrapEmail: '', bootstrapPassword: '' });
  const otherAdminActor = { id: 'system-check', role: 'admin' };
  assert.throws(() => reloaded.setUserRole(a.id, 'viewer', otherAdminActor), /last remaining admin/i);
  assert.throws(() => reloaded.deleteUser(a.id, otherAdminActor), /last remaining admin/i);
});
