import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, onTestFinished, test, vi } from "vitest";
import { createPhotoServer } from "../examples/browser-upload/server.js";
import { apiKey, error, errorOf } from "./api.js";
import { MB, randomFile, startUploads } from "./uploads.js";

const photo = { originalName: "foto.jpg", contentType: "image/jpeg", bytes: 10 } as const;

test("a backend asks for a permission, and gives it to the page", async () => {
  const { baseUrl, cloud, questions } = await startUploads();

  const grant = await cloud.uploads.createGrant({ ...photo, idempotencyKey: "foto-1" });

  expect(grant).toEqual({
    assetId: "asset-foto-1",
    url: `${baseUrl}/api/v1/uploads/address`,
    expiresAt: "2026-12-26T13:00:00.000Z",
    idempotencyKey: "foto-1",
  });
  expect(questions[0]?.body).toEqual({ ...photo, fromBrowser: true });
  // Without a key, the page gets the one that this package made: it needs it to finish.
  expect((await cloud.uploads.createGrant(photo)).idempotencyKey).toMatch(/^[\da-f-]{36}$/);
});

test("the one of a file that is already there has no address", async () => {
  const { cloud } = await startUploads({
    routes: { "POST /uploads": { status: 201, data: { asset: { id: "a1" }, upload: null } } },
  });
  expect(await cloud.uploads.createGrant({ ...photo, idempotencyKey: "foto-1" })).toEqual({
    assetId: "a1",
    url: null,
    expiresAt: null,
    idempotencyKey: "foto-1",
  });
});

test.each([
  ["a project that does not allow it", error(403, "FORBIDDEN"), "AuthorizationError"],
  ["a folder of another project", error(404, "NOT_FOUND"), "NotFoundError"],
])("%s gives no permission", async (_, answer, name) => {
  const { cloud } = await startUploads({ routes: { "POST /uploads": answer } });
  expect(await errorOf(cloud.uploads.createGrant(photo))).toMatchObject({ name });
});

// The backend of the example.
const startServer = async (...options: Parameters<typeof startUploads>) => {
  const api = await startUploads(...options);
  const server = createPhotoServer(api.cloud).listen(0, "127.0.0.1");
  onTestFinished(() => {
    server.close();
  });
  await once(server, "listening");
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const ask = async (file: object) => {
    const response = await fetch(`${address}/fotos`, {
      method: "POST",
      body: JSON.stringify(file),
    });
    return { status: response.status, body: await response.json() };
  };
  return { ...api, address, ask };
};

test("the example works, and the page never sees the API key", async () => {
  const { address, ask, uploads } = await startServer();
  const file = randomFile(100);

  const page = await (await fetch(address)).text();
  const { status, body } = await ask({ name: "foto.jpg", type: "image/jpeg", size: file.length });
  expect(status).toBe(201);
  expect(page + JSON.stringify(body)).not.toContain(apiKey);

  // What the page does then, with its client of tus.
  const headers = {
    "Tus-Resumable": "1.0.0",
    "Upload-Offset": "0",
    "Content-Type": "application/offset+octet-stream",
  };
  await fetch(body.url, { method: "PATCH", headers, body: file });
  const { idempotencyKey } = body;
  const finished = await fetch(`${body.url}/complete`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
  });
  expect(await finished.json()).toMatchObject({ data: { status: "QUEUED" } });
  expect(uploads()[0]?.arrived.equals(file)).toBe(true);
});

test("the example says what is wrong to the page, and not what only its backend has to know", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { ask, questions } = await startServer({
    routes: {
      "POST /uploads": [
        error(400, "VALIDATION_ERROR", "Ese tipo no se acepta"),
        error(401, "UNAUTHORIZED", "La API key no existe"),
      ],
    },
  });
  const file = { name: "foto.gif", type: "image/gif", size: 10 };

  expect(await ask({ ...file, size: 11 * MB })).toMatchObject({ status: 413 });
  expect(questions).toEqual([]);
  expect(await ask(file)).toEqual({ status: 400, body: { message: "Ese tipo no se acepta" } });
  expect(await ask(file)).toEqual({
    status: 502,
    body: { message: expect.not.stringContaining("API key") },
  });
  expect(log).toHaveBeenCalledOnce();
});
