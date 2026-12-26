import { expect, test, vi } from "vitest";
import { uploadAll, uploadWithCancel } from "../examples/uploads.js";
import type { UploadProgress } from "../src/index.js";
import { wait } from "../src/wait.js";
import { error, errorOf } from "./api.js";
import { createFile, MB, randomFile, startUploads, streamOf } from "./uploads.js";

const named = { originalName: "foto.jpg", contentType: "image/jpeg" } as const;
const longestWait = () => Math.max(0, ...vi.mocked(wait).mock.calls.map(([ms]) => ms));

test("with a connection that is cut in each part, there is one asset, and nothing goes twice", async () => {
  const parts = ["half", "lost", "cut", "cut", "half", "half", "lost"] as const;
  const { cloud, uploads, sent } = await startUploads({ parts: [...parts] });
  const file = randomFile(30 * MB);

  await cloud.images.upload({ file, ...named });

  expect(uploads()).toHaveLength(1);
  expect(uploads()[0]).toMatchObject({ isWhole: true });
  expect(uploads()[0]?.arrived.equals(file)).toBe(true);
  // Each one starts where the last one ended, and not at the beginning of its part.
  const starts = sent().map(({ headers }) => Number(headers["upload-offset"]) / MB);
  expect(starts).toEqual([0, 4, 8, 8, 8, 12, 14, 16, 24]);
});

test("a stream goes on too, with the part that is in memory", async () => {
  const { cloud, uploads } = await startUploads({ parts: ["fine", "half", "cut"] });
  const content = randomFile(20 * MB);
  await cloud.images.upload({ file: streamOf(content), bytes: content.length, ...named });
  expect(uploads()[0]?.arrived.equals(content)).toBe(true);
});

test("if only the last answer is lost, it is the same asset", async () => {
  const { cloud, uploads, routes } = await startUploads({ ends: ["lost"] });

  const asset = await cloud.images.upload({ file: randomFile(10), ...named, idempotencyKey: "f1" });

  expect(asset).toMatchObject({ id: "asset-f1", status: "QUEUED" });
  expect(uploads()).toHaveLength(1);
  expect(routes().slice(-2)).toEqual(Array(2).fill("POST /uploads/address/complete"));
});

test("an application that starts again goes on with the same key", async () => {
  const { cloud, uploads, sent } = await startUploads({ parts: ["fine", ...Array(3).fill("cut")] });
  const content = randomFile(20 * MB);
  const options = { bytes: content.length, ...named, idempotencyKey: "foto-1" };

  // The connection does not come back in time. What arrived stays there.
  const first = cloud.images.upload({ file: streamOf(content), ...options });
  expect(await errorOf(first)).toMatchObject({ name: "UploadError", code: "NETWORK_ERROR" });
  expect(uploads()).toMatchObject([{ isWhole: false, isCancelled: false }]);

  const before = sent().length;
  expect(await cloud.images.upload({ file: streamOf(content), ...options })).toMatchObject({
    id: "asset-foto-1",
  });
  expect(uploads()).toHaveLength(1);
  expect(uploads()[0]?.arrived.equals(content)).toBe(true);
  expect(sent()[before]?.headers["upload-offset"]).toBe(`${8 * MB}`);
});

test("a list that was cut in the middle is not sent again", async () => {
  const photos = await Promise.all(
    ["1", "2", "3"].map(async (id) => ({ id, path: await createFile(randomFile(10)) })),
  );
  const { cloud, uploads, sent } = await startUploads();
  const lines: string[] = [];

  await uploadAll(cloud, photos.slice(0, 2), () => {});
  const all = await uploadAll(cloud, photos, (line) => lines.push(line));

  expect(all).toEqual(["asset-foto-1", "asset-foto-2", "asset-foto-3"]);
  expect(uploads()).toHaveLength(3);
  expect(sent()).toHaveLength(3);
  expect(lines).toEqual(["3: 0 %", "3: 100 %"]);
});

test("without space, it waits what the API says, however long it is, and tries again", async () => {
  const full = { ...error(503, "TEMP_STORAGE_FULL"), headers: { "Retry-After": "60" } };
  const { cloud, questions } = await startUploads({
    routes: {
      "POST /uploads": [full, { status: 201, data: { asset: { id: "a1" }, upload: null } }],
    },
  });

  expect(await cloud.images.upload({ file: randomFile(10), ...named })).toEqual({ id: "a1" });

  expect(longestWait()).toBe(60_000);
  const keys = questions.map(({ headers }) => headers["idempotency-key"]);
  expect(keys).toEqual([keys[0], keys[0]]);
});

