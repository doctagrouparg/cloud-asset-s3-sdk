import { randomBytes } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onTestFinished } from "vitest";
import { type Answer, cut, error, type Question, startApi } from "./api.js";

export const MB = 1024 ** 2;

export const createFile = async (content: Uint8Array, name = "foto.jpg") => {
  const folder = await mkdtemp(join(tmpdir(), "cloud-asset-s3-sdk-"));
  onTestFinished(() => rm(folder, { recursive: true }));
  const path = join(folder, name);
  await writeFile(path, content);
  return path;
};

// The same bytes in pieces that do not match the parts.
export async function* streamOf(content: Uint8Array, size = 300_000) {
  for (let start = 0; start < content.length; start += size) {
    yield content.subarray(start, start + size);
  }
}

export const randomFile = (bytes: number) => randomBytes(bytes);

// What happens with a part, or with the end of the file:
// - cut: the connection is cut, and nothing arrived.
// - half: it is cut in the middle.
// - lost: it arrived, and its answer did not.
type Trouble = "cut" | "half" | "lost" | "fine" | Answer;

interface Saved {
  file: Record<string, unknown>;
  arrived: Buffer;
  isWhole: boolean;
  isCancelled: boolean;
}

// The part of the API that receives files. Each idempotency key is an upload.
export async function startUploads({
  parts = [],
  ends = [],
  asset: more = {},
  routes = {},
}: {
  parts?: Trouble[];
  ends?: Trouble[];
  // What the asset has once its file arrived.
  asset?: object;
  routes?: Parameters<typeof startApi>[0];
} = {}) {
  const uploads = new Map<string, Saved>();
  const troubles = { parts: [...parts], ends: [...ends] };
  let baseUrl = "";

  const assetOf = (key: string, status: string) => ({
    id: `asset-${key}`,
    type: "IMAGE",
    status,
    ...uploads.get(key)?.file,
  });

  const create = ({ headers, body }: Question): Answer => {
    const key = `${headers["idempotency-key"]}`;
    const file = body as Record<string, unknown>;
    if (!uploads.get(key) || uploads.get(key)?.isCancelled) {
      uploads.set(key, { file, arrived: Buffer.alloc(0), isWhole: false, isCancelled: false });
    }
    const { isWhole } = uploads.get(key) as Saved;
    if (isWhole) return { status: 201, data: { asset: assetOf(key, "QUEUED"), upload: null } };
    // It is always the last one that was asked for.
    current = key;
    const url = `${baseUrl}/api/v1/uploads/address`;
    const upload = { url, expiresAt: "2026-12-26T13:00:00.000Z" };
    return { status: 201, data: { asset: assetOf(key, "UPLOADING"), upload } };
  };
  let current = "";
  const open = () => uploads.get(current) as Saved;

  const api = await startApi({
    "POST /uploads": create,
    "HEAD /uploads/address": () => ({
      text: "",
      headers: {
        "Upload-Offset": `${open().arrived.length}`,
        "Upload-Length": `${open().file.bytes}`,
      },
    }),
    "PATCH /uploads/address": ({ headers, body }) => {
      const trouble = troubles.parts.shift() ?? "fine";
      const part = body as Buffer;
      if (typeof trouble === "object") return trouble;
      if (trouble === "cut") return cut;
      if (Number(headers["upload-offset"]) !== open().arrived.length) return error(409, "CONFLICT");
      const arrived = trouble === "half" ? part.subarray(0, part.length / 2) : part;
      open().arrived = Buffer.concat([open().arrived, arrived]);
      return trouble === "fine" ? { status: 204 } : cut;
    },
    "POST /uploads/address/complete": () => {
      const trouble = troubles.ends.shift() ?? "fine";
      if (typeof trouble === "object") return trouble;
      open().isWhole = true;
      return trouble === "lost" ? cut : { data: { ...assetOf(current, "QUEUED"), ...more } };
    },
    "DELETE /uploads/address": () => {
      open().isCancelled = true;
      return { data: null };
    },
    ...routes,
  });
  baseUrl = api.baseUrl;
  return {
    ...api,
    uploads: () => [...uploads.values()],
    sent: () => api.questions.filter(({ route }) => route.startsWith("PATCH")),
    routes: () => api.questions.map(({ route }) => route),
  };
}
