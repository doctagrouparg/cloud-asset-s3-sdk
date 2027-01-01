import { readFile } from "node:fs/promises";

// npm runs it before publishing. A version covers the whole API: while something is pending, there is none.
const { pending } = JSON.parse(
  await readFile(new URL("../contract.json", import.meta.url), "utf8"),
) as { pending: Record<string, string> };

const missing = Object.entries(pending);
if (missing.length > 0) {
  const list = missing.map(([operation, ticket]) => `  ${operation} (${ticket})`).join("\n");
  console.error(`It cannot be published: this is in the API, and not here yet:\n${list}`);
  process.exitCode = 1;
}