test("the same key with another file is a conflict, and it is not tried again", async () => {
  const { cloud, questions } = await startUploads({
    routes: { "POST /uploads": error(409, "IDEMPOTENCY_CONFLICT") },
  });
  const uploading = cloud.images.upload({ file: randomFile(10), ...named, idempotencyKey: "f1" });
  expect(await errorOf(uploading)).toMatchObject({
    name: "ConflictError",
    code: "IDEMPOTENCY_CONFLICT",
  });
  expect(questions).toHaveLength(1);
});

test("an upload that expired in the middle says so", async () => {
  const expired = error(410, "UPLOAD_EXPIRED", "La carga venció");
  const { cloud, sent } = await startUploads({ parts: ["fine", expired] });
  const uploading = cloud.images.upload({ file: randomFile(20 * MB), ...named });
  expect(await errorOf(uploading)).toMatchObject({ name: "UploadError", code: "UPLOAD_EXPIRED" });
  expect(sent()).toHaveLength(2);
});

test("the application can show how much it has done", async () => {
  const { cloud } = await startUploads({ parts: ["fine", "half"] });
  const seen: UploadProgress[] = [];

  const file = randomFile(18 * MB);
  await cloud.images.upload({ file, ...named, onProgress: (progress) => seen.push(progress) });

  expect(seen.map(({ sent }) => sent / MB)).toEqual([0, 8, 12, 16, 18]);
  expect(seen.every(({ total }) => total === 18 * MB)).toBe(true);
});

test("cancelling stops it, and nothing stays there", async () => {
  // The second part does not end: that is where somebody cancels.
  const { cloud, uploads, sent } = await startUploads({ parts: ["fine", { instead: () => {} }] });
  const path = await createFile(randomFile(40 * MB));

  const { asset, cancel } = uploadWithCancel(cloud, path);
  const failure = errorOf(asset);
  await vi.waitFor(() => expect(sent()).toHaveLength(2));
  cancel();

  expect(await failure).toMatchObject({ name: "AbortError" });
  expect(uploads()).toMatchObject([{ isWhole: false, isCancelled: true }]);
  expect(sent()).toHaveLength(2);
});

test("whoever cancels before it starts asks for nothing", async () => {
  const { cloud, questions } = await startUploads();
  const uploading = cloud.images.upload({
    file: randomFile(10),
    ...named,
    signal: AbortSignal.abort(),
  });
  expect(await errorOf(uploading)).toMatchObject({ name: "AbortError" });
  expect(questions).toEqual([]);
});

test("whoever keeps the address can see how it goes, go on, and cancel it", async () => {
  const { baseUrl, cloud, uploads } = await startUploads({
    parts: ["half", ...Array(3).fill("cut")],
  });
  const content = randomFile(16 * MB);
  const options = { file: content, ...named, idempotencyKey: "foto-1" };
  await errorOf(cloud.images.upload(options));
  const url = `${baseUrl}/api/v1/uploads/address`;

  expect(await cloud.uploads.getProgress(url)).toEqual({ sent: 4 * MB, total: 16 * MB });
  const other = cloud.uploads.resume(url, { ...options, file: randomFile(10) });
  expect(await errorOf(other)).toMatchObject({ name: "ValidationError" });
  expect(await cloud.uploads.resume(url, options)).toMatchObject({ id: "asset-foto-1" });
  expect(uploads()[0]?.arrived.equals(content)).toBe(true);

  await cloud.uploads.cancel(url);
  expect(uploads()).toMatchObject([{ isCancelled: true }]);
  expect(await errorOf(cloud.uploads.cancel("uploads/address"))).toMatchObject({
    name: "ValidationError",
  });
});

test.each([
  [404, "NotFoundError", "NOT_FOUND"],
  [409, "ConflictError", "CONFLICT"],
  [410, "UploadError", "UPLOAD_EXPIRED"],
])("a %i without a text, as in a HEAD, is a %s too", async (status, name, code) => {
  const { baseUrl, cloud } = await startUploads({
    routes: { "HEAD /uploads/address": { status, text: "" } },
  });
  const asking = cloud.uploads.getProgress(`${baseUrl}/api/v1/uploads/address`);
  expect(await errorOf(asking)).toMatchObject({ name, code, status });
});
