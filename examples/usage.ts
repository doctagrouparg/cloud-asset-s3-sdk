import type { CloudAssetS3 } from "cloud-asset-s3";

// How much of each thing is left, to tell whoever runs the application before it runs out.
export async function tellQuotas(cloud: CloudAssetS3) {
  const { storageBytes, assets, videoMinutes } = await cloud.usage.getQuotas();
  return Object.entries({ storageBytes, assets, videoMinutes })
    .filter(([, { state }]) => state !== "OK")
    .map(([name, { used, limit }]) => `${name}: ${Math.floor((100 * used) / limit)} %`);
}

// What was uploaded and seen in a month, like "2026-12".
export async function addUp(cloud: CloudAssetS3, month: string) {
  const lastDay = new Date(`${month}-01T00:00:00Z`);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  const days = await cloud.usage.getDaily({
    from: `${month}-01`,
    to: lastDay.toISOString().slice(0, 10),
  });

  let uploads = 0;
  let deliveries = 0;
  for (const day of days) {
    uploads += day.uploads;
    deliveries += day.deliveries;
  }
  return { days: days.length, uploads, deliveries };
}

// Twice the room for a project. It needs a key of the platform.
export async function giveMoreRoom(platform: CloudAssetS3, projectId: string) {
  const { updatedAt, ...quotas } = await platform.projects.getQuotas(projectId);
  return platform.projects.setQuotas(
    { id: projectId, updatedAt },
    {
      storageBytes: quotas.storageBytes.limit * 2,
      assets: quotas.assets.limit,
      videoMinutes: quotas.videoMinutes.limit,
    },
  );
}
