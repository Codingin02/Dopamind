import { spawn } from 'node:child_process';

const server = spawn(process.execPath, ['server/server.mjs'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: '3740' },
});

const vite = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

function cleanup() {
  server.kill();
  vite.kill();
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
