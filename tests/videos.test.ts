import { expect, test } from "vitest";
import { chooseProfile, publishVideo } from "../examples/videos.js";
import { type Answer, errorOf, startApi } from "./api.js";
import { createFile, MB, randomFile, startUploads, streamOf } from "./uploads.js";

const address = "https://media.ejemplo.test/v1";
const video = (files: Record<string, string>): Answer => ({
  data: {
    id: "v1",
    type: "VIDEO",
    status: "READY",
    variants: Object.entries(files).map(([name, file]) => ({ name, url: `${address}/${file}` })),
  },
});
const mp4 = { poster: "poster.webp", "720p": "720p.mp4", "1080p": "1080p.mp4" };

test.each([
  ["general", { ...mp4, hls: "master.m3u8" }, "master.m3u8", "HLS"],
  ["short", mp4, "720p.mp4", "MP4"],
])("the example with the %s profile gives the page what there is", async (_, files, file, kind) => {
  const { cloud, questions } = await startUploads({
    routes: {
      "GET /assets/asset-v1": video(files),
      "GET /assets/v1": video(files),
      "POST /assets/access": { data: [{ id: "v1", result: "APPLIED" }] },
      "POST /uploads/address/complete": { data: { id: "v1", type: "VIDEO", status: "QUEUED" } },
    },
  });

  expect(await publishVideo(cloud, await createFile(randomFile(10), "fiesta.MOV"))).toEqual({
    url: `${address}/${file}`,
    poster: `${address}/poster.webp`,
    kind,
  });
  expect(questions[0]?.body).toMatchObject({ contentType: "video/quicktime" });
});

test("one without its usual files gives the biggest", async () => {
  const { cloud } = await startApi({
    "GET /assets/v1": video({ poster: "p.webp", "480p": "480p.mp4" }),
  });
  expect(await cloud.media.getUrl("v1")).toBe(`${address}/480p.mp4`);
});

test("a quality that the video does not have is a NotFoundError", async () => {
  const { cloud } = await startApi({
    "GET /assets/v1": video({ poster: "p.webp", "720p": "a.mp4" }),
  });
  for (const variant of ["1080p", "hls"]) {
    expect(await errorOf(cloud.media.getUrl("v1", { variant }))).toMatchObject({
      name: "NotFoundError",
    });
  }
});

test("a big one from a stream goes on where it was cut, and it is one asset", async () => {
  const content = randomFile(40 * MB);
  const { cloud, uploads, sent } = await startUploads({ parts: ["fine", "fine", "half", "cut"] });

  await cloud.videos.upload({
    file: streamOf(content),
    originalName: "fiesta.mp4",
    contentType: "video/mp4",
    bytes: content.length,
  });

  expect(uploads()).toHaveLength(1);
  expect(uploads()[0]?.arrived.equals(content)).toBe(true);
  for (const { body } of sent()) expect((body as Buffer).length).toBeLessThanOrEqual(8 * MB);
});

test("one that is too long is an UploadError, with its code", async () => {
  const reason = { code: "DURATION_EXCEEDED", message: "Dura más de 5 minutos" };
  const { cloud } = await startUploads({ asset: { status: "FAILED", error: reason } });
  const file = await createFile(randomFile(10), "larga.mp4");
  expect(await errorOf(cloud.videos.upload({ file }))).toMatchObject({
    name: "UploadError",
    ...reason,
  });
});

test("a photo is not a video", async () => {
  const { cloud, questions } = await startUploads();
  const file = await createFile(randomFile(10), "foto.jpg");
  expect(await errorOf(cloud.videos.upload({ file: file }))).toMatchObject({
    name: "ValidationError",
    message: expect.stringContaining("images.upload()"),
  });
  expect(questions).toEqual([]);
});

test("the video profiles have their versions, and each project chooses one", async () => {
  const onePage = { total: 1, totalPages: 1 };
  const profile = { id: "p1", slug: "cine", version: 1, hls: [720, 1080], mp4: [720] };
  const updatedAt = "2026-12-26T12:00:00.000Z";
  const { cloud, questions } = await startApi({
    "GET /video-profiles": { data: [profile], meta: onePage },
    "GET /video-profiles/cine": { data: profile },
    "POST /video-profiles": { status: 201, data: profile },
    "GET /video-profiles/cine/versions": { data: [profile], meta: onePage },
    "POST /video-profiles/cine/versions": { status: 201, data: { ...profile, version: 2 } },
    "GET /projects/p1": { data: { id: "p1", updatedAt } },
    "PATCH /projects/p1": { data: { id: "p1", videoProfile: "cine" } },
  });
  const { videos } = cloud.profiles;

  await videos.create({ slug: "cine", hls: [720, 1080], mp4: [720] });
  expect(await videos.get("cine")).toEqual(profile);
  expect(await videos.createVersion("cine", { mp4: [720] })).toMatchObject({ version: 2 });
  expect((await videos.list().page()).items).toEqual([profile]);
  expect((await videos.listVersions("cine").page()).items).toEqual([profile]);
  expect(questions[2]?.body).toEqual({ mp4: [720] });

  expect(await chooseProfile(cloud, "p1", "cine")).toMatchObject({ videoProfile: "cine" });
  expect(questions.at(-1)?.body).toEqual({ videoProfile: "cine", updatedAt });
});
