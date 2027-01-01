import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    baseUrl: string;
    // It works in every project, so each test can have its own ones.
    platformKey: string;
    // The openapi.json that this package is made from.
    contract: string;
    // The folder with the files that the tests upload.
    files: string;
  }
}

const repository = "doctagrouparg/cloud-asset-s3-backend";
const project = `cloud-asset-s3-test-sdk-${process.pid}`;
const images = { API_IMAGE: `${project}-api`, GATE_IMAGE: `${project}-gate` };
const read = (path: string) => readFile(new URL(path, import.meta.url), "utf8");

const run = (command: string, args: string[], options: { env?: object; input?: string } = {}) =>
  execFileSync(command, args, {
    input: options.input,
    env: { ...process.env, ...options.env },
    maxBuffer: 100_000_000,
    stdio: ["pipe", "pipe", "pipe"],
  });

// The address of the files goes in what the API answers, so its port has to be known before starting.
const findPort = () =>
  new Promise<number>((done, fail) => {
    const server = createServer().once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => done(typeof address === "object" && address ? address.port : 0));
    });
  });

// What has to be deleted at the end, from the last one to the first one: the containers need their compose.yaml.
// Vitest has its own way to do this, but it skips it when someone presses Ctrl+C.
const cleaning: (() => void)[] = [];
process.once("exit", () => {
  for (const clean of cleaning.reverse()) clean();
});

const createFolder = () => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "cloud-asset-s3-sdk-")));
  cleaning.push(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
};

const download = (commit: string) => {
  const folder = createFolder();
  const git = (...args: string[]) => run("git", ["-C", folder, ...args]);
  git("init", "--quiet");
  git("fetch", "--quiet", "--depth=1", `https://github.com/${repository}.git`, commit);
  git("checkout", "--quiet", "FETCH_HEAD");
  return folder;
};

// The real API, with its database, its workers, its storage and who delivers the files. It is made from the
// public code of the backend, in the commit that contract.json says: it needs no image that somebody has
// published, and no permission.
export default async function setup({ provide }: TestProject) {
  const { version } = JSON.parse(await read("../../contract.json")) as { version: string };
  const answer = await fetch(
    `https://raw.githubusercontent.com/${repository}/${version}/openapi.json`,
  );
  if (!answer.ok) throw new Error(`There is no contract of the version ${version}`);
  provide("contract", await answer.text());

  // To try one that is not on GitHub yet: API_SOURCE=../cloud-asset-s3-backend pnpm run test:api
  const { API_SOURCE } = process.env;
  const source = API_SOURCE ? resolve(API_SOURCE) : download(version);

  const [port, mediaPort] = [await findPort(), await findPort()];
  const env = {
    ...images,
    PORT: `${port}`,
    MEDIA_PORT: `${mediaPort}`,
    // The dashboard does not start, but compose.yaml asks for its port.
    DASHBOARD_PORT: "0",
  };
  const own = new URL("compose.yaml", import.meta.url).pathname;
  const files = ["--file", join(source, "compose.yaml"), "--file", own];
  const compose = (args: string[], input?: string) =>
    run("docker", ["compose", "--project-name", project, ...files, ...args], {
      env,
      ...(input !== undefined && { input }),
    });

  cleaning.push(() => {
    compose(["down", "--volumes"]);
    run("docker", ["image", "rm", "--force", ...Object.values(images)]);
  });

  const programs = ["api", "image-worker", "video-worker", "scheduler", "gate"];
  try {
    compose(["up", "--build", "--wait", ...programs]);
  } catch (error) {
    const { stderr } = error as { stderr: Buffer };
    const format = "{{.Service}} {{.State}} {{.ExitCode}} {{.Health}}";
    const fine = /^(migrate exited 0|\S+ running 0 healthy)/;
    const failed = `${compose(["ps", "--all", "--format", format])}`
      .split("\n")
      .filter((line) => line && !fine.test(line))
      .map((line) => line.slice(0, line.indexOf(" ")));
    // If none did, it was not even built, and what Docker says is enough.
    const logs = failed.length > 0 && compose(["logs", "--no-color", "--tail", "20", ...failed]);
    const reason = logs || `${stderr}`.slice(-3_000);
    throw new Error(`The API did not start, so the SDK was not tried.\n${reason}`);
  }

  // FFmpeg is already in the image, so no photo or video has to be kept in this repository.
  const folder = createFolder();
  const make = (name: string, ...options: string[]) => {
    const command = ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", ...options, "pipe:1"];
    writeFileSync(join(folder, name), compose(["exec", "-T", "image-worker", ...command]));
  };
  const picture = "testsrc=size=1200x800:rate=25";
  make("foto.jpg", picture, "-frames:v", "1", "-c:v", "mjpeg", "-f", "image2pipe");
  make("animado.gif", "testsrc=size=64x64:rate=5", "-t", "1", "-f", "gif");
  const mp4 = ["-pix_fmt", "yuv420p", "-movflags", "frag_keyframe+empty_moov", "-f", "mp4"];
  make("video.mp4", picture, "-t", "2", "-c:v", "libx264", ...mp4);

  provide("files", folder);
  provide("baseUrl", `http://localhost:${port}`);
  const script = ["exec", "-T", "api", "node", "--input-type=module"];
  provide("platformKey", `${compose(script, await read("platform-key.js"))}`);
}
