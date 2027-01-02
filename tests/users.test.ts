import { expect, test } from "vitest";
import { openGroup, tellInShort, tellToday } from "../examples/audit.js";
import { join, leave, lockOut } from "../examples/users.js";
import type { AuditRecord } from "../src/index.js";
import { type Answer, error, errorOf, type Question, startApi } from "./api.js";

const updatedAt = "2026-12-26T12:00:00.000Z";
const ana = { id: "u1", email: "ana@ejemplo.test", name: "Ana", role: "VIEWER", updatedAt };
const passwordLink = { url: "https://admin.ejemplo.test/x#token", expiresAt: updatedAt };
const done: Answer = { data: null };

test("a script invites somebody, and gets the link to give them", async () => {
  const { cloud, questions } = await startApi({
    "POST /users": { status: 201, data: { user: ana, passwordLink } },
  });

  expect(await join(cloud, ana.email, "Ana")).toEqual({ id: "u1", link: passwordLink.url });
  expect(questions[0]?.body).toEqual({ email: ana.email, name: "Ana", role: "VIEWER" });
});

test("somebody who leaves is looked for by their email, and removed", async () => {
  const { cloud, questions } = await startApi({
    "GET /users": {
      data: [{ ...ana, id: "u0", email: "eva@ejemplo.test" }, ana],
      meta: { totalPages: 1 },
    },
    "DELETE /users/u1": done,
  });

  await leave(cloud, ana.email);
  expect(questions.map(({ route }) => route)).toEqual(["GET /users", "DELETE /users/u1"]);
});

test("closing the sessions, taking off the second factor and giving another link", async () => {
  const { cloud, questions } = await startApi({
    "DELETE /users/u1/sessions": done,
    "DELETE /users/u1/mfa": done,
    "POST /users/u1/password-link": { status: 201, data: passwordLink },
    "GET /users/u1/sessions": { data: [{ id: "s1", current: false }], meta: { totalPages: 1 } },
  });

  expect(await lockOut(cloud, "u1")).toEqual(passwordLink);
  expect(questions).toHaveLength(3);
  expect((await cloud.users.listSessions("u1").page()).items).toMatchObject([{ id: "s1" }]);
});

test("a role and an access are changed with the user that was read", async () => {
  const { cloud, questions } = await startApi({
    "GET /users/u1": { data: ana },
    "PATCH /users/u1": { data: { ...ana, enabled: false } },
  });
  const user = await cloud.users.get("u1");

  await cloud.users.update(user, { role: "ADMIN" });
  await cloud.users.update(user, { enabled: false });

  expect(questions.slice(1).map(({ body }) => body)).toEqual([
    { role: "ADMIN", updatedAt },
    { enabled: false, updatedAt },
  ]);
});

test.each([
  ["the last SUPER_ADMIN cannot be removed", error(409, "CONFLICT"), "ConflictError", "No"],
  [
    "a key without the scope is told which one it needs",
    error(403, "MISSING_SCOPE", "Falta el permiso users:write"),
    "AuthorizationError",
    "Falta el permiso users:write",
  ],
])("%s", async (_, answer, name, message) => {
  const { cloud } = await startApi({ "DELETE /users/u1": answer });
  expect(await errorOf(cloud.users.remove("u1"))).toMatchObject({ name, message });
});

// 120 records, where the cursor is the position of the next one.
const records = ({ query }: Question): Answer => {
  const start = Number(query.cursor ?? 0);
  const end = Math.min(start + Number(query.limit), 120);
  const data = Array.from({ length: end - start }, (_, index) => ({ id: `r${start + index}` }));
  return { data, meta: end < 120 ? { nextCursor: `${end}` } : {} };
};

test("going through the audit log gets to all of it, by parts and without repeating", async () => {
  const { cloud, questions } = await startApi({ "GET /audit-logs": records });

  const ids: string[] = [];
  for await (const { id } of cloud.audit.list({ action: "user.created" })) ids.push(id);

  expect(ids).toEqual(Array.from({ length: 120 }, (_, index) => `r${index}`));
  // The filter goes in all of them.
  expect(questions.map(({ query }) => query)).toEqual([
    { action: "user.created", limit: "100" },
    { action: "user.created", limit: "100", cursor: "100" },
  ]);
});

test("going through what was done at once gets to every group, without repeating", async () => {
  const { cloud, questions } = await startApi({ "GET /audit-logs": records });

  const ids: string[] = [];
  for await (const { id } of cloud.audit.listGroups()) ids.push(id);

  expect(ids).toEqual(Array.from({ length: 120 }, (_, index) => `r${index}`));
  // The cursor only works with the same group.
  expect(questions.map(({ query }) => query)).toEqual([
    { group: "request", limit: "100" },
    { group: "request", limit: "100", cursor: "100" },
  ]);
  await cloud.forProject("p1").audit.listGroups({ action: "asset.moved" }).page();
  expect(questions.at(-1)?.query).toEqual({
    projectId: "p1",
    action: "asset.moved",
    group: "request",
  });
});

test("what was done to many is one line, which can be opened", async () => {
  const createdAt = "2026-12-26T12:00:00.000Z";
  const named = (...names: (string | null)[]) => names.map((name, id) => ({ id: `a${id}`, name }));
  const moved = {
    createdAt,
    requestId: "q1",
    action: "asset.moved",
    actor: { type: "USER", name: "ana@ejemplo.test", person: { name: "Ana" } },
    resources: named("uno.jpg", "dos.jpg", null),
    count: 12,
  };
  const { cloud, questions } = await startApi({
    "GET /audit-logs": [
      {
        data: [
          moved,
          {
            ...moved,
            action: "settings.changed",
            actor: { type: "API_KEY", name: "Altas", person: null },
            resources: [],
            count: 1,
          },
        ],
      },
      { data: [{ resourceId: "a0" }, { resourceId: "a1" }] },
    ],
  });

  expect(await tellInShort(cloud, createdAt)).toEqual([
    "Ana: asset.moved uno.jpg, dos.jpg, a2 y 9 más",
    "Altas: settings.changed",
  ]);
  expect(await openGroup(cloud, moved as unknown as AuditRecord)).toEqual(["a0", "a1"]);
  expect(questions[1]?.query).toEqual({
    requestId: "q1",
    action: "asset.moved",
    from: createdAt,
    to: "2026-12-26T12:00:00.001Z",
    limit: "100",
  });
});

test("a client in a project only asks for what is about that one", async () => {
  const { cloud, questions } = await startApi({ "GET /audit-logs": { data: [] } });

  await cloud.forProject("p1").audit.list().page();
  await cloud.forProject("p1").audit.list({ projectId: "p2" }).page();
  await cloud.audit.list().page();

  expect(questions.map(({ query }) => query.projectId)).toEqual(["p1", "p2", undefined]);
});

test("an action that this version does not know comes as it is", async () => {
  const createdAt = "2026-12-26T12:00:00.000Z";
  const actor = { type: "USER", name: "ana@ejemplo.test" };
  const { cloud } = await startApi({
    "GET /audit-logs": {
      data: [
        { createdAt, actor, action: "moon.landed", resourceId: "m1" },
        { createdAt, actor: { type: "SYSTEM", name: null }, action: "x.y", resourceId: null },
      ],
    },
  });
  expect(await tellToday(cloud)).toEqual([
    `${createdAt} ana@ejemplo.test: moon.landed m1`,
    `${createdAt} SYSTEM: x.y`,
  ]);
});
