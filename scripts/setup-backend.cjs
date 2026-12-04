const { spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const windows = process.platform === 'win32';
const python = path.join(root, '.venv', windows ? 'Scripts/python.exe' : 'bin/python');
function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error || result.status !== 0) {
    console.error(result.error?.message || 'Python setup did not complete.');
    process.exit(1);
  }
}
if (!existsSync(python)) {
  const command = process.env.JAL_PYTHON || (windows ? 'py' : 'python3');
  const prefix = windows && !process.env.JAL_PYTHON ? ['-3'] : [];
  run(command, [...prefix, '-c', 'import sys; assert sys.version_info >= (3,11), "Install Python 3.11 or newer."']);
  run(command, [...prefix, '-m', 'venv', '.venv']);
}
run(python, ['-m', 'ensurepip', '--upgrade']);
run(python, ['-m', 'pip', 'install', '-r', 'backend/requirements.txt']);
console.log('Backend dependencies ready. Run npm start.');
