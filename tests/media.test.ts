import { expect, test } from "vitest";
import { hide, isHidden, publish, showForAWhile, showList } from "../examples/media.js";
import type { SignedUrlOptions } from "../src/index.js";
import { type Answer, cut, error, errorOf, startApi } from "./api.js";

const address = "https://media.ejemplo.test/a1";
const variantsOf = (names: string[], isPublic: boolean) =>
  names.map((name) => ({ name, url: isPublic ? `${address}/${name}` : null }));
const image = (names: string[], { isPublic = true, status = "READY" } = {}): Answer => ({
  data: { id: "a1", type: "IMAGE", status, variants: variantsOf(names, isPublic) },
});

test("publishing says what happened with each asset", async () => {
  const data = [
    { id: "a1", result: "APPLIED" },
    { id: "a2", result: "PENDING" },
    { id: "a9", result: "NOT_FOUND" },
  ];
  const { cloud, questions } = await startApi({ "POST /assets/access": { data } });

  expect(await cloud.assets.setAccess(["a1", "a2", "a9"], "PUBLIC")).toEqual(data);
  expect(questions[0]?.body).toEqual({ assetIds: ["a1", "a2", "a9"], access: "PUBLIC" });
});

test("the example publishes a photo, shows it, and hides it", async () => {
  const { cloud } = await startApi({
    "POST /assets/access": { data: [{ id: "a1", result: "APPLIED" }] },
    "GET /assets/a1": image(["thumb", "optimized", "large"]),
    "POST /media-tokens": {
      status: 201,
      data: [{ assetId: "a1", url: `${address}?token=x`, expiresAt: "2026-12-26T12:05:00.000Z" }],
    },
  });

  expect(await publish(cloud, "a1")).toBe(`${address}/optimized`);
  expect(await hide(cloud, "a1")).toBe(true);
  expect(await showForAWhile(cloud, "a1")).toEqual({
    url: `${address}?token=x`,
    expiresAt: "2026-12-26T12:05:00.000Z",
  });
});

test("what was just hidden says if somebody can still see it", async () => {
  const asset = (access: string, accessPending: boolean) => ({
    data: { id: "a1", access, accessPending },
  });
  const { cloud } = await startApi({
    "GET /assets/a1": [asset("PUBLIC", false), asset("PRIVATE", true), asset("PRIVATE", false)],
  });
  expect(await isHidden(cloud, "a1")).toBe(false);
  expect(await isHidden(cloud, "a1")).toBe(false);
  expect(await isHidden(cloud, "a1")).toBe(true);
});

test("without saying which file, it is optimized or, if there is none, the biggest", async () => {
  const { cloud } = await startApi({
    "GET /assets/a1": image(["thumb", "optimized", "large"]),
    "GET /assets/a2": image(["small", "big"]),
  });
  expect(await cloud.media.getUrl("a1")).toBe(`${address}/optimized`);
  expect(await cloud.media.getUrl("a1", { variant: "large" })).toBe(`${address}/large`);
  expect(await cloud.media.getUrl("a2")).toBe(`${address}/big`);
});

test.each([
  ["a private one", image(["large"], { isPublic: false }), "ConflictError", /es privado/],
  ["one that is not ready", image([], { status: "PROCESSING" }), "ConflictError", /PROCESSING/],
  ["one without that file", image(["thumb"]), "NotFoundError", /no tiene la variante large/],
  ["one of another project", error(404, "NOT_FOUND", "No existe"), "NotFoundError", /No existe/],
])("%s gives an error that says why, and not an address that does not work", async (...args) => {
  const [, answer, name, message] = args;
  const { cloud } = await startApi({ "GET /assets/a1": answer });
  expect(await errorOf(cloud.media.getUrl("a1", { variant: "large" }))).toMatchObject({
    name,
    message: expect.stringMatching(message),
  });
});

