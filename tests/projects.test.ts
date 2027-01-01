import { expect, test } from "vitest";
import { changeKey, findForgotten } from "../examples/api-keys.js";
import { findOrOpen, openApplication } from "../examples/projects.js";
import { apiKey, cut, error, errorOf, startApi } from "./api.js";

const id = "019b6a6e-0000-7000-8000-00000000000a";
const updatedAt = "2026-12-26T12:00:00.000Z";
const project = { id, name: "Tienda Norte", slug: "tienda-norte", updatedAt };
const onePage = { total: 1, totalPages: 1 };

test("a script opens an application, and with its key another client can already work", async () => {
  const { cloud, questions, open } = await startApi({
    "POST /projects": { status: 201, data: project },
    "POST /api-keys": { status: 201, data: { apiKey: { id: "k1" }, key: "cas3_nueva" } },
    "GET /api-keys": { data: [], meta: { total: 0, totalPages: 0 } },
  });

  const { key } = await openApplication(cloud, "Tienda Norte", "tienda-norte");
  expect(key).toBe("cas3_nueva");
  await open({ apiKey: key }).apiKeys.list().page();

  expect(questions).toMatchObject([
    { route: "POST /projects", body: { name: "Tienda Norte", slug: "tienda-norte" } },
    {
      route: "POST /api-keys",
      headers: { "x-project-id": id },
      body: {
        scopes: ["uploads:write", "folders:write", "assets:read", "assets:write", "assets:publish"],
      },
    },
    { route: "GET /api-keys", headers: { authorization: "Bearer cas3_nueva" } },
  ]);
  expect(questions[0]?.headers).not.toHaveProperty("x-project-id");
  expect(questions[2]?.headers).not.toHaveProperty("x-project-id");
});

test("a slug that somebody has is a ConflictError", async () => {
  const { cloud } = await startApi({
    "POST /projects": error(409, "CONFLICT"),
    "GET /projects": { data: [{ id: "other", slug: "otra" }, project], meta: onePage },
  });
  const { name, slug } = project;

  expect(await errorOf(cloud.projects.create({ name, slug }))).toMatchObject({
    name: "ConflictError",
  });
  expect(await findOrOpen(cloud, name, slug)).toEqual(project);
});

test("what could have been done is not done again", async () => {
  const { cloud, questions } = await startApi({ "POST /projects": cut });
  const { name, slug } = project;
  expect(await errorOf(cloud.projects.create({ name, slug }))).toMatchObject({
    name: "NetworkError",
  });
  expect(questions).toHaveLength(1);
});

test("changing one takes when it was read", async () => {
  const { cloud, questions } = await startApi({
    [`GET /projects/${id}`]: { data: project },
    [`PATCH /projects/${id}`]: [
      { data: { ...project, name: "Norte" } },
      error(409, "EDIT_CONFLICT"),
    ],
    [`POST /projects/${id}/disable`]: { data: { ...project, enabled: false } },
    [`POST /projects/${id}/enable`]: { data: { ...project, enabled: true } },
  });

  const read = await cloud.projects.get(id);
  expect(await cloud.projects.update(read, { name: "Norte" })).toMatchObject({ name: "Norte" });
  // Only what changes goes, and not the whole project.
  expect(questions[1]?.body).toEqual({ name: "Norte", updatedAt });
  expect(await errorOf(cloud.projects.update(read, { name: "Sur" }))).toMatchObject({
    name: "EditConflictError",
  });

  expect(await cloud.projects.disable(id)).toMatchObject({ enabled: false });
  expect(await cloud.projects.enable(id)).toMatchObject({ enabled: true });
});

test("the keys of the platform go without a project", async () => {
  const created = { data: { apiKey: { id: "k1" }, key: "cas3_nueva" } };
  const { cloud, questions } = await startApi({
    "GET /api-keys": { data: [], meta: { total: 0, totalPages: 0 } },
    "POST /api-keys": created,
    "POST /api-keys/k1/rotate": created,
    "DELETE /api-keys/k1": { data: { apiKey: { id: "k1" }, createdKeys: [] } },
  });
  const { apiKeys } = cloud.forProject(id);
  const expiresAt = "2027-01-01T00:00:00.000Z";

  for (const keys of [apiKeys, apiKeys.platform]) {
    await keys.list().page();
    await keys.rotate("k1", { expiresAt });
    await keys.revoke("k1");
  }
  await apiKeys.platform.create({ name: "Altas", scopes: ["projects:write"], expiresAt });

  const asked = questions.map(({ query, headers }) => [query.platform, headers["x-project-id"]]);
  expect(asked.slice(0, 3)).toEqual(Array(3).fill([undefined, id]));
  expect(asked.slice(3)).toEqual(Array(4).fill(["true", undefined]));
  expect(questions[1]?.body).toEqual({ expiresAt });
});

test("a key without scopes is a ValidationError that says so", async () => {
  const details = [{ field: "scopes", message: "Elegí al menos un permiso" }];
  const { cloud } = await startApi({
    "POST /api-keys": { status: 400, error: { code: "VALIDATION_ERROR", details } },
  });
  expect(await errorOf(cloud.apiKeys.create({ name: "Backend", scopes: [] }))).toMatchObject({
    name: "ValidationError",
    details,
  });
});

test("the one of another project cannot be revoked", async () => {
  const { cloud } = await startApi({ "DELETE /api-keys/k9": error(404, "NOT_FOUND") });
  expect(await errorOf(cloud.apiKeys.revoke("k9"))).toMatchObject({ name: "NotFoundError" });
});

test("a key is changed without a moment when neither works", async () => {
  const key = (id: string, more = {}) => ({ id, name: id, status: "active", ...more });
  const { cloud, questions } = await startApi({
    "POST /api-keys/k1/rotate": { data: { apiKey: key("k2"), key: "cas3_nueva" } },
    "DELETE /api-keys/k1": { data: { apiKey: key("k1"), createdKeys: [key("k3")] } },
    "GET /api-keys": {
      data: [
        key("nueva", { createdAt: new Date().toISOString(), lastUsedAt: null }),
        key("olvidada", { createdAt: "2025-01-01T00:00:00.000Z", lastUsedAt: null }),
      ],
      meta: onePage,
    },
  });

  const { stillWork } = await changeKey(cloud, "k1", async (installed) => {
    expect(installed).toBe("cas3_nueva");
    expect(questions.map(({ route }) => route)).toEqual(["POST /api-keys/k1/rotate"]);
  });
  expect(stillWork).toEqual(["k3"]);
  expect(await findForgotten(cloud)).toEqual(["olvidada"]);
  expect(questions.every(({ headers }) => headers.authorization === `Bearer ${apiKey}`)).toBe(true);
});
