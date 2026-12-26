import { type CloudAssetS3, type ImageRules, NotFoundError } from "cloud-asset-s3";

const rules: ImageRules = {
  variants: [
    { name: "small", width: 400, format: "webp", quality: 75 },
    { name: "optimized", width: 1_600, format: "webp", quality: 80 },
  ],
};

// Leaves the profile of the project with those rules, whether it was there or not. The images that are
// there do not change: only the next ones.
export async function useMyProfile(cloud: CloudAssetS3, slug: string) {
  try {
    await cloud.profiles.images.get(slug);
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    return cloud.profiles.images.create({ slug, ...rules });
  }
  return cloud.profiles.images.createVersion(slug, rules);
}
