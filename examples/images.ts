import { type CloudAssetS3, UploadError, ValidationError } from "cloud-asset-s3";

// The photo of a product. The idempotency key is the ID that the photo has in this application: if this
// runs again, it is still the same asset.
export async function uploadPhoto(cloud: CloudAssetS3, path: string, photoId: string) {
  const image = await cloud.images.upload({
    file: path,
    folder: `productos/${photoId}`,
    createFolder: true,
    idempotencyKey: `foto-${photoId}`,
  });
  // It is not READY yet. With the ID of the asset, the application can ask later.
  return image;
}

// What to tell the person who chose the photo.
export async function uploadOrExplain(cloud: CloudAssetS3, path: string, photoId: string) {
  try {
    const { id } = await uploadPhoto(cloud, path, photoId);
    await cloud.assets.waitUntilReady(id);
    return "Tu foto está lista";
  } catch (error) {
    if (error instanceof UploadError && error.code === "UNSUPPORTED_GIF") {
      return "No aceptamos GIF: probá con un JPG";
    }
    // By its name it is not a photo, like one that ends in ".gif" or ".pdf": it is not even sent.
    if (error instanceof ValidationError) return "Ese archivo no sirve: probá con un JPG";
    throw error;
  }
}
