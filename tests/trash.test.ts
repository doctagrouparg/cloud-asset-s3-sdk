import { expect, test } from "vitest";
import { makeRoom, takeBack, tellLastChance, throwAway, throwAwayAll } from "../examples/trash.js";
import { cut, error, errorOf, startApi } from "./api.js";

const purgeAt = "2027-01-30T12:00:00.000Z";
const asset = { id: "a1", folderId: "f1", trashedAt: null, purgeAt: null };
const quotas = (state: string) => ({ data: { storageBytes: { used: 9, limit: 10, state } } });

test("an asset goes to the trash, and says until when it can be restored", async () => {
  const { cloud, questions } = await startApi({
    "DELETE /assets/a1": { data: { asset: { ...asset, purgeAt }, result: "APPLIED" } },
    // Its folder was deleted in the meantime.
    "POST /assets/a1/restore": { data: { asset: { ...asset, folderId: null }, result: "PENDING" } },
  });

  expect(await throwAway(cloud, "a1")).toBe(purgeAt);
  expect(await takeBack(cloud, "a1")).toBeNull();
  expect(questions.map(({ route }) => route)).toEqual([
    "DELETE /assets/a1",
    "POST /assets/a1/restore",
  ]);
});

test("many go to the trash at once, and one that does not exist does not stop them", async () => {
  const { cloud, questions } = await startApi({
    "POST /assets/trash": {
      data: [
        { id: "a1", result: "APPLIED" },
        { id: "a2", result: "PENDING" },
        { id: "x1", result: "NOT_FOUND" },
      ],
    },
  });
  expect(await throwAwayAll(cloud, ["a1", "a2", "x1"])).toBe(2);
  expect(questions).toHaveLength(1);
  expect(questions[0]?.body).toEqual({ assetIds: ["a1", "a2", "x1"] });
});

test("what is deleted before comes first, and nobody asks for the rest", async () => {
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
  const soon = inDays(1);
  const { cloud, questions } = await startApi({
    "GET /assets": {
      data: [
        { id: "a1", originalName: "uno.jpg", purgeAt: soon },
        { id: "a2", originalName: "dos.jpg", purgeAt: inDays(20) },
      ],
      meta: { nextCursor: "2" },
    },
  });
  expect(await tellLastChance(cloud, 7)).toEqual([`uno.jpg: hasta ${soon}`]);
  expect(questions.map(({ query }) => query)).toEqual([
    { trashed: "true", sort: "purgeAt", limit: "100" },
  ]);
});

test("the trash is only emptied if there is no room left", async () => {
  const { cloud, questions } = await startApi({
    "GET /usage/quotas": [quotas("OK"), quotas("WARNING")],
    "GET /assets": { data: [{ id: "a1" }, { id: "a2" }] },
    "POST /assets/a1/purge": { data: { id: "a1", result: "APPLIED" } },
    "POST /assets/a2/purge": { data: { id: "a2", result: "PENDING" } },
  });

  expect(await makeRoom(cloud)).toBe(0);
  expect(await makeRoom(cloud)).toBe(2);
  expect(questions.slice(1).map(({ route }) => route)).toEqual([
    "GET /usage/quotas",
    "GET /assets",
    "POST /assets/a1/purge",
    "POST /assets/a2/purge",
  ]);
  expect(questions[2]?.query).toMatchObject({ trashed: "true", status: "READY" });
});

test.each([
  ["one that is not in the trash", error(409, "CONFLICT"), "ConflictError"],
  ["one, with a key that cannot", error(403, "MISSING_SCOPE"), "AuthorizationError"],
  // It could have been done.
  ["one, if the connection is cut,", cut, "NetworkError"],
])("purging %s is an error, and is not repeated", async (_, answer, name) => {
  const { cloud, questions } = await startApi({ "POST /assets/a1/purge": answer });
  expect(await errorOf(cloud.assets.purge("a1"))).toMatchObject({ name });
  expect(questions).toHaveLength(1);
});

test("the one of another project does not exist", async () => {
  const { cloud } = await startApi({
    "DELETE /assets/a9": error(404, "NOT_FOUND"),
    "POST /assets/a9/restore": error(404, "NOT_FOUND"),
    "POST /assets/a9/purge": error(404, "NOT_FOUND"),
  });
  const { assets } = cloud;
  for (const change of [
    () => assets.remove("a9"),
    () => assets.restore("a9"),
    () => assets.purge("a9"),
  ]) {
    expect(await errorOf(change())).toMatchObject({ name: "NotFoundError" });
  }
});
