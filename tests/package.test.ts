import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";

const manifest = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
) as Record<string, unknown>;

test("publishes only the compiled code", () => {
  expect(manifest.files).toEqual(["dist"]);
});

test("is installed as cloud-asset-s3, and only in the versions of Node.js that the tests run on", () => {
  expect(manifest.name).toBe("cloud-asset-s3");
  expect(manifest.engines).toEqual({ node: "24.x || 26.x" });
});

test("grants no open license", () => {
  expect(manifest.license).toBe("UNLICENSED");
});

test("declares exact versions of its direct dependencies", () => {
  const declared = { ...(manifest.dependencies ?? {}), ...(manifest.devDependencies ?? {}) };

  for (const [name, version] of Object.entries(declared)) {
    expect(version, name).toMatch(/^\d+\.\d+\.\d+(-[\w.]+)?$/);
  }
});
