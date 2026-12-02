const path = require('node:path');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs/promises');

const buildRenderTest = async ({
  spawn = spawnSync,
  copy = fs.cp,
} = {}) => {
  const root = path.resolve(__dirname, '..');
  const backendDir = path.join(root, 'back-end');
  const frontendDir = path.join(root, 'front-end');
  const frontendDist = path.join(frontendDir, 'dist');
  const backendDist = path.join(backendDir, 'dist');

  const run = (command, args, options, failureMessage) => {
    let result;
    try {
      result = spawn(command, args, options);
    } catch {
      throw new Error(failureMessage);
    }
    if (!result || result.status !== 0) throw new Error(failureMessage);
  };

  run(
    'npm',
    ['ci', '--omit=dev'],
    { cwd: backendDir, env: { ...process.env }, stdio: 'inherit' },
    'npm ci falhou; confira a saída do build',
  );
  run(
    'npm',
    ['ci', '--include=dev'],
    {
      cwd: frontendDir,
      env: { ...process.env, CYPRESS_INSTALL_BINARY: '0' },
      stdio: 'inherit',
    },
    'npm ci falhou; confira a saída do build',
  );
  run(
    'npm',
    ['run', 'build', '--', '--mode', 'production'],
    {
      cwd: frontendDir,
      env: { ...process.env, VITE_API_URL: '/api' },
      stdio: 'inherit',
    },
    'npm run falhou; confira a saída do build',
  );

  await copy(frontendDist, backendDist, { recursive: true });
};

module.exports = { buildRenderTest };

if (require.main === module) {
  buildRenderTest().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
