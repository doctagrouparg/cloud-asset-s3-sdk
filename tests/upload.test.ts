import { inspect } from "node:util";
import { expect, test } from "vitest";
import { uploadPhoto } from "../examples/images.js";
import { apiKey, error, errorOf } from "./api.js";
import { createFile, MB, randomFile, startUploads, streamOf } from "./uploads.js";

test("a photo of the disk is uploaded with one call, without waiting until it is ready", async () => {
  const { cloud, questions, uploads, routes } = await startUploads();
  const content = randomFile(20 * MB);

  const asset = await uploadPhoto(cloud, await createFile(content), "1234");

  expect(asset).toMatchObject({ id: "asset-foto-1234", status: "QUEUED" });
  expect(routes()).toEqual([
    "POST /uploads",
    "HEAD /uploads/address",
    ...Array(3).fill("PATCH /uploads/address"),
    "POST /uploads/address/complete",
  ]);
  expect(questions[0]?.body).toEqual({
    originalName: "foto.jpg",
    contentType: "image/jpeg",
    bytes: 20 * MB,
    checksum: expect.stringMatching(/^[\da-f]{64}$/),
    folder: "productos/1234",
    createFolder: true,
  });
  expect(uploads()[0]?.arrived.equals(content)).toBe(true);
  // The address is a permission by itself.
  for (const { headers } of questions.slice(1)) expect(headers).not.toHaveProperty("authorization");
});

test("without an idempotency key, each call has its own", async () => {
  const { cloud, questions, uploads } = await startUploads();
  const file = await createFile(randomFile(10));

  await cloud.images.upload({ file });
  await cloud.images.upload({ file });

  expect(uploads()).toHaveLength(2);
  expect(questions[0]?.headers["idempotency-key"]).toMatch(/^[\da-f-]{36}$/);
  // Nobody can come back with it, so there is nothing to ask first, nor to compare.
  expect(questions[1]?.route).toBe("PATCH /uploads/address");
  expect(questions[0]?.body).not.toHaveProperty("checksum");
});

test("of a stream, only the part that is being sent is in memory", async () => {
  const content = randomFile(25 * MB);
  let read = 0;
  const { cloud, uploads, sent } = await startUploads();
  const chunks = async function* () {
    for await (const chunk of streamOf(content)) {
      // What was read and did not arrive yet.
      expect(read - (uploads()[0]?.arrived.length ?? 0)).toBeLessThanOrEqual(16 * MB);
      read += chunk.length;
      yield chunk;
    }
  };

  await cloud.images.upload({
    file: chunks(),
    originalName: "foto.png",
    contentType: "image/png",
    bytes: content.length,
  });

  expect(uploads()[0]?.arrived.equals(content)).toBe(true);
  for (const { body } of sent()) expect((body as Buffer).length).toBeLessThanOrEqual(16 * MB);
});

test("what is already in memory can be uploaded too", async () => {
  const { cloud, uploads } = await startUploads();
  const file = randomFile(9 * MB);
  await cloud.images.upload({ file, originalName: "foto.webp", contentType: "image/webp" });
  expect(uploads()[0]?.arrived.equals(file)).toBe(true);
});

const stream = () => streamOf(randomFile(10));
const named = { originalName: "foto.jpg", contentType: "image/jpeg" } as const;

test.each([
  ["a web address", "file", () => ({ file: "https://ejemplo.test/foto.jpg" })],
  ["an address of a file", "file", () => ({ file: "file:///foto.jpg" })],
  ["a path that does not exist", "file", () => ({ file: "./no-existe.jpg" })],
  ["a folder", "file", () => ({ file: "./tests", contentType: "image/jpeg" as const })],
  ["something that is not a file", "file", () => ({ file: 12 as never, ...named })],
  ["a stream that does not say how much it weighs", "bytes", () => ({ file: stream(), ...named })],
  ["one without a name", "originalName", () => ({ file: randomFile(1) })],
  ["one that nobody knows what it is", "contentType", () => ({ file: "./README.md" })],
  [
    "a video",
    "contentType",
    () => ({ file: randomFile(1), originalName: "a", contentType: "video/mp4" as never }),
  ],
])("%s fails before asking for anything", async (_, field, options) => {
  const { cloud, questions } = await startUploads();

  expect(await errorOf(cloud.images.upload(options()))).toMatchObject({
    name: "ValidationError",
    details: [{ field }],
  });
  expect(questions).toEqual([]);
});

test("a GIF that says that it is a JPEG is an UploadError, with its code", async () => {
  const reason = { code: "UNSUPPORTED_GIF", message: "Los GIF no se aceptan" };
  const { cloud, routes } = await startUploads({ asset: { status: "FAILED", error: reason } });

  const failure = await errorOf(cloud.images.upload({ file: randomFile(10), ...named }));

  expect(failure).toMatchObject({ name: "UploadError", ...reason });
  // The file is there: there is nothing to cancel.
  expect(routes()).not.toContain("DELETE /uploads/address");
});

test("a folder of another project does not exist", async () => {
  const { cloud } = await startUploads({
    routes: { "POST /uploads": error(404, "NOT_FOUND", "La carpeta no existe") },
  });
  const folder = "019b6a6e-0000-7000-8000-00000000000a";
  const uploading = cloud.images.upload({ file: randomFile(10), ...named, folder });
  expect(await errorOf(uploading)).toMatchObject({ name: "NotFoundError" });
});

test.each([
  ["less", 11],
  ["more", 9],
])("a stream that has %s than it said leaves nothing behind", async (_, bytes) => {
  const { cloud, uploads } = await startUploads();

  expect(await errorOf(cloud.images.upload({ file: stream(), ...named, bytes }))).toMatchObject({
    name: "UploadError",
    code: "FILE_CHANGED",
  });
  expect(uploads()).toMatchObject([{ isWhole: false, isCancelled: true }]);
});

test("the error of a stream is the one of the application", async () => {
  const { cloud, uploads } = await startUploads();
  const broken = (async function* () {
    yield randomFile(5);
    throw new Error("El disco falló");
  })();
  expect(await errorOf(cloud.images.upload({ file: broken, ...named, bytes: 10 }))).toMatchObject({
    message: "El disco falló",
  });
  expect(uploads()).toMatchObject([{ isCancelled: true }]);
});

test("the error of an upload does not show the key, the address or the file", async () => {
  const { cloud } = await startUploads({ parts: Array(9).fill("cut") });
  const file = Buffer.from("contenido-de-la-foto");

  const failure = await errorOf(cloud.images.upload({ file, ...named }));

  expect(failure).toMatchObject({ name: "UploadError", cause: { name: "NetworkError" } });
  const shown = `${inspect(failure, { depth: null, showHidden: true })}${JSON.stringify(failure)}`;
  for (const secret of [apiKey, "uploads/address", "contenido", file.toString("hex")]) {
    expect(shown).not.toContain(secret);
  }
});
