import { randomUUID } from "node:crypto";
import type { Asset } from "./api.js";
import type { Body, Connection } from "./connection.js";
import { ValidationError } from "./errors.js";
import { cancel, getProgress, RejectedError, type SendOptions, sendFile } from "./send-file.js";
import { type FileOptions, type ImageType, openSource, type VideoType } from "./source.js";

export interface UploadOptions<Type extends ImageType | VideoType>
  extends FileOptions<Type>,
    SendOptions {
  /** The ID of a folder, or its path, like `productos/1234`. The path stops working if somebody renames it. */
  folder?: string | undefined;
  /** To create the folders of that path that do not exist. */
  createFolder?: boolean | undefined;
  /**
   * What you call this file, like the ID that it has in your database. With it, uploading it again goes on
   * where it was, or gives the asset that is already there. Without it, each call is another asset.
   */
  idempotencyKey?: string | undefined;
}

// When there is no space for more files, the API says to come back in a minute.
const longestWait = 5 * 60_000;

const kindOf = (contentType: string) => (contentType.startsWith("video/") ? "VIDEO" : "IMAGE");

export const upload = async <Type extends ImageType | VideoType>(
  connection: Connection,
  type: "IMAGE" | "VIDEO",
  options: UploadOptions<Type>,
): Promise<Asset> => {
  const { folder, createFolder, idempotencyKey, signal } = options;
  signal?.throwIfAborted();
  const source = await openSource(options);
  try {
    const { originalName, contentType, bytes } = source;
    if (kindOf(contentType) !== type) {
      const own =
        type === "IMAGE"
          ? "un video: va con videos.upload()"
          : "una imagen: va con images.upload()";
      const message = `Ese archivo es ${own}`;
      throw new ValidationError(message, { details: [{ field: "contentType", message }] });
    }
    // Only if somebody can come back with the same key: it says if it is the same file.
    const checksum = idempotencyKey && (await source.hash());
    const body: Body<"POST /uploads"> = {
      originalName,
      contentType,
      bytes,
      ...(checksum && { checksum }),
      ...(folder !== undefined && { folder }),
      ...(createFolder !== undefined && { createFolder }),
    };
    const key = idempotencyKey ?? randomUUID();
    const { asset, upload } = await connection.call("POST /uploads", {
      body,
      idempotencyKey: key,
      longestWaitMs: longestWait,
      signal,
    });
    // Another time, it arrived whole.
    if (!upload) return asset;

    const { url } = upload;
    try {
      const { sent: start } = idempotencyKey
        ? await getProgress(connection, url, signal)
        : { sent: 0 };
      return await sendFile(connection, url, source, { ...options, idempotencyKey: key, start });
    } catch (error) {
      // With a key of the application, it can come back and go on. Without it, nobody can.
      const isThere = error instanceof RejectedError;
      if (!isThere && (signal?.aborted || !idempotencyKey)) {
        await cancel(connection, url).catch(() => {});
      }
      throw error;
    }
  } finally {
    await source.close();
  }
};
