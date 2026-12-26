import type { CloudAssetS3 } from "cloud-asset-s3";

// A new key in the place of another one, without a moment when neither works. "install" leaves the new one
// where the application reads it.
export async function changeKey(
  cloud: CloudAssetS3,
  id: string,
  install: (key: string) => Promise<void>,
) {
  const { apiKey, key } = await cloud.apiKeys.rotate(id);
  await install(key);

  const { createdKeys } = await cloud.apiKeys.revoke(id);
  return { apiKey, stillWork: createdKeys.map(({ name }) => name) };
}

// The ones that nobody used in the last 90 days.
export async function findForgotten(cloud: CloudAssetS3) {
  const limit = new Date(Date.now() - 90 * 24 * 60 * 60 * 1_000).toISOString();
  const forgotten: string[] = [];
  for await (const { name, status, createdAt, lastUsedAt } of cloud.apiKeys.list()) {
    if (status === "active" && (lastUsedAt ?? createdAt) < limit) forgotten.push(name);
  }
  return forgotten;
}
