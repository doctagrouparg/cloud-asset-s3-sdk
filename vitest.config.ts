import { defineConfig } from "vitest/config";

export default defineConfig({
  // The examples import the package by its name, as anybody who uses it.
  resolve: { alias: { "cloud-asset-s3": new URL("src/index.ts", import.meta.url).pathname } },
  test: { setupFiles: ["tests/setup.ts"], clearMocks: true, restoreMocks: true },
});
