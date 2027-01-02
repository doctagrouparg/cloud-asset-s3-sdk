import type { CloudAssetS3 } from "cloud-asset-s3";

// How much the images of a project weigh, however many they are.
export async function weighImages(cloud: CloudAssetS3) {
  let bytes = 0;
  for await (const image of cloud.images.list({ status: "READY" })) bytes += image.bytes ?? 0;
  return bytes;
}

// The names of what is in a folder, as a person would look for them.
export async function listNames(cloud: CloudAssetS3, folderId: string) {
  const names: string[] = [];
  for await (const { originalName } of cloud.assets.list({ folderId, sort: "name" })) {
    names.push(originalName);
  }
  return names;
}

// What did not end well, and what can be done about it.
export async function tellFailures(cloud: CloudAssetS3) {
  const lines: string[] = [];
  for await (const { id, originalName } of cloud.assets.list({ status: "FAILED" })) {
    const { error, canRetry } = await cloud.assets.get(id);
    const advice = canRetry ? "se puede reintentar" : "hay que subirlo de nuevo";
    lines.push(`${originalName}: ${error?.message} (${advice})`);
  }
  return lines;
}

// Who to ask about a file: a person, or the application that uploaded it.
export async function tellWhoUploaded(cloud: CloudAssetS3, assetId: string) {
  const { uploadedBy } = await cloud.assets.get(assetId);
  return uploadedBy?.name ?? "No se sabe";
}
