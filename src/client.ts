import { ApiKeys } from "./api-keys.js";
import { Assets, Images, Videos } from "./assets.js";
import { Audit } from "./audit.js";
import { type CloudAssetS3Options, Connection } from "./connection.js";
import { Domains } from "./domains.js";
import { Folders } from "./folders.js";
import { Jobs } from "./jobs.js";
import { Media } from "./media.js";
import { Profiles } from "./profiles.js";
import { Projects } from "./projects.js";
import { Settings } from "./settings.js";
import { Uploads } from "./uploads.js";
import { Usage } from "./usage.js";
import { Users } from "./users.js";
import { Webhooks } from "./webhooks.js";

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
  readonly assets: Assets;
  readonly images: Images;
  readonly videos: Videos;
  readonly media: Media;
  readonly uploads: Uploads;
  readonly folders: Folders;
  readonly profiles: Profiles;
  readonly jobs: Jobs;
  readonly webhooks: Webhooks;
  readonly domains: Domains;
  readonly usage: Usage;
  readonly projects: Projects;
  readonly apiKeys: ApiKeys;
  readonly users: Users;
  readonly audit: Audit;
  readonly settings: Settings;

  constructor(options: CloudAssetS3Options) {
    const connection = new Connection(options);
    this.#connection = connection;
    this.assets = new Assets(connection);
    this.images = new Images(connection);
    this.videos = new Videos(connection);
    this.media = new Media(connection);
    this.uploads = new Uploads(connection);
    this.folders = new Folders(connection);
    this.profiles = new Profiles(connection);
    this.jobs = new Jobs(connection);
    this.webhooks = new Webhooks(connection);
    this.domains = new Domains(connection);
    this.usage = new Usage(connection);
    this.projects = new Projects(connection);
    this.apiKeys = new ApiKeys(connection);
    this.users = new Users(connection);
    this.audit = new Audit(connection);
    this.settings = new Settings(connection);
  }

  /**
   * The same client, in another project. Only a key of the platform can work in several: the one of a
   * project gets an `AuthorizationError`. This one does not change.
   */
  forProject(projectId: string) {
    return new CloudAssetS3(this.#connection.optionsFor(projectId));
  }
}
