import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  forbidOnly: Boolean(process.env.CI),
  workers: 2,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:5531",
    locale: "es-ES",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    launchOptions: { executablePath: process.env.CHROMIUM_EJECUTABLE },
  },
  webServer: {
    command: "node tests/servidor.mjs",
    url: "http://127.0.0.1:5531",
  },
});
