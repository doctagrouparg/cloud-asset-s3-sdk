import { type CloudAssetS3, EditConflictError } from "cloud-asset-s3";

// The one with that name that is in no other one, or a new one.
async function findOrCreate(cloud: CloudAssetS3, name: string) {
  for await (const folder of cloud.folders.list({ parentId: "root", search: name })) {
    if (folder.name === name) return folder;
  }
  return cloud.folders.create({ name });
}

// Puts what is in no folder in the one of this year.
export async function putAway(cloud: CloudAssetS3, year: string) {
  const folder = await findOrCreate(cloud, year);

  let moved = 0;
  for await (const asset of cloud.assets.list({ folderId: "root" })) {
    try {
      await cloud.assets.move(asset, folder.id);
      moved++;
    } catch (error) {
      // Somebody changed it a moment ago, maybe to put it in its place.
      if (!(error instanceof EditConflictError)) throw error;
    }
  }
  return moved;
}

// Puts the folder of a product that is not sold any more in the one of the old ones, with everything that
// it has inside. The addresses of its files stay the same.
export async function archive(cloud: CloudAssetS3, product: string) {
  for await (const folder of cloud.folders.list({ search: product })) {
    if (folder.name !== product) continue;
    const { path } = await cloud.folders.move(folder, (await findOrCreate(cloud, "Archivo")).id);
    return path;
  }
  // There is none with that name.
  return null;
}

// Puts many files in a folder, 100 in each request. It returns the ones that are not there any more.
export async function moveAll(cloud: CloudAssetS3, assetIds: string[], folderId: string) {
  const missing: string[] = [];
  for (let start = 0; start < assetIds.length; start += 100) {
    const some = assetIds.slice(start, start + 100);
    for (const { id, result } of await cloud.assets.moveMany(some, folderId)) {
      if (result === "NOT_FOUND") missing.push(id);
    }
  }
  return missing;
}
