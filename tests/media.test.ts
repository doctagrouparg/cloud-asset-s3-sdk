import { expect, test } from "vitest";
import { hide, publish, showForAWhile } from "../examples/media.js";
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
  ["a private one", image(["optimized"], { isPublic: false }), "ConflictError", /es privado/],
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
