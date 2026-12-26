import { expect, test } from "vitest";
import { type Answer, errorOf, type Question, startApi } from "./api.js";

const projects = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => ({ id: `p${from + index}` }));

const collect = async <Item extends { id: string }>(list: AsyncIterable<Item>) => {
  const ids: string[] = [];
  for await (const { id } of list) ids.push(id);
  return ids;
};

// 250 projects.
const byPage = ({ query }: Question): Answer => {
  const [page, size] = [Number(query.page ?? 1), Number(query.pageSize ?? 20)];
  const data = projects((page - 1) * size + 1, Math.min(page * size, 250));
  return { data, meta: { total: 250, totalPages: Math.ceil(250 / size) } };
};

test("going through a list gets to all of them, whatever the size of a page is", async () => {
  const { cloud, questions } = await startApi({ "GET /projects": byPage });
  const all = projects(1, 250).map(({ id }) => id);

  expect(await collect(cloud.projects.list())).toEqual(all);
  // With as few requests as it can.
  expect(questions.map(({ query }) => query)).toEqual([
    { page: "1", pageSize: "100" },
    { page: "2", pageSize: "100" },
    { page: "3", pageSize: "100" },
  ]);
  expect(await collect(cloud.projects.list({ pageSize: 60 }))).toEqual(all);
  expect(await collect(cloud.projects.list({ pageSize: 100, page: 3 }))).toEqual(all.slice(200));
});

test("whoever stops in the middle does not ask for the rest", async () => {
  const { cloud, questions } = await startApi({ "GET /projects": byPage });
  for await (const { id } of cloud.projects.list()) if (id === "p100") break;
  expect(questions).toHaveLength(1);
});

test("if somebody adds one in the middle, none comes twice", async () => {
  const meta = { total: 4, totalPages: 2 };
  const { cloud } = await startApi({
    "GET /projects": [
      { data: projects(1, 2), meta },
      { data: projects(2, 3), meta },
    ],
  });
  expect(await collect(cloud.projects.list({ pageSize: 2 }))).toEqual(["p1", "p2", "p3"]);
});

test("an empty list ends", async () => {
  const { cloud, questions } = await startApi({
    "GET /projects": { data: [], meta: { total: 0, totalPages: 0 } },
  });
  expect(await collect(cloud.projects.list())).toEqual([]);
  expect(questions).toHaveLength(1);
});

test("one page comes with what the API says about it", async () => {
  const { cloud, questions } = await startApi({ "GET /projects": byPage });

  const page = await cloud.projects.list({ page: 2, pageSize: 2 }).page();

  expect(page).toEqual({ items: projects(3, 4), total: 250, totalPages: 125 });
  expect(questions).toHaveLength(1);
});

test("an error in the middle gets to whoever goes through it", async () => {
  const { cloud } = await startApi({
    "GET /projects": [
      { data: projects(1, 1), meta: { total: 2, totalPages: 2 } },
      { status: 403, error: { code: "FORBIDDEN" } },
    ],
  });
  expect(await errorOf(collect(cloud.projects.list()))).toMatchObject({
    name: "AuthorizationError",
  });
});
