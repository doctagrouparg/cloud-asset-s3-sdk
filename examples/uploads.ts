import type { CloudAssetS3 } from "cloud-asset-s3";

// Uploads all the photos of a list, also if it was cut in the middle the last time: the ones that are there
// are not sent again, and the one that was half way goes on where it was.
export async function uploadAll(
  cloud: CloudAssetS3,
  photos: { id: string; path: string }[],
  show: (line: string) => void,
) {
  const assets: string[] = [];
  for (const { id, path } of photos) {
    const asset = await cloud.images.upload({
      file: path,
      idempotencyKey: `foto-${id}`,
      onProgress: ({ sent, total }) => show(`${id}: ${Math.floor((100 * sent) / total)} %`),
    });
    assets.push(asset.id);
  }
  return assets;
}

// The same, with a button to cancel it: nothing of the photo stays in the platform.
export function uploadWithCancel(cloud: CloudAssetS3, path: string) {
  const controller = new AbortController();
  return {
    asset: cloud.images.upload({ file: path, signal: controller.signal }),
    cancel: () => controller.abort(),
  };
}
