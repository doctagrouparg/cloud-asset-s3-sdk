import type { AuditRecord, CloudAssetS3 } from "cloud-asset-s3";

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

// The same, as a person would tell it: what was done to many files at once is only one line.
export async function tellInShort(cloud: CloudAssetS3, from: string) {
  const lines: string[] = [];
  for await (const { actor, action, resources, count } of cloud.audit.listGroups({ from })) {
    const who = actor.person?.name ?? actor.name ?? actor.type;
    const names = resources.map(({ name, id }) => name ?? id).join(", ");
    const more = names && count > resources.length ? ` y ${count - resources.length} más` : "";
    lines.push(`${who}: ${action} ${names}${more}`.trim());
  }
  return lines;
}

// Everything that is in one of those. With its moment too, it is faster.
export async function openGroup(cloud: CloudAssetS3, group: AuditRecord) {
  const { requestId, action, createdAt } = group;
  const to = new Date(Date.parse(createdAt) + 1).toISOString();
  const ids: (string | null)[] = [];
  for await (const record of cloud.audit.list({ requestId, action, from: createdAt, to })) {
    ids.push(record.resourceId);
  }
  return ids;
}
