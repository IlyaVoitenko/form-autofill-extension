import { defineConfig } from '@playwright/test';

const CI = !!process.env.CI;

export default defineConfig({
  testDir: './tests/e2e',
  // Один раз перед всеми тестами собирает тестовую копию расширения.
  globalSetup: './tests/e2e/support/global-setup.js',

  // У каждого теста свой браузер с чистым профилем, поэтому тесты не зависят
  // друг от друга и могут идти параллельно в любом порядке.
  fullyParallel: true,

  // На CI забытый test.only — ошибка, а не «прошёл один тест из ста».
  forbidOnly: CI,
  // Повторы только на CI: локально нестабильный тест должен падать, чтобы его починили.
  retries: CI ? 2 : 0,
  workers: CI ? 2 : undefined,

  timeout: 30_000,
  expect: { timeout: 5_000 },

  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],

  use: {
    // Что смотреть, когда тест упал: npx playwright show-report
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
