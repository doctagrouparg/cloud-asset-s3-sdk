import { type CloudAssetS3, EditConflictError } from "cloud-asset-s3";

// Puts what is in no folder in the one of this year.
export async function putAway(cloud: CloudAssetS3, year: string) {
  const { items } = await cloud.folders.list({ parentId: "root" }).page();
  const folder =
    items.find(({ name }) => name === year) ?? (await cloud.folders.create({ name: year }));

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
