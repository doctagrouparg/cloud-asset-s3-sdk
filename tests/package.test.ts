import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";

const manifest = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
) as Record<string, unknown>;

// npm always adds package.json, the README and the license.
test("publishes only the compiled code and what changed in each version", () => {
  expect(manifest.files).toEqual(["dist", "CHANGELOG.md"]);
});

test("the changelog starts with this version, and says from which contract it is made", async () => {
  const [changelog = "", contract = ""] = await Promise.all(
    ["CHANGELOG.md", "contract.json"].map((name) =>
      readFile(new URL(`../${name}`, import.meta.url), "utf8"),
    ),
  );
  const [, latest = ""] = changelog.split(/^## /m);

  expect(latest.split("\n")[0]).toBe(manifest.version);
  expect(latest).toContain(`/${JSON.parse(contract).version}/openapi.json`);
});

test("is installed as cloud-asset-s3, and only in the versions of Node.js that the tests run on", () => {
  expect(manifest.name).toBe("cloud-asset-s3");
  expect(manifest.engines).toEqual({ node: "24.x || 26.x" });
});

test("grants no open license, and says so in its own file", async () => {
  expect(manifest.license).toBe("UNLICENSED");
  const license = await readFile(new URL("../LICENSE", import.meta.url), "utf8");
  expect(license).toContain("no permission is granted");
});

test("declares exact versions of its direct dependencies", () => {
  const declared = { ...(manifest.dependencies ?? {}), ...(manifest.devDependencies ?? {}) };

  for (const [name, version] of Object.entries(declared)) {
    expect(version, name).toMatch(/^\d+\.\d+\.\d+(-[\w.]+)?$/);
  }
});
