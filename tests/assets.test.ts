import { expect, test, vi } from "vitest";
import { listNames, tellFailures, weighImages } from "../examples/assets.js";
import { archive, putAway } from "../examples/folders.js";
import { retryFailed } from "../examples/jobs.js";
import { useMyProfile } from "../examples/profiles.js";
import { wait } from "../src/wait.js";
import { type Answer, cut, error, errorOf, type Question, startApi } from "./api.js";

const updatedAt = "2026-12-26T12:00:00.000Z";
const onePage = { total: 1, totalPages: 1 };
const asset = (id: string, more = {}) => ({
  id,
  type: "IMAGE",
  status: "READY",
  updatedAt,
  ...more,
});

// 120 of them, where the cursor is the position of the next one.
const manyAssets = ({ query }: Question): Answer => {
  const start = Number(query.cursor ?? 0);
  const end = Math.min(start + Number(query.limit), 120);
  const data = Array.from({ length: end - start }, (_, index) =>
    asset(`a${start + index}`, { bytes: 10, originalName: `foto-${start + index}.jpg` }),
  );
  return { data, meta: end < 120 ? { nextCursor: `${end}` } : {} };
};

test("120 images come without the application knowing about cursors", async () => {
  const { cloud, questions } = await startApi({ "GET /assets": manyAssets });

  expect(await weighImages(cloud)).toBe(1_200);
  expect(questions.map(({ query }) => query)).toEqual([
    { status: "READY", type: "IMAGE", limit: "100" },
    { status: "READY", type: "IMAGE", limit: "100", cursor: "100" },
  ]);
});

test("120 files by name come in that order, and every page asks for the same one", async () => {
  const { cloud, questions } = await startApi({ "GET /assets": manyAssets });

  const names = await listNames(cloud, "f1");

  expect(names).toEqual(Array.from({ length: 120 }, (_, index) => `foto-${index}.jpg`));
  expect(questions.map(({ query }) => query)).toEqual([
    { folderId: "f1", sort: "name", limit: "100" },
    { folderId: "f1", sort: "name", limit: "100", cursor: "100" },
  ]);
  for (const list of [cloud.images, cloud.videos]) await list.list({ sort: "name" }).page();
  expect(questions.slice(2).map(({ query }) => query)).toEqual([
    { sort: "name", type: "IMAGE" },
    { sort: "name", type: "VIDEO" },
  ]);
});

test("a filter that is a yes or a no goes in the address", async () => {
  const { cloud, questions } = await startApi({ "GET /assets": { data: [] } });
  await cloud.assets.list({ trashed: true, search: "Año & más", folderId: undefined }).page();
  expect(questions[0]?.query).toEqual({ trashed: "true", search: "Año & más" });
});

test("one that failed says why, and if it can be tried again", async () => {
  const failed = (id: string, canRetry: boolean) =>
    asset(id, {
      status: "FAILED",
      originalName: `${id}.jpg`,
      error: { code: "PROCESSING_FAILED", message: "Falló" },
      canRetry,
    });
  const { cloud } = await startApi({
    "GET /assets": { data: [failed("a1", true), failed("a2", false)] },
    "GET /assets/a1": { data: failed("a1", true) },
    "GET /assets/a2": { data: failed("a2", false) },
  });
  expect(await tellFailures(cloud)).toEqual([
    "a1.jpg: Falló (se puede reintentar)",
    "a2.jpg: Falló (hay que subirlo de nuevo)",
  ]);
});

test("a status that this version does not know comes as it is", async () => {
  const { cloud } = await startApi({
    "GET /assets/a1": { data: asset("a1", { status: "ON_MARS" }) },
  });
  expect(await cloud.assets.get("a1")).toMatchObject({ status: "ON_MARS" });
});

test("what is of another project does not exist, and a video is not an image", async () => {
  const { cloud } = await startApi({
    "GET /assets/a9": error(404, "NOT_FOUND"),
    "GET /folders/f9": error(404, "NOT_FOUND"),
    "GET /assets/v1": { data: asset("v1", { type: "VIDEO" }) },
  });
  for (const get of [
    () => cloud.assets.get("a9"),
    () => cloud.folders.get("f9"),
    () => cloud.images.get("v1"),
  ]) {
    expect(await errorOf(get())).toMatchObject({ name: "NotFoundError" });
  }
});

