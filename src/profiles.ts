import type { ImageProfile, VideoProfile } from "./api.js";
import type { Body, Connection, Query } from "./connection.js";
import { listByPage } from "./list.js";

export type NewImageProfile = Body<"POST /image-profiles">;
export type ImageRules = Body<"POST /image-profiles/{slug}/versions">;
export type NewVideoProfile = Body<"POST /video-profiles">;
export type VideoRules = Body<"POST /video-profiles/{slug}/versions">;

/** What comes out of each image. */
export class ImageProfiles {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  /** The ones of the platform and the ones of the project, each one in the version that is used now. */
  list(query: Query<"GET /image-profiles"> = {}) {
    return listByPage(query, (query) => this.#connection.send("GET /image-profiles", { query }));
  }

  get(slug: string): Promise<ImageProfile> {
    return this.#connection.call("GET /image-profiles/{slug}", { path: { slug } });
  }

  /** One of the project. To use it, say its `slug` in the `imageProfile` of the project. */
  create(profile: NewImageProfile): Promise<ImageProfile> {
    return this.#connection.call("POST /image-profiles", { body: profile });
  }

  listVersions(slug: string, query: Query<"GET /image-profiles/{slug}/versions"> = {}) {
    return listByPage(query, (query) =>
      this.#connection.send("GET /image-profiles/{slug}/versions", { path: { slug }, query }),
    );
  }

  /** A version never changes: this is a new one, for the next images. The ones that are there stay the same. */
  createVersion(slug: string, rules: ImageRules): Promise<ImageProfile> {
    return this.#connection.call("POST /image-profiles/{slug}/versions", {
      path: { slug },
      body: rules,
    });
  }
}

/** What comes out of each video. */
export class VideoProfiles {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  /** The ones of the platform and the ones of the project, each one in the version that is used now. */
  list(query: Query<"GET /video-profiles"> = {}) {
    return listByPage(query, (query) => this.#connection.send("GET /video-profiles", { query }));
  }

  get(slug: string): Promise<VideoProfile> {
    return this.#connection.call("GET /video-profiles/{slug}", { path: { slug } });
  }

  /** One of the project. To use it, say its `slug` in the `videoProfile` of the project. */
  create(profile: NewVideoProfile): Promise<VideoProfile> {
    return this.#connection.call("POST /video-profiles", { body: profile });
  }

  listVersions(slug: string, query: Query<"GET /video-profiles/{slug}/versions"> = {}) {
    return listByPage(query, (query) =>
      this.#connection.send("GET /video-profiles/{slug}/versions", { path: { slug }, query }),
    );
  }

  /** A version never changes: this is a new one, for the next videos. The ones that are there stay the same. */
  createVersion(slug: string, rules: VideoRules): Promise<VideoProfile> {
    return this.#connection.call("POST /video-profiles/{slug}/versions", {
      path: { slug },
      body: rules,
    });
  }
}

/** What comes out of each file: its sizes, its formats and its quality. */
export class Profiles {
  readonly images: ImageProfiles;
  readonly videos: VideoProfiles;

  constructor(connection: Connection) {
    this.images = new ImageProfiles(connection);
    this.videos = new VideoProfiles(connection);
  }
}
