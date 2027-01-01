import { defineConfig } from "vitest/config";

// The examples import the package by its name, as anybody who uses it.
const resolve = {
  alias: { "cloud-asset-s3": new URL("src/index.ts", import.meta.url).pathname },
};

export default defineConfig({
  test: {
    projects: [
      {
        resolve,
        test: {
          name: "package",
          include: ["tests/*.test.ts"],
          setupFiles: ["tests/setup.ts"],
          clearMocks: true,
          restoreMocks: true,
        },
      },
      // This one starts the real API with Docker, so "pnpm test" does not run it.
      {
        resolve,
        test: {
          name: "api",
          include: ["tests/real-api/*.test.ts"],
          globalSetup: ["tests/real-api/environment.ts"],
          setupFiles: ["tests/real-api/setup.ts"],
          testTimeout: 120_000,
        },
      },
    ],
  },
});
