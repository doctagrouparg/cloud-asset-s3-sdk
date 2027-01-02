import type { ImageProfile, VideoProfile } from "./api.js";
import { type Body, Connection, type Query } from "./connection.js";
import { listByPage } from "./list.js";

export type NewImageProfile = Body<"POST /image-profiles">;
export type ImageRules = Body<"POST /image-profiles/{slug}/versions">;
export type NewVideoProfile = Body<"POST /video-profiles">;
export type VideoRules = Body<"POST /video-profiles/{slug}/versions">;

/** What comes out of each image. */
class AnyImageProfiles {
  readonly #connection: Connection;
  // It is the same address for the general ones.
  readonly #query: { platform?: true };

  constructor(connection: Connection, query: { platform?: true }) {
    this.#connection = connection;
    this.#query = query;
  }

  /** Each one in the version that is used now. */
  list(query: Omit<Query<"GET /image-profiles">, "platform"> = {}) {
    return listByPage(query, (query) =>
      this.#connection.send("GET /image-profiles", { query: { ...query, ...this.#query } }),
    );
  }

  get(slug: string): Promise<ImageProfile> {
    return this.#connection.call("GET /image-profiles/{slug}", {
      path: { slug },
      query: this.#query,
    });
  }

  listVersions(
    slug: string,
    query: Omit<Query<"GET /image-profiles/{slug}/versions">, "platform"> = {},
  ) {
    return listByPage(query, (query) =>
      this.#connection.send("GET /image-profiles/{slug}/versions", {
        path: { slug },
        query: { ...query, ...this.#query },
      }),
    );
  }

  /** A version never changes: this is a new one, for the next images. The ones that are there stay the same. */
  createVersion(slug: string, rules: ImageRules): Promise<ImageProfile> {
    return this.#connection.call("POST /image-profiles/{slug}/versions", {
      path: { slug },
      query: this.#query,
      body: rules,
    });
  }
}

/** What comes out of each image: the general ones, which are of the platform, and the ones of the project. */
export class ImageProfiles extends AnyImageProfiles {
  readonly #connection: Connection;
  /**
   * Only the general ones. Their list says how many projects use each one, because a new version is for all of
   * them: it needs a key of the platform with `platform-profiles:write`.
   */
  readonly platform: AnyImageProfiles;

  constructor(connection: Connection) {
    super(connection, {});
    this.#connection = connection;
    // They are of no project.
    this.platform = new AnyImageProfiles(new Connection(connection.optionsFor(undefined)), {
      platform: true,
    });
  }

  /** One of the project. To use it, say its `slug` in the `imageProfile` of the project. */
  create(profile: NewImageProfile): Promise<ImageProfile> {
    return this.#connection.call("POST /image-profiles", { body: profile });
  }
}

/** What comes out of each video. */
class AnyVideoProfiles {
  readonly #connection: Connection;
  // It is the same address for the general ones.
  readonly #query: { platform?: true };

  constructor(connection: Connection, query: { platform?: true }) {
    this.#connection = connection;
    this.#query = query;
  }

  /** Each one in the version that is used now. */
  list(query: Omit<Query<"GET /video-profiles">, "platform"> = {}) {
    return listByPage(query, (query) =>
      this.#connection.send("GET /video-profiles", { query: { ...query, ...this.#query } }),
    );
  }

  get(slug: string): Promise<VideoProfile> {
    return this.#connection.call("GET /video-profiles/{slug}", {
      path: { slug },
      query: this.#query,
    });
  }

  listVersions(
    slug: string,
    query: Omit<Query<"GET /video-profiles/{slug}/versions">, "platform"> = {},
  ) {
    return listByPage(query, (query) =>
      this.#connection.send("GET /video-profiles/{slug}/versions", {
        path: { slug },
        query: { ...query, ...this.#query },
      }),
    );
  }

  /** A version never changes: this is a new one, for the next videos. The ones that are there stay the same. */
  createVersion(slug: string, rules: VideoRules): Promise<VideoProfile> {
    return this.#connection.call("POST /video-profiles/{slug}/versions", {
      path: { slug },
      query: this.#query,
      body: rules,
    });
  }
}

/** What comes out of each video: the general ones, which are of the platform, and the ones of the project. */
export class VideoProfiles extends AnyVideoProfiles {
  readonly #connection: Connection;
  /**
   * Only the general ones. Their list says how many projects use each one, because a new version is for all of
   * them: it needs a key of the platform with `platform-profiles:write`.
   */
  readonly platform: AnyVideoProfiles;

  constructor(connection: Connection) {
    super(connection, {});
    this.#connection = connection;
    // They are of no project.
    this.platform = new AnyVideoProfiles(new Connection(connection.optionsFor(undefined)), {
      platform: true,
    });
  }

  /** One of the project. To use it, say its `slug` in the `videoProfile` of the project. */
  create(profile: NewVideoProfile): Promise<VideoProfile> {
    return this.#connection.call("POST /video-profiles", { body: profile });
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
