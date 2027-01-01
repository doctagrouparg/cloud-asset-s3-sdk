import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { get, type IncomingMessage } from "node:http";
import { inject } from "vitest";
import { CloudAssetS3, type ProjectScope } from "../../src/index.js";

const baseUrl = inject("baseUrl");
const { components } = JSON.parse(inject("contract")) as {
  components: { schemas: { ProjectScope: { enum: ProjectScope[] } } };
};

export const open = (apiKey: string) => new CloudAssetS3({ apiKey, baseUrl });
export const platform = open(inject("platformKey"));
export const fileOf = (name: string) => `${inject("files")}/${name}`;
export const slugOf = (name: string) =>
  `${name.toLowerCase().replaceAll(" ", "-")}-${randomUUID().slice(0, 8)}`;

// An application with its own project, so that no test sees what another one does. Its key can do everything
// that the one of a project can.
export async function openShop(name = "Tienda Norte") {
  const project = await platform.projects.create({ name, slug: slugOf(name) });
  const { key } = await platform
    .forProject(project.id)
    .apiKeys.create({ name: `Backend de ${name}`, scopes: components.schemas.ProjectScope.enum });
  return { project, cloud: open(key) };
}

// What somebody who opens that address gets. Not every machine knows where media.localhost is.
export async function see(url: string) {
  const { host, port, pathname, search } = new URL(url);
  const request = get({
    host: "127.0.0.1",
    port,
    path: `${pathname}${search}`,
    headers: { Host: host },
  });
  const [response] = (await once(request, "response")) as [IncomingMessage];
  response.resume();
  return { status: response.statusCode, type: response.headers["content-type"] };
}
