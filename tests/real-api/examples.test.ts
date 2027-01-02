import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { copyFile, readdir, readFile, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { expect, onTestFinished, test } from "vitest";
import { changeKey, findForgotten } from "../../examples/api-keys.js";
import { listNames, tellFailures, tellWhoUploaded, weighImages } from "../../examples/assets.js";
import { openGroup, tellInShort, tellToday } from "../../examples/audit.js";
import { createPhotoServer } from "../../examples/browser-upload/server.js";
import { stopUsingDomain, useDomain } from "../../examples/domains.js";
import { archive, moveAll, putAway } from "../../examples/folders.js";
import { uploadOrExplain, uploadPhoto } from "../../examples/images.js";
import { retryFailed } from "../../examples/jobs.js";
import { hide, isHidden, publish, showForAWhile, showList } from "../../examples/media.js";
import { changeForEverybody, useMyProfile } from "../../examples/profiles.js";
import { findOrOpen, giveItsLooks, openApplication } from "../../examples/projects.js";
import { allowLongerVideos } from "../../examples/settings.js";
import {
  makeRoom,
  takeBack,
  tellLastChance,
  throwAway,
  throwAwayAll,
} from "../../examples/trash.js";
import { uploadAll, uploadWithCancel } from "../../examples/uploads.js";
import { addUp, giveMoreRoom, tellProblems, tellQuotas } from "../../examples/usage.js";
import { join, leave, lockOut } from "../../examples/users.js";
import { chooseProfile, publishVideo } from "../../examples/videos.js";
import { askAgain, subscribe } from "../../examples/webhooks.js";
import type { ImageRules, UploadGrant } from "../../src/index.js";
import { fileOf, open, openShop, platform, see, slugOf } from "./shop.js";

const photo = fileOf("foto.jpg");
const errorOf = (promise: Promise<unknown>) => promise.catch((error: Error) => error.name);

test("every example is tried here", async () => {
  const code = await readFile(new URL(import.meta.url), "utf8");
  for (const name of await readdir(new URL("../../examples", import.meta.url))) {
    expect(code).toContain(`from "../../examples/${name.replace(".ts", "")}`);
  }
});

test("opens an application, and changes its key", async () => {
  const slug = slugOf("Tienda Norte");
  const { project, key } = await openApplication(platform, "Tienda Norte", slug);
  expect(await findOrOpen(platform, "Tienda Norte", slug)).toEqual(project);

  const shop = open(key);
  const [image] = await uploadAll(shop, [{ id: "1", path: photo }], () => {});

  const keys = platform.forProject(project.id);
  expect(await keys.assets.get(`${image}`)).toMatchObject({ originalName: "foto.jpg" });
  const [{ id } = { id: "" }] = (await keys.apiKeys.list().page()).items;
  let installed = "";
  const { stillWork } = await changeKey(keys, id, async (next) => {
    installed = next;
  });
  expect(stillWork).toEqual([]);
  expect(await errorOf(shop.assets.list().page())).toBe("AuthenticationError");
  expect((await open(installed).assets.list().page()).items).toHaveLength(1);
  expect(await findForgotten(keys)).toEqual([]);
});

test("uploads photos, puts them in order, and deletes them", async () => {
  const { cloud } = await openShop();
  const first = await uploadPhoto(cloud, photo, "42");
  // Asking twice is still the same one.
  expect((await uploadPhoto(cloud, photo, "42")).id).toBe(first.id);
  expect(await uploadOrExplain(cloud, photo, "42")).toBe("Tu foto está lista");
  expect(await uploadOrExplain(cloud, fileOf("animado.gif"), "43")).toContain("no sirve");
  const disguised = fileOf(`${slugOf("animado")}.jpg`);
  await copyFile(fileOf("animado.gif"), disguised);
  expect(await uploadOrExplain(cloud, disguised, "43")).toContain("No aceptamos GIF");

  const lines: string[] = [];
  const photos = ["a", "b"].map((id) => ({ id, path: photo }));
  const ids = await uploadAll(cloud, photos, (line) => lines.push(line));
  expect(lines).toContain("b: 100 %");
  await Promise.all(ids.map((id) => cloud.assets.waitUntilReady(id)));
  expect(await weighImages(cloud)).toBeGreaterThan(1_000);

  expect(await putAway(cloud, "2027")).toBe(2);
  const [folder] = (await cloud.folders.list({ search: "2027" }).page()).items;
  expect(await listNames(cloud, `${folder?.id}`)).toEqual(["foto.jpg", "foto.jpg"]);
  expect(await archive(cloud, "2027")).toBe("archivo/2027");

  const [one = ""] = ids;
  expect(Date.parse(`${await throwAway(cloud, one)}`)).toBeGreaterThan(Date.now());
  expect(await takeBack(cloud, one)).toBe(folder?.id);
  expect(await makeRoom(cloud)).toBe(0);
  await cloud.assets.remove(one);
  await cloud.assets.purge(one);
  expect(await errorOf(cloud.assets.get(one))).toBe("NotFoundError");
});

test("moves many files, sends them to the trash, and tells it in short", async () => {
  const { cloud } = await openShop();
  const start = new Date().toISOString();
  const files = ["a", "b", "c"].map((id) => ({ id, path: photo }));
  const ids = (await uploadAll(cloud, files, () => {})) as string[];
  const lost = randomUUID();
  const { id: folderId } = await cloud.folders.create({ name: "productos" });
  await Promise.all(ids.map((id) => cloud.assets.waitUntilReady(id)));

  expect(await moveAll(cloud, [...ids, lost], folderId)).toEqual([lost]);
  expect(await listNames(cloud, folderId)).toHaveLength(3);
  expect(await errorOf(cloud.assets.moveMany(ids, lost))).toBe("NotFoundError");
  expect(await tellWhoUploaded(cloud, `${ids[0]}`)).toBe("Backend de Tienda Norte");

  expect(await throwAwayAll(cloud, [...ids, lost])).toBe(3);
  expect(await tellLastChance(cloud, 7)).toEqual([]);
  expect(await tellLastChance(cloud, 31)).toHaveLength(3);

  const lines = await tellInShort(cloud, start);
  expect(lines.filter((line) => line.includes("foto.jpg, foto.jpg, foto.jpg"))).toHaveLength(2);
  const groups: string[] = [];
  for await (const group of cloud.audit.listGroups({ from: start, limit: 2 })) {
    groups.push(group.id);
    expect(await openGroup(cloud, group)).toHaveLength(group.count);
  }
  expect(new Set(groups).size).toBe(groups.length);
  expect(groups).toHaveLength(lines.length);
});

test("cancels an upload", async () => {
  const { cloud } = await openShop();
  const { asset, cancel } = uploadWithCancel(cloud, photo);
  cancel();
  expect(await errorOf(asset)).toBe("AbortError");
  expect((await cloud.assets.list({ status: "READY" }).page()).items).toEqual([]);
});

test("publishes a photo, hides it, and shows it for a while", async () => {
  const { cloud } = await openShop();
  const { id } = await uploadPhoto(cloud, photo, "1");
  await cloud.assets.waitUntilReady(id);

  const url = await publish(cloud, id);
  expect(await see(url)).toMatchObject({ status: 200, type: expect.stringContaining("image/") });

  await hide(cloud, id);
  await expect.poll(() => isHidden(cloud, id), { timeout: 30_000 }).toBe(true);
  expect(await see(url)).toMatchObject({ status: 404 });

  expect(await see((await showForAWhile(cloud, id)).url)).toMatchObject({ status: 200 });
  const list = await showList(cloud, [id]);
  expect(await see(`${list.get(id)}`)).toMatchObject({ status: 200 });
});

test("publishes a video", async () => {
  const { project, cloud } = await openShop();
  await chooseProfile(platform, project.id, "short");
  const { url, poster, kind } = await publishVideo(cloud, fileOf("video.mp4"));
  expect(kind).toBe("MP4");
  expect(await see(url)).toMatchObject({ status: 200, type: "video/mp4" });
  expect(await see(poster)).toMatchObject({ status: 200 });
});

test("tells which files failed", async () => {
  const { cloud } = await openShop();
  // Only its start is fine, so it is the worker that finds out.
  const broken = fileOf(`${slugOf("rota")}.jpg`);
  await writeFile(broken, (await readFile(photo)).subarray(0, 4_000));
  const { id, originalName } = await cloud.images.upload({ file: broken });
  expect(await errorOf(cloud.assets.waitUntilReady(id))).toBe("ProcessingError");

  expect(await retryFailed(cloud)).toEqual([originalName]);
  expect(await tellFailures(cloud)).toEqual([expect.stringContaining("hay que subirlo de nuevo")]);
});

test("lets a page send its own photo", async () => {
  const { project, cloud } = await openShop();
  const origin = "http://localhost:3000";
  await platform.projects.update(project, {
    browserUploadEnabled: true,
    browserUploadOrigins: [origin],
  });
  const server = createPhotoServer(cloud).listen(0, "127.0.0.1");
  onTestFinished(() => void server.close());
  await once(server, "listening");

  const bytes = await readFile(photo);
  const asked = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/fotos`, {
    method: "POST",
    body: JSON.stringify({ name: "foto.jpg", type: "image/jpeg", size: bytes.length }),
  });
  const { url, idempotencyKey } = (await asked.json()) as UploadGrant;

  // What the page does, with any client of tus.
  const sent = await fetch(`${url}`, {
    method: "PATCH",
    headers: {
      Origin: origin,
      "Tus-Resumable": "1.0.0",
      "Upload-Offset": "0",
      "Content-Type": "application/offset+octet-stream",
    },
    body: bytes,
  });
  expect(sent.status).toBe(204);
  const done = await fetch(`${url}/complete`, {
    method: "POST",
    headers: { Origin: origin, "Idempotency-Key": idempotencyKey },
  });
  const { data } = (await done.json()) as { data: { id: string } };
  const [folder] = (await cloud.folders.list({ search: "clientes" }).page()).items;
  expect(await cloud.assets.waitUntilReady(data.id)).toMatchObject({ folderId: folder?.id });
});

test("changes what comes out of each image", async () => {
  const { cloud } = await openShop();
  expect(await useMyProfile(cloud, "productos")).toMatchObject({ version: 1 });
  expect(await useMyProfile(cloud, "productos")).toMatchObject({ version: 2 });
});

test("asks to be told, and adds a domain", async () => {
  const { cloud } = await openShop();
  // Nothing arrives there: the API does not send anything to this machine.
  const { id, secret } = await subscribe(cloud, "https://tienda-norte.test/avisos");
  expect(secret).toMatch(/^whsec_/);
  expect(await askAgain(cloud, id)).toBe(0);

  const name = `${slugOf("cdn")}.tienda-norte.test`;
  expect(await useDomain(cloud, name)).toContain("todavía no");
  await stopUsingDomain(cloud, name);
  expect((await cloud.domains.list().page()).items).toEqual([]);
});

test("gives a project its color and its image", async () => {
  const { project, cloud } = await openShop();
  const { projects } = platform;
  expect(await errorOf(projects.getImage(project.id))).toBe("NotFoundError");

  const changed = await giveItsLooks(platform, project.id, "#1f7a5c", photo);
  expect(changed).toMatchObject({ color: { from: "#1f7a5c" }, imageUrl: expect.any(String) });
  // The start of a WebP.
  const image = Buffer.from(await projects.getImage(project.id));
  expect(`${image.subarray(0, 4)}${image.subarray(8, 12)}`).toBe("RIFFWEBP");

  const big = await projects
    .setImage(project.id, Buffer.alloc(3 * 1024 ** 2))
    .catch((error) => error);
  expect(big).toMatchObject({ name: "ValidationError", code: "VALIDATION_ERROR", status: 400 });
  expect(big.details).toEqual([{ field: "body", message: "La imagen puede pesar hasta 2 MB" }]);
  expect(await errorOf(projects.setImage(project.id, fileOf("animado.gif")))).toBe(
    "ValidationError",
  );
  expect(await errorOf(cloud.projects.setImage(project.id, photo))).toBe("AuthorizationError");

  expect(await projects.removeImage(project.id)).toMatchObject({ imageUrl: null });
});

test("looks at all the projects, and the key of one cannot", async () => {
  const { project, cloud } = await openShop();
  const { id } = await uploadPhoto(cloud, photo, "1");
  await cloud.assets.waitUntilReady(id);
  await platform.projects.setQuotas(project, { storageBytes: 1, assets: 9, videoMinutes: 1 });
  expect(await tellProblems(platform)).toContainEqual(
    expect.stringMatching(`^${project.slug}: usa \\d+ de 1 \\(storageBytes\\)$`),
  );

  const { projects } = await platform.forProject(project.id).usage.getOverview();
  expect(projects.map(({ id }) => id)).toEqual([project.id]);
  expect(projects[0]?.days).toHaveLength(30);

  expect(await errorOf(cloud.usage.getOverview())).toBe("AuthorizationError");
  expect(await errorOf(cloud.profiles.images.platform.list().page())).toBe("AuthorizationError");
  expect(await errorOf(cloud.profiles.videos.platform.get("general"))).toBe("AuthorizationError");
});

test("looks at what the project uses, and gives it more room", async () => {
  const { project, cloud } = await openShop();
  expect(await tellQuotas(cloud)).toEqual([]);
  const month = new Date().toISOString().slice(0, 7);
  expect(await addUp(cloud, month)).toMatchObject({ uploads: 0, deliveries: 0 });

  const { storageBytes } = await platform.projects.getQuotas(project.id);
  const given = await giveMoreRoom(platform, project.id);
  expect(given.storageBytes.limit).toBe(storageBytes.limit * 2);
});

test("runs the platform: its people, its limits, and what was done", async () => {
  const email = `${slugOf("ana")}@ejemplo.test`;
  const { id, link } = await join(platform, email, "Ana");
  expect(link).toMatch(/^http/);
  expect((await lockOut(platform, id)).url).not.toBe(link);
  await leave(platform, email);
  expect(await errorOf(platform.users.get(id))).toBe("NotFoundError");

  expect(await allowLongerVideos(platform, 7)).toBe(7 * 60);

  const { project, cloud } = await openShop();
  expect(project.enabled).toBe(true);
  expect(await tellToday(cloud)).toContainEqual(expect.stringContaining("api-key.created"));
});

test("with the key of a shop, what is of another one does not exist", async () => {
  const [north, south] = [await openShop("Tienda Norte"), await openShop("Tienda Sur")];
  const { id } = await uploadPhoto(south.cloud, photo, "1");
  const folder = await south.cloud.folders.create({ name: "Ofertas" });

  expect(await errorOf(north.cloud.assets.get(id))).toBe("NotFoundError");
  expect(await errorOf(north.cloud.assets.remove(id))).toBe("NotFoundError");
  expect(await errorOf(north.cloud.folders.get(folder.id))).toBe("NotFoundError");
  expect((await north.cloud.assets.list().page()).items).toEqual([]);
  expect(await south.cloud.assets.get(id)).toMatchObject({ id });
});

// The last one: it is the profile that the images of the other tests use.
test("changes what comes out of each image for every project", async () => {
  const { images } = platform.profiles;
  const { variants, version } = await images.platform.get("general");
  const rules = variants as ImageRules["variants"];
  const [first, ...rest] = rules;
  const next = { variants: [{ ...first, quality: 70 }, ...rest] } as ImageRules;

  const { total } = await platform.projects.list({ pageSize: 1 }).page();
  const changed = await changeForEverybody(platform, "general", next);
  expect(changed?.version).toBe(version + 1);
  expect(changed?.projects).toBeLessThanOrEqual(total);
  expect((await images.platform.listVersions("general").page()).total).toBe(version + 1);
  expect(await changeForEverybody(platform, "no-existe", next)).toBeNull();
});
