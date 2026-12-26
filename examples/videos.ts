import type { CloudAssetS3 } from "cloud-asset-s3";

// Uploads a video and publishes it. What comes out depends on the profile of the project, so the page gets
// what there is: the list of HLS, which changes its quality with the connection, or only the MP4.
export async function publishVideo(cloud: CloudAssetS3, path: string) {
  const { id } = await cloud.videos.upload({ file: path });
  // It can take several minutes: a real application does not wait here, and is told by a webhook.
  await cloud.assets.waitUntilReady(id, { timeoutSeconds: 30 * 60 });
  await cloud.assets.setAccess([id], "PUBLIC");

  const url = await cloud.media.getUrl(id);
  const poster = await cloud.media.getUrl(id, { variant: "poster" });
  return { url, poster, kind: url.endsWith(".m3u8") ? "HLS" : "MP4" };
}

// Which one the next videos use: "general" makes HLS and MP4, and "short" only MP4, which is ready sooner.
// It needs a key of the platform.
export async function chooseProfile(platform: CloudAssetS3, projectId: string, slug: string) {
  const project = await platform.projects.get(projectId);
  return platform.projects.update(project, { videoProfile: slug });
}
