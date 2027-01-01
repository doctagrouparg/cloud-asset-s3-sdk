import type { CloudAssetS3 } from "cloud-asset-s3";

// Shows a photo to everybody. Its address never changes, so the application can keep it.
export async function publish(cloud: CloudAssetS3, assetId: string) {
  await cloud.assets.setAccess([assetId], "PUBLIC");
  return cloud.media.getUrl(assetId);
}

// And stops showing it. From then on, that address answers with a 404.
export async function hide(cloud: CloudAssetS3, assetId: string) {
  const [change] = await cloud.assets.setAccess([assetId], "PRIVATE");
  // If it is PENDING it is saved, and it takes a moment more.
  return change?.result === "APPLIED";
}

// For when it was PENDING: if nobody sees it any more.
export async function isHidden(cloud: CloudAssetS3, assetId: string) {
  const { access, accessPending } = await cloud.assets.get(assetId);
  return access === "PRIVATE" && !accessPending;
}

// The photo of somebody's document, for whoever has the right to see it, during five minutes.
export async function showForAWhile(cloud: CloudAssetS3, assetId: string) {
  const { url, expiresAt } = await cloud.media.getSignedUrl(assetId, {
    variant: "large",
    expiresIn: 300,
  });
  return { url, expiresAt };
}

// Private photos in a list, each one at least 320 pixels wide. It does not matter how the files of each
// profile are called, nor how many there are.
export async function showList(cloud: CloudAssetS3, assetIds: string[]) {
  const urls = new Map<string, string>();
  for (let start = 0; start < assetIds.length; start += 100) {
    const some = assetIds.slice(start, start + 100);
    for (const { assetId, url } of await cloud.media.getSignedUrls(some, { minWidth: 320 })) {
      urls.set(assetId, url);
    }
  }
  return urls;
}
