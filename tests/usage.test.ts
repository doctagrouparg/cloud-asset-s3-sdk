import { expect, test } from "vitest";
import { allowLongerVideos } from "../examples/settings.js";
import { addUp, giveMoreRoom, tellQuotas } from "../examples/usage.js";
import { error, errorOf, type Question, startApi } from "./api.js";

const updatedAt = "2026-12-26T12:00:00.000Z";
const quotas = {
  storageBytes: { used: 85, limit: 100, state: "WARNING" },
  assets: { used: 3, limit: 1_000, state: "OK" },
  videoMinutes: { used: 60, limit: 60, state: "EXCEEDED", resetsAt: updatedAt },
  updatedAt,
};

test("the quotas that are running out are told", async () => {
  const { cloud } = await startApi({ "GET /usage/quotas": { data: quotas } });
  expect(await tellQuotas(cloud)).toEqual(["storageBytes: 85 %", "videoMinutes: 100 %"]);
});

test("a month has one total for each day", async () => {
  const everyDay = ({ query }: Question) => ({
    data: Array.from({ length: Number(query.to?.slice(-2)) }, (_, index) => ({
      day: `${query.to?.slice(0, 8)}${`${index + 1}`.padStart(2, "0")}`,
      uploads: 2,
      deliveries: 10,
    })),
  });
  const { cloud, questions } = await startApi({ "GET /usage/daily": everyDay });

  expect(await addUp(cloud, "2026-12")).toEqual({ days: 31, uploads: 62, deliveries: 310 });
  expect(await addUp(cloud, "2028-02")).toMatchObject({ days: 29 });
  await cloud.usage.getDaily();
  expect(questions.map(({ query }) => query)).toEqual([
    { from: "2026-12-01", to: "2026-12-31" },
    { from: "2028-02-01", to: "2028-02-29" },
    {},
  ]);
});

test("the quotas of a project are changed with when they were read", async () => {
  const { cloud, questions } = await startApi({
    "GET /projects/p1/quotas": { data: quotas },
    "PUT /projects/p1/quotas": [
      { data: { ...quotas, storageBytes: { used: 85, limit: 200, state: "OK" } } },
      error(409, "EDIT_CONFLICT"),
    ],
  });

  expect(await giveMoreRoom(cloud, "p1")).toMatchObject({ storageBytes: { limit: 200 } });
  expect(questions[1]?.body).toEqual({
    updatedAt,
    storageBytes: 200,
    assets: 1_000,
    videoMinutes: 60,
  });
  expect(await errorOf(giveMoreRoom(cloud, "p1"))).toMatchObject({ name: "EditConflictError" });
});

test("without quota there is no upload, and it says which one ran out", async () => {
  const details = [{ field: "videoMinutes", message: "Se terminaron los minutos de video" }];
  const { cloud, questions } = await startApi({
    "POST /uploads": { status: 403, error: { code: "QUOTA_EXCEEDED", details } },
  });
  const upload = cloud.videos.upload({
    file: Buffer.from("un video"),
    originalName: "video.mp4",
    contentType: "video/mp4",
  });
  expect(await errorOf(upload)).toMatchObject({ name: "QuotaExceededError", details });
  // Waiting is of no use.
  expect(questions).toHaveLength(1);
});

test("a limit is changed for every project, and not over what it can be", async () => {
  const limits = (value: number) => ({
    data: { limits: { videoMaxSeconds: { value, default: 600, min: 1, max: 3_600 } } },
  });
  const { cloud, questions } = await startApi({
    "GET /settings": limits(600),
    "PATCH /settings": limits(3_600),
  });
  expect(await allowLongerVideos(cloud, 120)).toBe(3_600);
  expect(questions[1]?.body).toEqual({ videoMaxSeconds: 3_600 });
});

test("the key of a project cannot change a limit", async () => {
  const { cloud } = await startApi({ "PATCH /settings": error(403, "FORBIDDEN") });
  expect(await errorOf(cloud.settings.update({ imageConcurrency: 1 }))).toMatchObject({
    name: "AuthorizationError",
  });
});