test("the temporary addresses of several assets are one request, and they can be revoked", async () => {
  const tokens = ["a1", "a2"].map((assetId) => ({ assetId, url: address, expiresAt: "" }));
  const { cloud, questions } = await startApi({
    "POST /media-tokens": { status: 201, data: tokens },
    "POST /media-tokens/revoke": { data: { assetId: "a1", result: "APPLIED" } },
  });

  expect(await cloud.media.getSignedUrls(["a1", "a2"], { expiresIn: 60 })).toEqual(tokens);
  expect(await cloud.media.revoke("a1")).toEqual({ assetId: "a1", result: "APPLIED" });
  expect(questions.map(({ body }) => body)).toEqual([
    { assetIds: ["a1", "a2"], expiresIn: 60 },
    { assetId: "a1" },
  ]);
});

test("the photos of a list are asked for by their width, 100 at a time", async () => {
  const { cloud, questions } = await startApi({
    "POST /media-tokens": ({ body }) => ({
      status: 201,
      data: (body as { assetIds: string[] }).assetIds.map((assetId) => ({
        assetId,
        url: `${address}/${assetId}`,
        expiresAt: "",
      })),
    }),
  });
  const ids = Array.from({ length: 101 }, (_, index) => `a${index}`);

  const urls = await showList(cloud, ids);

  expect([...urls.keys()]).toEqual(ids);
  expect(urls.get("a100")).toBe(`${address}/a100`);
  expect(questions.map(({ body }) => body)).toEqual([
    { assetIds: ids.slice(0, 100), minWidth: 320 },
    { assetIds: ["a100"], minWidth: 320 },
  ]);
});

test("a file is asked for by its name or by its width, and with both the API says no", async () => {
  const { cloud, questions } = await startApi({
    "POST /media-tokens": {
      status: 400,
      error: { code: "VALIDATION_ERROR", details: [{ field: "minWidth", message: "No los dos" }] },
    },
  });

  // @ts-expect-error: from JavaScript nobody checks it.
  const both: SignedUrlOptions = { variant: "large", minWidth: 320 };
  expect(await errorOf(cloud.media.getSignedUrl("a1", both))).toMatchObject({
    name: "ValidationError",
    details: [{ field: "minWidth" }],
  });
  expect(questions[0]?.body).toEqual({ assetIds: ["a1"], variant: "large", minWidth: 320 });
});

test("a key that can ask for addresses, and not revoke them, is told what it needs", async () => {
  const message = "La API key no tiene el permiso media:revoke";
  const { cloud } = await startApi({
    "POST /media-tokens/revoke": error(403, "MISSING_SCOPE", message),
  });
  expect(await errorOf(cloud.media.revoke("a1"))).toMatchObject({
    name: "AuthorizationError",
    message,
  });
});

test.each([
  ["two hours", error(400, "VALIDATION_ERROR"), "ValidationError"],
  ["one of another project", error(404, "NOT_FOUND"), "NotFoundError"],
  ["a public one", error(409, "CONFLICT"), "ConflictError"],
])("a temporary address of %s is an error", async (_, answer, name) => {
  const { cloud } = await startApi({ "POST /media-tokens": answer });
  expect(await errorOf(cloud.media.getSignedUrl("a1", { expiresIn: 7_200 }))).toMatchObject({
    name,
  });
});

test.each([
  ["a key that cannot", error(403, "MISSING_SCOPE"), "AuthorizationError"],
  ["more than 100 at once", error(400, "VALIDATION_ERROR"), "ValidationError"],
  // It could have been done: the application decides.
  ["a connection that is cut", cut, "NetworkError"],
])("with %s, hiding is an error, and it is not repeated", async (_, answer, name) => {
  const { cloud, questions } = await startApi({ "POST /assets/access": answer });
  expect(await errorOf(cloud.assets.setAccess(["a1"], "PRIVATE"))).toMatchObject({ name });
  expect(questions).toHaveLength(1);
});
