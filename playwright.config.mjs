import { defineConfig } from '@playwright/test'
import { mkdtempSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const port = process.env.ATLAS_TEST_PORT || '4387',
  url = 'http://127.0.0.1:' + port,
  edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: url,
    launchOptions: { executablePath: existsSync(edge) ? edge : undefined },
  },
  webServer: {
    command: 'node server/main.mjs',
    url: url + '/api/state',
    env: {
      PORT: port,
      ATLAS_DATA: mkdtempSync(join(tmpdir(), 'atlas-browser-')),
    },
  },
})
