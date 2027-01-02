import { Ajv2020 } from "ajv/dist/2020.js";
import { afterEach, expect, inject } from "vitest";

// Every answer that the SDK gets in these tests is compared with the contract that it is made from. If not, a
// field that the API changed would only be noticed if an example uses it.

interface Contract {
  paths: Record<string, Record<string, { responses: Record<string, { content?: object }> }>>;
}

const contract = JSON.parse(inject("contract"), (key, value) =>
  // What the API added later is fine: the SDK does not look at what it does not know.
  key === "additionalProperties" || key === "enum" ? undefined : value,
) as Contract;

const ajv = new Ajv2020({ strict: false, validateFormats: false });
ajv.addSchema(contract, "contract");

const operations = Object.entries(contract.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, { responses }]) => ({
    name: `${method.toUpperCase()} ${path}`,
    method: method.toUpperCase(),
    address: new RegExp(`^/api/v1${path.replace(/\{\w+\}/g, "[^/]+")}$`),
    responses,
    pointer: `contract#/paths/${path.replaceAll("/", "~1")}/${method}/responses`,
  })),
);

const problems: string[] = [];

const check = async (method: string, { pathname }: URL, response: Response) => {
  const operation = operations.find((one) => one.method === method && one.address.test(pathname));
  if (!operation) return problems.push(`${method} ${pathname}: it is not in the contract`);

  const { name, responses, pointer } = operation;
  const { status } = response;
  const expected = responses[status];
  if (!expected) return problems.push(`${name}: its contract does not have a ${status}`);
  if (!expected.content || method === "HEAD") return;
  const type = response.headers.get("content-type")?.split(";")[0] ?? "nothing";
  if (!(type in expected.content)) return problems.push(`${name}: its ${status} is ${type}`);
  // An image has nothing else to look at.
  if (type !== "application/json") return;

  const validate = ajv.getSchema(`${pointer}/${status}/content/application~1json/schema`);
  if (!validate) return problems.push(`${name}: its ${status} is not JSON`);
  if (!validate(await response.json())) {
    for (const { instancePath, message } of validate.errors ?? []) {
      problems.push(`${name}: ${instancePath || "the answer"} ${message}`);
    }
  }
};

const ask = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const response = await ask(input, init);
  const url = new URL(`${input}`);
  if (url.origin === inject("baseUrl")) await check(init?.method ?? "GET", url, response.clone());
  return response;
};

afterEach(() => {
  expect(problems.splice(0), "The API did not answer what its contract says").toEqual([]);
});
