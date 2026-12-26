import { randomUUID } from "node:crypto";
import type { Asset } from "./api.js";
import { type Body, type Connection, longestWaitForSpace } from "./connection.js";
import { ValidationError } from "./errors.js";
import {
  cancel,
  getProgress,
  type SendOptions,
  sendFile,
  type UploadProgress,
} from "./send-file.js";
import { type FileOptions, type ImageType, openSource, type VideoType } from "./source.js";

export interface ResumeOptions extends FileOptions<ImageType | VideoType>, SendOptions {
  /** The one that the upload was asked for with. */
  idempotencyKey: string;
}

export interface GrantOptions extends Omit<Body<"POST /uploads">, "fromBrowser"> {
  /** What you call this file. Without it, each call is another asset. */
  idempotencyKey?: string | undefined;
}

/** What the page needs to send its file. All of this can go to the browser. */
export interface UploadGrant {
  assetId: string;
  /** Where the file goes, with the protocol tus. Null if that file is already there. */
  url: string | null;
  expiresAt: string | null;
  /** The page sends it when it finishes: `POST {url}/complete`, in the header `Idempotency-Key`. */
  idempotencyKey: string;
}

const check = (url: string) => {
  // The address is not in the message: it is a permission by itself.
  if (URL.canParse(url) && /^https?:$/.test(new URL(url).protocol)) return url;
  const message = "La dirección de la carga no es válida";
  throw new ValidationError(message, { details: [{ field: "url", message }] });
};

/**
 * An upload, by its address: the one of a file that a page sends, or of one whose address you keep.
 * `images.upload()` does not need any of this: it goes on by itself if it is cut, and also if it is called
 * again with the same idempotency key.
 */
export class Uploads {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  /**
   * A permission for a browser to send one file, so that it does not go through your server. The project has
   * to allow it, and from which pages: if not, it is an `AuthorizationError`. It is for a file of that type
   * and that weight, and for nothing else.
   *
   * The address is a permission by itself: it does not go in a log.
   */
  async createGrant({
    idempotencyKey = randomUUID(),
    ...file
  }: GrantOptions): Promise<UploadGrant> {
    const { asset, upload } = await this.#connection.call("POST /uploads", {
      body: { ...file, fromBrowser: true },
      idempotencyKey,
      longestWaitMs: longestWaitForSpace,
    });
    const { url, expiresAt } = upload ?? { url: null, expiresAt: null };
    return { assetId: asset.id, url, expiresAt, idempotencyKey };
  }

  /** How much of the file arrived, whoever sends it. */
  async getProgress(url: string): Promise<UploadProgress> {
    return getProgress(this.#connection, check(url));
  }

  /** Sends what is missing, and returns the asset. It has to be the same file, from its beginning. */
  async resume(url: string, options: ResumeOptions): Promise<Asset> {
    const { sent, total } = await getProgress(this.#connection, check(url), options.signal);
    const source = await openSource(options);
    try {
      if (source.bytes !== total) {
        const message = `No es el mismo archivo: esa carga es de uno de ${total} bytes`;
        throw new ValidationError(message, { details: [{ field: "file", message }] });
      }
      return await sendFile(this.#connection, url, source, { ...options, start: sent });
    } catch (error) {
      if (options.signal?.aborted) await cancel(this.#connection, url).catch(() => {});
      throw error;
    } finally {
      await source.close();
    }
  }

  /** What arrived is deleted, and its asset too. */
  async cancel(url: string): Promise<void> {
    await cancel(this.#connection, check(url));
  }
}
