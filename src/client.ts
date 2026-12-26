import { type CloudAssetS3Options, Connection } from "./connection.js";

/**
 * The platform, as one application sees it. Create one and use it everywhere.
 *
 * ```ts
 * const cloud = new CloudAssetS3({
 *   apiKey: process.env.CLOUD_ASSET_S3_API_KEY ?? "",
 *   baseUrl: process.env.CLOUD_ASSET_S3_BASE_URL ?? "",
 * });
 * ```
 */
export class CloudAssetS3 {
  readonly #connection: Connection;

  constructor(options: CloudAssetS3Options) {
    this.#connection = new Connection(options);
  }

  /**
   * The same client, in another project. Only a key of the platform can work in several: the one of a
   * project gets an `AuthorizationError`. This one does not change.
   */
  forProject(projectId: string) {
    return new CloudAssetS3(this.#connection.optionsFor(projectId));
  }
}