test("moving one is not repeated if the connection is cut", async () => {
  const { cloud, questions } = await startApi({ "PATCH /assets/a1": cut });

  expect(await errorOf(cloud.assets.move(asset("a1"), null))).toMatchObject({
    name: "NetworkError",
  });
  expect(questions).toHaveLength(1);
  expect(questions[0]?.body).toEqual({ folderId: null, updatedAt });
});

test("what is in no folder is put in one, and it is created if it is missing", async () => {
  const { cloud, questions } = await startApi({
    "GET /folders": { data: [{ id: "f1", name: "2025" }], meta: onePage },
    "POST /folders": { status: 201, data: { id: "f2", name: "2026" } },
    "GET /assets": { data: [asset("a1"), asset("a2")] },
    "PATCH /assets/a1": { data: asset("a1") },
    "PATCH /assets/a2": error(409, "EDIT_CONFLICT"),
  });

  expect(await putAway(cloud, "2026")).toBe(1);
  expect(questions.map(({ route }) => route)).toEqual([
    "GET /folders",
    "POST /folders",
    "GET /assets",
    "PATCH /assets/a1",
    "PATCH /assets/a2",
  ]);
  expect(questions[3]?.body).toEqual({ folderId: "f2", updatedAt });
});

test("a folder is found by its name, and moved with what it was read", async () => {
  const folder = (id: string, name: string) => ({ id, name, path: name.toLowerCase(), updatedAt });
  const { cloud, questions } = await startApi({
    "GET /folders": ({ query }) => {
      const found = [folder("f1", "Zapatillas"), folder("f2", "Zapatillas rojas")];
      const old = [folder("f9", "Archivo")];
      const data = { "Zapatillas rojas": found.slice(1), Zapatillas: found, Archivo: old };
      return { data: data[query.search as keyof typeof data] ?? [], meta: onePage };
    },
    "PATCH /folders/f2": { data: { ...folder("f2", "Zapatillas rojas"), path: "archivo/x" } },
  });

  expect(await archive(cloud, "Zapatillas rojas")).toBe("archivo/x");
  expect(questions.map(({ route, query }) => [route, query.search, query.parentId])).toEqual([
    ["GET /folders", "Zapatillas rojas", undefined],
    ["GET /folders", "Archivo", "root"],
    ["PATCH /folders/f2", undefined, undefined],
  ]);
  expect(questions[2]?.body).toEqual({ parentId: "f9", updatedAt });
  expect(await archive(cloud, "Remeras")).toBeNull();
  expect((await cloud.folders.list({ search: "Remeras" }).page()).items).toEqual([]);
});

test("a folder goes to none with null, and nothing moves it twice", async () => {
  const folder = { id: "f1", updatedAt };
  const { cloud, questions } = await startApi({
    "PATCH /folders/f1": [{ data: { ...folder, parentId: null } }, cut, { data: folder }],
  });

  expect(await cloud.folders.move(folder, null)).toMatchObject({ parentId: null });
  expect(questions[0]?.body).toEqual({ parentId: null, updatedAt });
  // It could have been moved, so it is not sent again.
  expect(await errorOf(cloud.folders.move(folder, "f2"))).toMatchObject({ name: "NetworkError" });
  expect(questions).toHaveLength(2);
});

test.each([
  [409, "EDIT_CONFLICT", "EditConflictError"],
  [409, "CONFLICT", "ConflictError"],
  [400, "VALIDATION_ERROR", "ValidationError"],
  [404, "NOT_FOUND", "NotFoundError"],
])("a folder that cannot be moved is a %i %s, which is a %s", async (status, code, name) => {
  const { cloud, questions } = await startApi({ "PATCH /folders/f1": error(status, code) });

  expect(await errorOf(cloud.folders.move({ id: "f1", updatedAt }, "f2"))).toMatchObject({ name });
  expect(questions).toHaveLength(1);
});

test("a folder is created once, renamed and removed", async () => {
  const folder = { id: "f1", name: "productos", updatedAt };
  const { cloud, questions } = await startApi({
    "POST /folders": error(409, "CONFLICT"),
    "PATCH /folders/f1": { data: { ...folder, name: "catálogo" } },
    "DELETE /folders/f1": [error(409, "CONFLICT"), { data: null }],
  });

  expect(await errorOf(cloud.folders.create({ name: "productos" }))).toMatchObject({
    name: "ConflictError",
  });
  expect(await cloud.folders.rename(folder, "catálogo")).toMatchObject({ name: "catálogo" });
  expect(questions[1]?.body).toEqual({ name: "catálogo", updatedAt });
  // It is not empty.
  expect(await errorOf(cloud.folders.remove("f1"))).toMatchObject({ name: "ConflictError" });
  expect(await cloud.folders.remove("f1")).toBeUndefined();
});

