import { spawnSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { expect, test } from "vitest";

const read = (path: string) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const operationIn = /"((?:GET|HEAD|POST|PUT|PATCH|DELETE) \/[^"]*)"/g;
const operationsOf = (code: string) => [...code.matchAll(operationIn)].map(([, name = ""]) => name);

// src/api.ts is what the contract says: "pnpm run lint" fails if it is not.
const contract = operationsOf(await read("src/api.ts"));
const files = (await readdir(new URL("../src", import.meta.url))).filter(
  (name) => name.endsWith(".ts") && name !== "api.ts",
);
const covered = new Set(
  (await Promise.all(files.map((name) => read(`src/${name}`)))).flatMap(operationsOf),
);
const { pending } = JSON.parse(await read("contract.json")) as { pending: Record<string, string> };

test("every operation of the API has its method, or its ticket", () => {
  expect(contract.length).toBeGreaterThan(50);
  // This package does not sign in: it has its API key. Nothing else can be left out.
  const missing = contract.filter(
    (name) => !name.includes(" /auth/") && !covered.has(name) && !(name in pending),
  );
  expect(missing, "Write its method, or add it to contract.json with its ticket").toEqual([]);
});

test("nothing is pending if it is already done, or if it is not in the API", () => {
  for (const [name, ticket] of Object.entries(pending)) {
    expect(contract).toContain(name);
    expect(covered).not.toContain(name);
    expect(ticket).toMatch(/^CAS3-\d+$/);
  }
});

test("while something is pending, there is no version", async () => {
  const { scripts } = JSON.parse(await read("package.json"));
  expect(scripts.prepublishOnly).toBe("node scripts/check-release.ts");

  const { status, stderr } = spawnSync(process.execPath, ["scripts/check-release.ts"], {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
  });
  expect(status).toBe(Object.keys(pending).length > 0 ? 1 : 0);
  for (const name of Object.keys(pending)) expect(stderr).toContain(name);
});
