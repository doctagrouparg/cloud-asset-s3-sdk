import { type CloudAssetS3, ConflictError } from "cloud-asset-s3";

// Tries again everything that failed and can still end well.
export async function retryFailed(cloud: CloudAssetS3) {
  let retried = 0;
  for await (const { id } of cloud.jobs.list({ status: "FAILED" })) {
    try {
      await cloud.jobs.retry(id);
      retried++;
    } catch (error) {
      // Its file is not valid, or it is not kept any more.
      if (!(error instanceof ConflictError)) throw error;
    }
  }
  return retried;
}
