import { inspect } from "node:util";
import { expect, test } from "vitest";
import { Connection } from "../src/connection.js";
import * as sdk from "../src/index.js";
import { type Answer, apiKey, cut, error, errorOf, requestId, startApi } from "./api.js";

const failWith = async (answer: Answer, options: Partial<sdk.CloudAssetS3Options> = {}) => {
  const { baseUrl } = await startApi({ "GET /folders": answer });
  const connection = new Connection({ apiKey, baseUrl, ...options });
  return (await errorOf(connection.send("GET /folders", {}))) as sdk.CloudAssetS3Error;
};

test.each([
  [401, "UNAUTHORIZED", "AuthenticationError"],
  [403, "FORBIDDEN", "AuthorizationError"],
  [403, "MISSING_SCOPE", "AuthorizationError"],
  [403, "PROJECT_MISMATCH", "AuthorizationError"],
  [403, "QUOTA_EXCEEDED", "QuotaExceededError"],
  [400, "VALIDATION_ERROR", "ValidationError"],
  // Also what is of another project: the API never says that it exists.
  [404, "NOT_FOUND", "NotFoundError"],
  [409, "CONFLICT", "ConflictError"],
  [409, "IDEMPOTENCY_CONFLICT", "ConflictError"],
  [409, "EDIT_CONFLICT", "EditConflictError"],
  [410, "UPLOAD_EXPIRED", "UploadError"],
  [429, "RATE_LIMITED", "RateLimitError"],
  [500, "INTERNAL_ERROR", "CloudAssetS3Error"],
  // One that did not exist when this version came out.
  [418, "SOMETHING_NEW", "CloudAssetS3Error"],
] as const)("a %i with %s is a %s", async (status, code, name) => {
  const failure = await failWith(error(status, code, "Lo que dice la API"));

  expect(failure.constructor.name).toBe(name);
  // Whoever does not need to tell them apart only looks for this one.
  expect(failure).toBeInstanceOf(sdk.CloudAssetS3Error);
  expect(failure).toMatchObject({ name, code, status, requestId, message: "Lo que dice la API" });
});

test("somebody else's edit is a conflict too", async () => {
  expect(await failWith(error(409, "EDIT_CONFLICT"))).toBeInstanceOf(sdk.ConflictError);
});

test.each([
  ["VALIDATION_ERROR", 400],
  ["QUOTA_EXCEEDED", 403],
])("%s says which fields, and why", async (code, status) => {
  const details = [{ field: "name", message: "Falta el nombre" }];
  expect(await failWith({ status, error: { code, details } })).toMatchObject({ details });
  expect(await failWith(error(status, code))).toMatchObject({ details: [] });
});

test("a page of what is in front of the API does not break anything", async () => {
  const failure = await failWith({ status: 502, text: "<html>502 Bad Gateway</html>" });

  expect(failure).toMatchObject({ code: "HTTP_502", status: 502, requestId });
  expect(failure.message).not.toContain("html");
});

test("with the API down it is a NetworkError, and it says why", async () => {
  const failure = await failWith(cut);

  expect(failure).toBeInstanceOf(sdk.NetworkError);
  expect(failure).toMatchObject({ code: "NETWORK_ERROR", status: undefined, requestId: undefined });
  expect(failure.cause).toMatchObject({ message: expect.stringMatching(/^[A-Z_]+$/) });
});

test("the key is not in what anybody prints", async () => {
  const { cloud } = await startApi({});
  const errors = [
    await failWith(error(401, "UNAUTHORIZED")),
    await failWith(cut),
    await failWith({ instead: () => {} }, { timeoutSeconds: 0.05, maxRetries: 0 }),
  ];

  for (const thing of [cloud, cloud.forProject("p1"), ...errors]) {
    const shown = [
      inspect(thing, { depth: null, showHidden: true }),
      JSON.stringify(thing),
      `${(thing as Error).stack}`,
    ].join();
    expect(shown).not.toContain(apiKey);
    expect(shown).not.toMatch(/authorization|bearer/i);
  }
});

test("a JSON of an error has what is needed to look for it", async () => {
  const failure = await failWith(error(404, "NOT_FOUND", "No existe"));
  expect(JSON.parse(JSON.stringify(failure))).toMatchObject({
    name: "NotFoundError",
    code: "NOT_FOUND",
    message: "No existe",
    status: 404,
    requestId,
  });
});
