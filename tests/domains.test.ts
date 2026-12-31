import { expect, test } from "vitest";
import { stopUsingDomain, useDomain } from "../examples/domains.js";
import { cut, error, errorOf, startApi } from "./api.js";

const name = "cdn.tienda-norte.test";
const domain = { id: "d1", name, status: "PENDING", error: null, checkedAt: null };
const none = { data: [], meta: { total: 0, totalPages: 0 } };
const one = { data: [domain], meta: { total: 1, totalPages: 1 } };

test("a domain is added, verified and removed", async () => {
  const reason = "No respondió";
  const { cloud, questions } = await startApi({
    "GET /domains": [none, one],
    "POST /domains": { status: 201, data: domain },
    "POST /domains/d1/verify": [
      { data: { ...domain, error: reason } },
      { data: { ...domain, status: "ACTIVE" } },
    ],
    "DELETE /domains/d1": { data: null },
  });

  // That it does not answer yet is what the example shows, and not an error.
  expect(await useDomain(cloud, name)).toBe(`${name} todavía no: ${reason}`);
  expect(await useDomain(cloud, name)).toBe(`${name} ya entrega los archivos`);
  await stopUsingDomain(cloud, name);

  expect(questions.map(({ route }) => route)).toEqual([
    "GET /domains",
    "POST /domains",
    "POST /domains/d1/verify",
    "GET /domains",
    "POST /domains/d1/verify",
    "GET /domains",
    "DELETE /domains/d1",
  ]);
  expect(questions[1]?.body).toEqual({ name });
});

test("a new one is pending, and a project can have none", async () => {
  const { cloud } = await startApi({
    "GET /domains": none,
    "POST /domains": { status: 201, data: domain },
  });
  expect(await cloud.domains.create({ name })).toMatchObject({ status: "PENDING" });
  expect(await cloud.domains.list().page()).toMatchObject({ items: [], total: 0 });
});

test.each([
  ["one that a project already has", error(409, "CONFLICT"), "ConflictError"],
  ["a whole address", error(400, "VALIDATION_ERROR"), "ValidationError"],
  ["one, with a key that cannot", error(403, "MISSING_SCOPE"), "AuthorizationError"],
])("adding %s is an error with its own class", async (_, answer, errorName) => {
  const { cloud, questions } = await startApi({ "POST /domains": answer });
  expect(await errorOf(cloud.domains.create({ name }))).toMatchObject({ name: errorName });
  expect(questions).toHaveLength(1);
});

test("the one of another project cannot be verified nor removed", async () => {
  const { cloud } = await startApi({
    "POST /domains/d9/verify": error(404, "NOT_FOUND"),
    "DELETE /domains/d9": error(404, "NOT_FOUND"),
  });
  for (const change of [() => cloud.domains.verify("d9"), () => cloud.domains.remove("d9")]) {
    expect(await errorOf(change())).toMatchObject({ name: "NotFoundError" });
  }
});

test("removing one needs its permission, and is not repeated if the connection is cut", async () => {
  const { cloud, questions } = await startApi({
    "DELETE /domains/d1": [error(403, "MISSING_SCOPE"), cut],
  });
  expect(await errorOf(cloud.domains.remove("d1"))).toMatchObject({ name: "AuthorizationError" });
  expect(await errorOf(cloud.domains.remove("d1"))).toMatchObject({ name: "NetworkError" });
  expect(questions).toHaveLength(2);
});
