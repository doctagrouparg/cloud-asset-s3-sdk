import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";

const manifest = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
) as Record<string, unknown>;

test("publishes only the compiled code", () => {
  expect(manifest.files).toEqual(["dist"]);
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
