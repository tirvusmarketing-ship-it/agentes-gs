import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as dotenvConfig } from 'dotenv';

const dashboardRoot = dirname(fileURLToPath(import.meta.url));
const workspaceRoot = resolve(dashboardRoot, '../..');
const rootEnvPath = resolve(workspaceRoot, '.env');
const rootEnvLocalPath = resolve(workspaceRoot, '.env.local');

if (existsSync(rootEnvPath)) {
  dotenvConfig({ path: rootEnvPath, override: false });
}

if (existsSync(rootEnvLocalPath)) {
  dotenvConfig({ path: rootEnvLocalPath, override: true });
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@gsgroup/ui']
};

export default nextConfig;
