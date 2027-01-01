import type { CloudAssetS3 } from "cloud-asset-s3";

// The photos of a shop, from an address of the shop. Before, somebody has to add the domain in Cloudflare.
// Running it again is fine: a new certificate can take some minutes.
export async function useDomain(cloud: CloudAssetS3, name: string) {
  let domain = await findDomain(cloud, name);
  domain ??= await cloud.domains.create({ name });
  const { status, error } = await cloud.domains.verify(domain.id);
  // One that already worked is still ACTIVE, although this time it did not answer.
  return status === "ACTIVE" ? `${name} ya entrega los archivos` : `${name} todavía no: ${error}`;
}

export async function stopUsingDomain(cloud: CloudAssetS3, name: string) {
  const domain = await findDomain(cloud, name);
  if (domain) await cloud.domains.remove(domain.id);
}

async function findDomain(cloud: CloudAssetS3, name: string) {
  for await (const domain of cloud.domains.list()) {
    if (domain.name === name) return domain;
  }
  return undefined;
}
