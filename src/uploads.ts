import type { Asset } from "./api.js";
import type { Connection } from "./connection.js";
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

const check = (url: string) => {
  // The address is not in the message: it is a permission by itself.
  if (URL.canParse(url) && /^https?:$/.test(new URL(url).protocol)) return url;
  const message = "La dirección de la carga no es válida";
  throw new ValidationError(message, { details: [{ field: "url", message }] });
};

/**
 * An upload, by its address. `images.upload()` already goes on by itself if it is cut, and also if it is
 * called again with the same idempotency key: this is for whoever keeps the address.
 */
export class Uploads {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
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
