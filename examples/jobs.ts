import { type CloudAssetS3, ConflictError } from "cloud-asset-s3";

// Tries again everything that failed and can still end well. It returns the names of the other files, which
// have to be uploaded again.
export async function retryFailed(cloud: CloudAssetS3) {
  const lost: string[] = [];
  for await (const { id, originalName, canRetry } of cloud.jobs.list({ status: "FAILED" })) {
    if (!canRetry || !(await retry(cloud, id))) lost.push(originalName);
  }
  return lost;
}

async function retry(cloud: CloudAssetS3, id: string) {
  try {
    await cloud.jobs.retry(id);
    return true;
  } catch (error) {
    // Its original is not there any more. One like that does not stop the others.
    if (error instanceof ConflictError) return false;
    throw error;
  }
}
