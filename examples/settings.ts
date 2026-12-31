import type { CloudAssetS3 } from "cloud-asset-s3";

// Longer videos in every project, up to what the platform lets. It needs a key of the platform.
export async function allowLongerVideos(platform: CloudAssetS3, minutes: number) {
  const { limits } = await platform.settings.get();
  const videoMaxSeconds = Math.min(minutes * 60, limits.videoMaxSeconds.max);
  const changed = await platform.settings.update({ videoMaxSeconds });
  return changed.limits.videoMaxSeconds.value;
}
