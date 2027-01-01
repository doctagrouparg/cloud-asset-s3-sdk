import type { CloudAssetS3 } from "cloud-asset-s3";

// What was done today, one line for each thing.
export async function tellToday(cloud: CloudAssetS3) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const lines: string[] = [];
  for await (const { createdAt, actor, action, resourceId } of cloud.audit.list({
    from: today.toISOString(),
  })) {
    lines.push(`${createdAt} ${actor.name ?? actor.type}: ${action} ${resourceId ?? ""}`.trim());
  }
  return lines;
}
