import { readFile } from "node:fs/promises";
import { afterEach, expect, test, vi } from "vitest";

const message = /sólo funciona en Node\.js.*cualquiera podría leer la API key/;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

test("what a bundler puts in a page fails as soon as it is opened, and says why", async () => {
  await expect(import("../src/browser.js")).rejects.toThrow(message);
});

test("a bundler finds there every name of the package", async () => {
  const manifest = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  expect(manifest.exports["."].browser).toBe("./dist/browser.js");

  const names = Object.keys(await import("../src/index.js"));
  const page = await readFile(new URL("../src/browser.ts", import.meta.url), "utf8");
  const there = [...page.matchAll(/^export const (\w+)/gm)].map(([, name]) => name);
  expect(there.toSorted()).toEqual(names.toSorted());
});

test("without a bundler it fails too", async () => {
  const { process: real } = globalThis;
  vi.stubGlobal("process", { ...real, versions: {} });

  await expect(import("../src/index.js")).rejects.toThrow(message);
});