test("a profile is created, or gets another version", async () => {
  const slug = "mi-perfil";
  const { cloud, questions } = await startApi({
    "GET /image-profiles/mi-perfil": [error(404, "NOT_FOUND"), { data: { slug, version: 1 } }],
    "POST /image-profiles": { status: 201, data: { slug, version: 1 } },
    "POST /image-profiles/mi-perfil/versions": { status: 201, data: { slug, version: 2 } },
    "GET /image-profiles/mi-perfil/versions": {
      data: [
        { id: "p2", version: 2 },
        { id: "p1", version: 1 },
      ],
      meta: onePage,
    },
    "GET /image-profiles": { data: [{ id: "p2", slug }], meta: onePage },
  });

  expect(await useMyProfile(cloud, slug)).toMatchObject({ version: 1 });
  expect(questions[1]?.body).toMatchObject({ slug, variants: [{ name: "small" }, {}] });
  expect(await useMyProfile(cloud, slug)).toMatchObject({ version: 2 });

  const versions: number[] = [];
  for await (const { version } of cloud.profiles.images.listVersions(slug)) versions.push(version);
  expect(versions).toEqual([2, 1]);
  expect((await cloud.profiles.images.list().page()).total).toBe(1);
});

test("everything that failed is tried again, except what cannot end well", async () => {
  const { cloud, questions } = await startApi({
    "GET /processing/jobs": {
      data: [
        { id: "j1", originalName: "frente.jpg", canRetry: false },
        { id: "j2", originalName: "fondo.jpg", canRetry: true },
        { id: "j3", originalName: "tapa.jpg", canRetry: true },
      ],
      meta: { waiting: 3, waitingSince: updatedAt },
    },
    "GET /processing/jobs/j1": { data: { id: "j1", status: "QUEUED" } },
    // It is not there any more, although it was not known yet.
    "POST /processing/jobs/j2/retry": error(409, "CONFLICT"),
    "POST /processing/jobs/j3/retry": { data: { id: "j3", status: "QUEUED" } },
  });

  expect(await retryFailed(cloud)).toEqual(["frente.jpg", "fondo.jpg"]);
  expect(questions.map(({ route }) => route)).toEqual([
    "GET /processing/jobs",
    "POST /processing/jobs/j2/retry",
    "POST /processing/jobs/j3/retry",
  ]);
  expect(questions[0]?.query).toEqual({ status: "FAILED", limit: "100" });
  expect(await cloud.jobs.get("j1")).toMatchObject({ status: "QUEUED" });
  expect(await cloud.jobs.list().page()).toMatchObject({ waiting: 3, items: [{}, {}, {}] });
});

const waits = () => vi.mocked(wait).mock.calls.map(([ms]) => ms);

test("waiting until one is ready asks less and less often", async () => {
  const processing = { data: asset("a1", { status: "PROCESSING" }) };
  const { cloud } = await startApi({
    "GET /assets/a1": [...Array(7).fill(processing), { data: asset("a1") }],
  });

  expect(await cloud.assets.waitUntilReady("a1")).toMatchObject({ status: "READY" });
  expect(waits()).toEqual([500, 1_000, 2_000, 4_000, 8_000, 10_000, 10_000]);
});

test("one that fails is a ProcessingError, with why", async () => {
  const reason = { code: "CORRUPT_FILE", message: "El archivo está dañado" };
  const { cloud } = await startApi({
    "GET /assets/a1": { data: asset("a1", { status: "FAILED", error: reason }) },
  });
  expect(await errorOf(cloud.assets.waitUntilReady("a1"))).toMatchObject({
    name: "ProcessingError",
    ...reason,
  });
});

test("nobody waits forever, and whoever does can stop", async () => {
  const { cloud } = await startApi({
    "GET /assets/a1": { data: asset("a1", { status: "QUEUED" }) },
  });

  const late = cloud.assets.waitUntilReady("a1", { timeoutSeconds: 4 });
  expect(await errorOf(late)).toMatchObject({
    name: "TimeoutError",
    message: "El asset no estuvo listo en 4 segundos",
  });
  expect(waits()).toEqual([500, 1_000, 2_000, 500]);

  const { signal } = new AbortController();
  await errorOf(cloud.assets.waitUntilReady("a1", { signal, timeoutSeconds: 1 }));
  expect(vi.mocked(wait)).toHaveBeenLastCalledWith(500, signal);
});
