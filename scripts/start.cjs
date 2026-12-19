const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const python = process.env.JAL_PYTHON || path.join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
if (!existsSync(python)) {
  console.error('Phase 03 needs Python 3.12+ and the local backend environment. Run npm run setup once (and after upgrades), then npm start.');
  process.exit(1);
}
const webPort = String(process.env.PORT || '3000');
const riskPort = process.env.RISK_PORT || (webPort === '8000' ? '8001' : '8000');
const env = { ...process.env, RISK_API_URL: process.env.RISK_API_URL || `http://127.0.0.1:${riskPort}` };
const children = [
  spawn(python, ['-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', riskPort], { cwd: root, env, stdio: 'inherit' }),
  spawn(process.execPath, ['server.cjs'], { cwd: root, env, stdio: 'inherit' }),
];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  children.forEach(child => child.kill('SIGTERM'));
}
children.forEach(child => {
  child.on('error', error => { console.error(error.message); stop(1); });
  child.on('exit', code => { if (!stopping) stop(code || 1); });
});
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
