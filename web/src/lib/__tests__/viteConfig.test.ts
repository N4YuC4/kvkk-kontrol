import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ConfigEnv, ProxyOptions, UserConfig } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

async function loadResolvedConfig(mode = 'development'): Promise<UserConfig> {
  vi.resetModules();
  const mod = await import('../../../vite.config');
  const exported = mod.default as
    | UserConfig
    | ((env: ConfigEnv) => UserConfig | Promise<UserConfig>);
  if (typeof exported === 'function') {
    return await exported({ mode, command: 'serve', isSsrBuild: false, isPreview: false });
  }
  return exported;
}

describe('vite.config.ts loadEnv proxy configuration', () => {
  const originalCwd = process.cwd();
  const originalApiBaseUrl = process.env.API_BASE_URL;
  const originalApiInternalKey = process.env.API_INTERNAL_KEY;
  const tempDirs: string[] = [];

  beforeEach(() => {
    delete process.env.API_BASE_URL;
    delete process.env.API_INTERNAL_KEY;
  });

  afterEach(() => {
    process.chdir(originalCwd);
    if (originalApiBaseUrl === undefined) {
      delete process.env.API_BASE_URL;
    } else {
      process.env.API_BASE_URL = originalApiBaseUrl;
    }
    if (originalApiInternalKey === undefined) {
      delete process.env.API_INTERNAL_KEY;
    } else {
      process.env.API_INTERNAL_KEY = originalApiInternalKey;
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('loads API_BASE_URL and API_INTERNAL_KEY from .env.local via loadEnv', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kvkk-vite-config-'));
    tempDirs.push(tempDir);
    fs.writeFileSync(
      path.join(tempDir, '.env.local'),
      'API_BASE_URL=http://127.0.0.1:9123\nAPI_INTERNAL_KEY=test-secret\n',
      'utf8',
    );

    process.chdir(tempDir);
    const config = await loadResolvedConfig('development');
    const apiProxy = config.server?.proxy?.['/api'] as ProxyOptions | undefined;

    expect(apiProxy).toBeDefined();
    expect(apiProxy?.target).toBe('http://127.0.0.1:9123');
    expect(apiProxy?.headers).toEqual({ 'X-Internal-Key': 'test-secret' });
  });

  it('falls back to 127.0.0.1:8000 and omits X-Internal-Key when env vars are unset or blank', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kvkk-vite-config-empty-'));
    tempDirs.push(tempDir);
    fs.writeFileSync(path.join(tempDir, '.env.local'), 'API_INTERNAL_KEY=   \n', 'utf8');

    process.chdir(tempDir);
    const config = await loadResolvedConfig('development');
    const apiProxy = config.server?.proxy?.['/api'] as ProxyOptions | undefined;

    expect(apiProxy).toBeDefined();
    expect(apiProxy?.target).toBe('http://127.0.0.1:8000');
    expect(apiProxy?.headers).toBeUndefined();
  });
});
