import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4179";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 45000,
  expect: { timeout: 15000 },
  use: {
    baseURL,
    browserName: "chromium",
    reducedMotion: "reduce",
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    },
  },
  webServer: {
    command: "npm start",
    env: { HOST: "127.0.0.1", PORT: "4179" },
    url: `${baseURL}/health`,
    reuseExistingServer: false,
  },
});
