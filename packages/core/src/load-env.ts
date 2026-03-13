import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config as dotenvConfig } from 'dotenv';

export interface LoadMonorepoEnvOptions {
  appRootDir: string;
  workspaceRootDir?: string;
}

export interface LoadMonorepoEnvResult {
  loadedFiles: string[];
  searchedFiles: string[];
}

export const loadMonorepoEnv = (options: LoadMonorepoEnvOptions): LoadMonorepoEnvResult => {
  const workspaceRootDir = options.workspaceRootDir ?? resolve(options.appRootDir, '../..');

  const candidateFiles = [
    resolve(options.appRootDir, '.env.local'),
    resolve(options.appRootDir, '.env'),
    resolve(workspaceRootDir, '.env.local'),
    resolve(workspaceRootDir, '.env')
  ];

  const loadedFiles: string[] = [];
  for (const filePath of candidateFiles) {
    if (!existsSync(filePath)) {
      continue;
    }

    dotenvConfig({
      path: filePath,
      override: false
    });
    loadedFiles.push(filePath);
  }

  return {
    loadedFiles,
    searchedFiles: candidateFiles
  };
};
