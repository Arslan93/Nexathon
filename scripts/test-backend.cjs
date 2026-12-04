const { spawnSync } = require('node:child_process');
const path = require('node:path');
const root = path.join(__dirname, '..');
const python = path.join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const result = spawnSync(python, ['-m', 'pytest', 'backend/tests', '-q'], { cwd: root, stdio: 'inherit' });
if (result.error) console.error('Run npm run setup first.', result.error.message);
process.exitCode = result.status ?? 1;
