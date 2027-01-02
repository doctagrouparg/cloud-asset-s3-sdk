import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// Writes src/api.ts, with the types of the contract of the API. With --check it writes nothing, and fails
// if somebody changed that file by hand or if it is of another version.

interface Schema {
  $ref?: string;
  type?: string | string[];
  description?: string;
  enum?: (string | number)[];
  const?: string | number | boolean;
  anyOf?: Schema[];
  oneOf?: Schema[];
  items?: Schema;
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean | Schema;
}

interface Operation {
  parameters?: { name: string; in: string; required?: boolean; schema: Schema }[];
  requestBody?: { content: Record<string, { schema: Schema }> };
  responses: Record<string, { content?: Record<string, { schema: Schema }> }>;
}

interface Contract {
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema> };
}

// What the application sends has to be one of the values that this version knows. What the API answers can
// be a new one, that did not exist when this version came out.
type Direction = "question" | "answer";

const target = fileURLToPath(new URL("../src/api.ts", import.meta.url));
const { version } = JSON.parse(
  await readFile(new URL("../contract.json", import.meta.url), "utf8"),
) as { version: string };

const isCheck = process.argv.includes("--check");
// To try a contract that is not published yet: pnpm run api:generate ../backend/openapi.json
const local = process.argv.slice(2).find((option) => !option.startsWith("--"));

const read = async () => {
  if (local) return readFile(local, "utf8");
  const url = `https://raw.githubusercontent.com/doctagrouparg/cloud-asset-s3-backend/${version}/openapi.json`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`There is no contract of the version ${version}: ${url}`);
  return response.text();
};

const contract = JSON.parse(await read()) as Contract;
const { schemas } = contract.components;

const describe = ({ description }: Schema) => (description ? `/** ${description} */\n` : "");

const nameOf = (key: string) => (/^[a-z]\w*$/i.test(key) ? key : JSON.stringify(key));

const toObject = ({ properties = {}, required = [] }: Schema, direction: Direction) => {
  if (Object.keys(properties).length === 0) return "Record<string, never>";
  const fields = Object.entries(properties).map(
    ([key, schema]) =>
      `${describe(schema)}${nameOf(key)}${required.includes(key) ? "" : "?"}: ${toType(schema, direction)};`,
  );
  return `{\n${fields.join("\n")}\n}`;
};

const toList = (values: string[], direction: Direction) =>
  direction === "answer" ? `Open<${values.join(" | ")}>` : values.join(" | ");

const toType = (schema: Schema, direction: Direction): string => {
  if (schema.$ref) {
    const name = schema.$ref.split("/").at(-1) ?? "";
    const isList = schemas[name]?.enum !== undefined;
    if (!isList && direction === "question") {
      throw new Error(`${name} is only for what the API answers`);
    }
    return isList ? toList([name], direction) : name;
  }
  if (schema.enum) {
    // How an address says a boolean.
    if (schema.enum.join() === "true,false") return "boolean";
    const values = schema.enum.map((value) => JSON.stringify(value));
    return toList(values, direction);
  }
  const options = schema.anyOf ?? schema.oneOf;
  if (options) {
    return [...new Set(options.map((one) => toType(one, direction)))].join(" | ");
  }
  // What tells which one of several it is.
  if (schema.const !== undefined && direction === "answer") return JSON.stringify(schema.const);
  if (Array.isArray(schema.type)) {
    return schema.type.map((type) => toType({ ...schema, type }, direction)).join(" | ");
  }
  switch (schema.type) {
    case "string":
    case "boolean":
    case "null":
      return schema.type;
    case "integer":
    case "number":
      return "number";
    case "array":
      return `(${toType(schema.items ?? {}, direction)})[]`;
    case "object":
      return typeof schema.additionalProperties === "object"
        ? `Record<string, ${toType(schema.additionalProperties, direction)}>`
        : toObject(schema, direction);
    case undefined:
      return "unknown";
    default:
      throw new Error(`There is no type for "${schema.type}"`);
  }
};

const toComponent = ([name, schema]: [string, Schema]) => {
  // The one of a list has every value that this version knows.
  const isList = schema.enum !== undefined;
  const type = toType(schema, isList ? "question" : "answer");
  return `${describe(schema)}export type ${name} = ${type};`;
};

const toOperation = (path: string, method: string, operation: Operation) => {
  const parameters = (place: string): string => {
    const own = (operation.parameters ?? []).filter((parameter) => parameter.in === place);
    if (own.length === 0) return "undefined";
    const properties = Object.fromEntries(own.map(({ name, schema }) => [name, schema]));
    const required = own.filter((parameter) => parameter.required).map(({ name }) => name);
    return toObject({ properties, required }, "question");
  };
  const body = operation.requestBody?.content["application/json"]?.schema;
  const [answer] = Object.entries(operation.responses)
    .filter(([status]) => status.startsWith("2"))
    .map(([, { content }]) => content?.["application/json"]?.schema.properties);
  const parts = {
    path: parameters("path"),
    query: parameters("query"),
    body: body ? toType(body, "question") : "undefined",
    data: answer?.data ? toType(answer.data, "answer") : "undefined",
    meta: answer?.meta ? toType(answer.meta, "answer") : "undefined",
  };
  const fields = Object.entries(parts).map(([name, type]) => `${name}: ${type};`);
  return `"${method.toUpperCase()} ${path}": {\n${fields.join("\n")}\n};`;
};

const operations = Object.entries(contract.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, operation]) => toOperation(path, method, operation)),
);

const text = `// Written by scripts/generate-api.ts. To change it: pnpm run api:generate

/** One of those, or one that the API added after this version came out. */
export type Open<Value extends string | number> = Value | (string & {});

${Object.entries(schemas)
  // Every error is read in the same way, in src/errors.ts.
  .filter(([name]) => name !== "Error")
  .map(toComponent)
  .join("\n\n")}

/** Each operation of the API: what it needs, and what it answers. */
export interface Operations {
${operations.join("\n")}
}
`;

const { stdout, stderr, status } = spawnSync(
  "node_modules/.bin/biome",
  ["format", "--stdin-file-path=src/api.ts"],
  { input: text, encoding: "utf8", maxBuffer: 50_000_000 },
);
if (status !== 0) throw new Error(stderr);

if (!isCheck) await writeFile(target, stdout);
else if ((await readFile(target, "utf8")) !== stdout) {
  console.error("src/api.ts is not the one of its contract. Run: pnpm run api:generate");
  process.exitCode = 1;
}
