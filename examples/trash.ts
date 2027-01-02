import type { CloudAssetS3 } from "cloud-asset-s3";

// Nobody sees it any more, and until that moment it can come back.
export async function throwAway(cloud: CloudAssetS3, assetId: string) {
  const { asset } = await cloud.assets.remove(assetId);
  return asset.purgeAt;
}

// The same with many, up to 100 at once. It returns how many were there.
export async function throwAwayAll(cloud: CloudAssetS3, assetIds: string[]) {
  const results = await cloud.assets.removeMany(assetIds);
  return results.filter(({ result }) => result !== "NOT_FOUND").length;
}

// What is deleted for good in the next days, and first what has less time left.
export async function tellLastChance(cloud: CloudAssetS3, days: number) {
  const limit = new Date(Date.now() + days * 24 * 60 * 60 * 1_000).toISOString();
  const lines: string[] = [];
  for await (const asset of cloud.assets.list({ trashed: true, sort: "purgeAt" })) {
    // All the others have more time.
    if (!asset.purgeAt || asset.purgeAt > limit) break;
    lines.push(`${asset.originalName}: hasta ${asset.purgeAt}`);
  }
  return lines;
}

// It comes back private, to its folder or, if that one is not there any more, to none.
export async function takeBack(cloud: CloudAssetS3, assetId: string) {
  const { asset } = await cloud.assets.restore(assetId);
  return asset.folderId;
}

// What is in the trash counts in the quota, so to have room it is purged. Nobody can take it back. It needs
// a key with assets:purge.
export async function makeRoom(cloud: CloudAssetS3) {
  let purged = 0;
  const { storageBytes } = await cloud.usage.getQuotas();
  if (storageBytes.state === "OK") return purged;
  // One that is still being processed cannot be purged yet.
  for await (const { id } of cloud.assets.list({ trashed: true, status: "READY" })) {
    await cloud.assets.purge(id);
    purged++;
  }
  return purged;
}
