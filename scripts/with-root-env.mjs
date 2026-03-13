import { existsSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const parseAndApplyEnvFile = (filePath, override) => {
  if (!existsSync(filePath)) {
    return;
  }

  const raw = readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex < 1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!override && process.env[key] !== undefined) {
      continue;
    }

    process.env[key] = value;
  }
};

const rootDir = process.cwd();
parseAndApplyEnvFile(resolve(rootDir, '.env'), false);
parseAndApplyEnvFile(resolve(rootDir, '.env.local'), true);

const [command, ...args] = process.argv.slice(2);
if (!command) {
  // eslint-disable-next-line no-console
  console.error('Usage: node scripts/with-root-env.mjs <command> [...args]');
  process.exit(1);
}

const commandParts =
  process.platform === 'win32'
    ? ['cmd.exe', ['/d', '/s', '/c', command, ...args]]
    : [command, args];

const child = spawn(commandParts[0], commandParts[1], {
  stdio: 'inherit',
  env: process.env,
  shell: false
});

child.on('error', (error) => {
  // eslint-disable-next-line no-console
  console.error(error.message);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 1);
});
