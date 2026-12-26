import { readFile } from "node:fs/promises";
import { expect, test, vi } from "vitest";
import { Connection } from "../src/connection.js";
import { CloudAssetS3, type CloudAssetS3Options } from "../src/index.js";
import { version } from "../src/version.js";
import { wait } from "../src/wait.js";
import { type Answer, apiKey, cut, error, errorOf, startApi } from "./api.js";

const project = { id: "p1", name: "Tienda Norte" };
const fine: Answer = { data: project };

const start = async (answers: Answer | Answer[], options: Partial<CloudAssetS3Options> = {}) => {
  const api = await startApi({ "GET /projects/p1": answers, "POST /projects": answers });
  const connection = new Connection({ apiKey, baseUrl: api.baseUrl, ...options });
  return {
    ...api,
    read: () => connection.send("GET /projects/{id}", { path: { id: "p1" } }),
    write: () => connection.send("POST /projects", { body: { name: "Tienda", slug: "tienda" } }),
  };
};

const waits = () => vi.mocked(wait).mock.calls.map(([ms]) => ms);

test("each request says who asks, in which project and with which version", async () => {
  const { read, questions } = await start(fine, { projectId: "p1" });

  expect(await read()).toEqual({ data: project, meta: {} });

  expect(questions).toHaveLength(1);
  expect(questions[0]?.headers).toMatchObject({
    authorization: `Bearer ${apiKey}`,
    "x-project-id": "p1",
    "user-agent": `cloud-asset-s3/${version} (node ${process.versions.node})`,
  });
});

test("the version is the one of the package", async () => {
  const manifest = await readFile(new URL("../package.json", import.meta.url), "utf8");
  expect(version).toBe(JSON.parse(manifest).version);
});

test("what this version does not know is not an error", async () => {
  const { read } = await start({ data: { ...project, status: "ARCHIVED", colour: "red" } });
  expect((await read()).data).toMatchObject({ status: "ARCHIVED", colour: "red" });
});

test.each([
  ["the connection is cut", cut],
  ["a 500", error(500, "INTERNAL_ERROR")],
  ["a 502 of what is in front of the API", { status: 502, text: "<html>" }],
])("reading is repeated after %s, and it waits more each time", async (_, failure) => {
  const { read, questions } = await start([failure, failure, fine]);

  expect((await read()).data).toEqual(project);

  expect(questions).toHaveLength(3);
  const [first = 0, second = 0] = waits();
  expect(first).toBeGreaterThanOrEqual(250);
  expect(first).toBeLessThanOrEqual(500);
  expect(second).toBeGreaterThanOrEqual(500);
  expect(second).toBeLessThanOrEqual(1_000);
});

test("after the last try, the error is the one of that try", async () => {
  const { read, questions } = await start(error(500, "INTERNAL_ERROR"));

  expect(await errorOf(read())).toMatchObject({ code: "INTERNAL_ERROR", status: 500 });
  expect(questions).toHaveLength(3);
});

test.each([
  ["the connection is cut", cut],
  ["a 500", error(500, "INTERNAL_ERROR")],
  ["a 503 that does not say how long to wait", error(503, "HTTP_503")],
])("a change without an idempotency key is not repeated after %s", async (_, failure) => {
  const { write, questions } = await start([failure, fine]);

  await expect(write()).rejects.toThrow();
  expect(questions).toHaveLength(1);
});

test.each([429, 503])("with a %i, also a change waits what the API says", async (status) => {
  const { write, questions } = await start([
    { ...error(status, "LATER"), headers: { "Retry-After": "10" } },
    fine,
  ]);

  expect((await write()).data).toEqual(project);
  expect(questions).toHaveLength(2);
  expect(waits()).toEqual([10_000]);
});

test("the API can also say until when", async () => {
  const until = new Date(Date.now() + 20_000).toUTCString();
  const { read } = await start([
    { ...error(429, "LATER"), headers: { "Retry-After": until } },
    fine,
  ]);

  await read();
  const [ms = 0] = waits();
  expect(ms).toBeGreaterThan(15_000);
  expect(ms).toBeLessThanOrEqual(20_000);
});

