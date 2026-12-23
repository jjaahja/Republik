import { defineConfig } from "@playwright/test";

/** Jede Bildschirmgröße spielt in einer eigenen, frischen Welt: gleicher Build, eigener Speicher, eigener Port. */
const GROESSEN = [
  { name: "handy-360", port: 5181, viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true },
  { name: "pc-1280", port: 5182, viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false },
];

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  timeout: 150_000,
  expect: { timeout: 15_000 },
  workers: 2,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
  },
  projects: GROESSEN.map(({ name, port, ...use }) => ({ name, use: { ...use, baseURL: `http://localhost:${port}` } })),
  webServer: GROESSEN.map(({ port }) => ({
    command: `node scripts/testserver.ts ${port} --neu`,
    url: `http://localhost:${port}/api/status`,
    timeout: 60_000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: "SIGTERM" as const, timeout: 5000 },
  })),
});
