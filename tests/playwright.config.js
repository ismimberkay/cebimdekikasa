const { defineConfig, devices } = require('@playwright/test');
const path = require('path');

const PORT = Number(process.env.PORT || 8770);
const APP_DIR = path.resolve(process.env.APP_DIR || path.join(__dirname, '..'));

module.exports = defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  timeout: 45000,
  expect: { timeout: 7000 },
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: process.env.PW_JSON || 'test-results/results.json' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    acceptDownloads: true,
    actionTimeout: 10000,
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome']
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: `python -m http.server ${PORT} --bind 127.0.0.1 --directory "${APP_DIR}"`,
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: false,
    timeout: 20000,
    stdout: 'ignore',
    stderr: 'ignore'
  }
});