test("if it is longer than the time limit, it does not wait", async () => {
  const later = { ...error(429, "RATE_LIMITED"), headers: { "Retry-After": "31" } };
  const { read, questions } = await start([later, fine]);

  expect(await errorOf(read())).toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 31 });
  expect(questions).toHaveLength(1);
  expect(waits()).toEqual([]);
});

test.each([400, 401, 403, 404, 409])("a %i is not repeated", async (status) => {
  const { read, questions } = await start([error(status, "NO"), fine]);

  expect(await errorOf(read())).toMatchObject({ code: "NO", status });
  expect(questions).toHaveLength(1);
});

test("an answer that takes too long is cut", async () => {
  const { read, questions } = await start({ instead: () => {} }, { timeoutSeconds: 0.1 });

  expect(await errorOf(read())).toMatchObject({
    name: "TimeoutError",
    message: "La API no respondió en 0.1 segundos",
  });
  expect(questions).toHaveLength(3);
});

test("the time limit is also for an answer that starts and does not end", async () => {
  const half: Answer = { instead: (response) => response.writeHead(200).write('{"data":') };
  const { read } = await start(half, { timeoutSeconds: 0.1, maxRetries: 0 });

  expect(await errorOf(read())).toMatchObject({ name: "TimeoutError" });
});

test("nobody takes the key to another address", async () => {
  const other = await startApi({});
  const { read } = await start({ status: 302, headers: { Location: other.baseUrl }, text: "" });

  expect(await errorOf(read())).toMatchObject({ code: "HTTP_302" });
  expect(other.questions).toEqual([]);
});

test("an answer that is not the one of the API is an error", async () => {
  const { read } = await start({ text: "<h1>Hola</h1>" });
  expect(await errorOf(read())).toMatchObject({ code: "UNEXPECTED_ANSWER", status: 200 });
});

test.each([
  ["without a key", { apiKey: "" }, "falta la apiKey"],
  ["with a key that a header cannot have", { apiKey: "cas3_a\nb" }, "la apiKey tiene espacios"],
  ["with an address that is not one", { baseUrl: "api.ejemplo" }, "baseUrl tiene que ser"],
  ["with an address of something else", { baseUrl: "ftp://api.ejemplo" }, "baseUrl tiene que ser"],
  ["with an empty project", { projectId: "" }, "el projectId está vacío"],
  ["without time", { timeoutSeconds: 0 }, "timeoutSeconds"],
  ["with half a retry", { maxRetries: 0.5 }, "maxRetries"],
])("%s, the client is not created", (_, wrong, message) => {
  const options = { apiKey, baseUrl: "https://api.ejemplo.test", ...wrong };
  expect(() => new CloudAssetS3(options)).toThrow(message);
});

test.each(["", ".", ".."])('the ID "%s" does not end in another route', async (id) => {
  const { baseUrl, questions } = await startApi({});
  const connection = new Connection({ apiKey, baseUrl });

  const send = () => connection.send("GET /projects/{id}", { path: { id } });
  await expect(send()).rejects.toThrow("Falta id, o no es válido");
  expect(questions).toEqual([]);
});

test("the address can have a path and end in a bar", async () => {
  const { baseUrl, questions } = await startApi({ "GET /assets/projects": { data: [] } });
  const connection = new Connection({ apiKey, baseUrl: `${baseUrl}/assets/` });

  // What is in front of the API takes that path away.
  await expect(connection.send("GET /projects", {})).rejects.toThrow();
  expect(questions[0]?.route).toBe("GET /assets/projects");
});

test("two clients of two projects do not mix, and the first one of forProject() does not change", async () => {
  const { baseUrl, questions } = await startApi({ "GET /folders": { data: [] } });
  const north = new Connection({ apiKey: "cas3_norte", baseUrl, projectId: "norte" });
  const south = new Connection({ apiKey: "cas3_sur", baseUrl, projectId: "sur" });
  const other = new Connection(north.optionsFor("este"));

  for (const connection of [north, south, other, north]) await connection.send("GET /folders", {});

  expect(questions.map(({ headers }) => [headers.authorization, headers["x-project-id"]])).toEqual([
    ["Bearer cas3_norte", "norte"],
    ["Bearer cas3_sur", "sur"],
    ["Bearer cas3_norte", "este"],
    ["Bearer cas3_norte", "norte"],
  ]);
});
