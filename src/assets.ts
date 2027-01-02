import type { Asset, AssetDetail } from "./api.js";
import type { Body, Connection, Data, Query } from "./connection.js";
import { NotFoundError, ProcessingError, TimeoutError } from "./errors.js";
import { listByCursor } from "./list.js";
import type { ImageType, VideoType } from "./source.js";
import { type UploadOptions, upload } from "./upload.js";
import { wait } from "./wait.js";

export type AssetsQuery = Query<"GET /assets">;

export type Access = Body<"POST /assets/access">["access"];
export type AccessResult = Data<"POST /assets/access">[number];
export type MoveResult = Data<"POST /assets/move">[number];
export type RemoveResult = Data<"POST /assets/trash">[number];

export type TrashedAsset = Data<"DELETE /assets/{id}">;
export type PurgedAsset = Data<"POST /assets/{id}/purge">;

export interface WaitOptions {
  /** Until when. 10 minutes if you do not say it: a long video can need more. */
  timeoutSeconds?: number | undefined;
  /** To stop waiting. */
  signal?: AbortSignal | undefined;
}

// How long between two questions, in milliseconds. A photo is ready at once, and a video is not.
const firstWait = 500;
const longestWait = 10_000;

const listAssets = (connection: Connection, query: AssetsQuery) =>
  listByCursor(query, (query) => connection.send("GET /assets", { query }));

/** Every file of the project, images and videos. */
export class Assets {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  /**
   * From the newest to the oldest or, with `sort: "name"`, by name. What is in the trash only comes with
   * `trashed: true` and, if you add `sort: "purgeAt"`, first what is going to be deleted before.
   */
  list(query: AssetsQuery = {}) {
    return listAssets(this.#connection, query);
  }

  /** With its files, who uploaded it, its last changes and, if it is `FAILED`, why and if it can be tried again. */
  get(id: string): Promise<AssetDetail> {
    return this.#connection.call("GET /assets/{id}", { path: { id } });
  }

  /**
   * To another folder or, with `null`, to none. If somebody changed the asset since you read it, nothing
   * changes, and it is an `EditConflictError`.
   */
  move({ id, updatedAt }: Pick<Asset, "id" | "updatedAt">, folderId: string | null) {
    return this.#connection.call("PATCH /assets/{id}", {
      path: { id },
      body: { folderId, updatedAt },
    });
  }

  /**
   * Up to 100 at once, to a folder or, with `null`, to none. It says what happened with each one: one that does
   * not exist, or is in the trash, is `NOT_FOUND`, and does not stop the others. If the folder does not exist,
   * nothing moves, and it is a `NotFoundError`. It does not look at who changed them before.
   */
  moveMany(assetIds: string[], folderId: string | null): Promise<MoveResult[]> {
    return this.#connection.call("POST /assets/move", { body: { assetIds, folderId } });
  }

  /**
   * With `PUBLIC`, anybody who has the address sees them. With `PRIVATE`, nobody does. Up to 100 at once: it
   * says what happened with each one, and one that does not exist does not stop the others. If it is `PENDING`
   * it is saved, and the asset has `accessPending` until it is done.
   */
  setAccess(assetIds: string[], access: Access): Promise<AccessResult[]> {
    return this.#connection.call("POST /assets/access", { body: { assetIds, access } });
  }

  /**
   * To the trash: from then on nobody sees it. `asset.purgeAt` says until when it can be restored, 30 days
   * later. Doing it twice is doing it once.
   */
  remove(id: string): Promise<TrashedAsset> {
    return this.#connection.call("DELETE /assets/{id}", { path: { id } });
  }

  /**
   * Up to 100 at once, like `remove()`. It says what happened with each one: one that does not exist is
   * `NOT_FOUND`, and does not stop the others. If it is `PENDING` it is saved, and it takes a moment more until
   * nobody sees it.
   */
  removeMany(assetIds: string[]): Promise<RemoveResult[]> {
    return this.#connection.call("POST /assets/trash", { body: { assetIds } });
  }

  /**
   * Takes it out of the trash, always private. It goes to the folder where it was or, if that one does not
   * exist any more, to none. If it was purged, it is a `NotFoundError` or a `ConflictError`.
   */
  restore(id: string): Promise<TrashedAsset> {
    return this.#connection.call("POST /assets/{id}/restore", { path: { id } });
  }

  /**
   * Deletes for good one that is in the trash, without waiting for the 30 days. Nobody can take it back. If
   * it is not in the trash, or its processing is not over, it is a `ConflictError`.
   */
  purge(id: string): Promise<PurgedAsset> {
    return this.#connection.call("POST /assets/{id}/purge", { path: { id } });
  }

  /**
   * Waits until it is `READY`. If it ends in `FAILED`, it is a `ProcessingError` with why. It asks from time
   * to time: to know it without asking, use a webhook.
   */
  async waitUntilReady(
    id: string,
    { timeoutSeconds = 600, signal }: WaitOptions = {},
  ): Promise<AssetDetail> {
    let left = timeoutSeconds * 1_000;
    for (let ms = firstWait; ; ms = Math.min(ms * 2, longestWait)) {
      const asset = await this.get(id);
      if (asset.status === "READY") return asset;
      if (asset.status === "FAILED") {
        const { code = "PROCESSING_FAILED", message = "No se pudo procesar" } = asset.error ?? {};
        throw new ProcessingError(message, { code });
      }
      if (left <= 0) {
        throw new TimeoutError(`El asset no estuvo listo en ${timeoutSeconds} segundos`);
      }
      const next = Math.min(ms, left);
      left -= next;
      await wait(next, signal);
    }
  }
}

/** Only the assets of one type. */
class AssetsOfType<Type extends ImageType | VideoType> {
  readonly #connection: Connection;
  readonly #type: "IMAGE" | "VIDEO";

  constructor(connection: Connection, type: "IMAGE" | "VIDEO") {
    this.#connection = connection;
    this.#type = type;
  }

  /**
   * From the newest to the oldest or, with `sort: "name"`, by name. What is in the trash only comes with
   * `trashed: true`.
   */
  list(query: Omit<AssetsQuery, "type"> = {}) {
    return listAssets(this.#connection, { ...query, type: this.#type });
  }

  /**
   * Uploads a file, by parts, and returns its asset without waiting until it is `READY`: that comes later,
   * in a webhook or with `assets.waitUntilReady()`. If the connection is cut, it goes on where it was. If the
   * platform does not accept the file, it is an `UploadError` with why.
   */
  upload(options: UploadOptions<Type>): Promise<Asset> {
    return upload(this.#connection, this.#type, options);
  }

  /** The same as `assets.get()`. If it is of the other type, it is a `NotFoundError`. */
  async get(id: string): Promise<AssetDetail> {
    const asset = await this.#connection.call("GET /assets/{id}", { path: { id } });
    if (asset.type === this.#type) return asset;
    const what = this.#type === "IMAGE" ? "una imagen" : "un video";
    throw new NotFoundError(`Ese asset no es ${what}`, { code: "NOT_FOUND" });
  }
}

/** The images of the project. */
export class Images extends AssetsOfType<ImageType> {
  constructor(connection: Connection) {
    super(connection, "IMAGE");
  }
}

/** The videos of the project. One takes minutes to be ready, and not seconds. */
export class Videos extends AssetsOfType<VideoType> {
  constructor(connection: Connection) {
    super(connection, "VIDEO");
  }
}
