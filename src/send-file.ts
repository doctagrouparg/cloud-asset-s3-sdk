import type { Asset } from "./api.js";
import { type Connection, waitBefore } from "./connection.js";
import { CloudAssetS3Error, UploadError } from "./errors.js";
import type { Source } from "./source.js";

export interface UploadProgress {
  /** How many bytes arrived. */
  sent: number;
  total: number;
}

export interface SendOptions {
  /** After each part, and when it starts. */
  onProgress?: ((progress: UploadProgress) => void) | undefined;
  /** To cancel it: it stops, and the asset is deleted. */
  signal?: AbortSignal | undefined;
}

const tus = { "Tus-Resumable": "1.0.0" };

// The API takes up to 16 MB. With less, there is less in memory and less to repeat.
const partBytes = 8 * 1024 ** 2;

// What is slow here is the connection of the application, or looking at a whole video.
const longTimeout = 120_000;

export const getProgress = async (
  connection: Connection,
  url: string,
  signal?: AbortSignal,
): Promise<UploadProgress> => {
  const { headers } = await connection.sendTo("HEAD /uploads/{id}", url, {
    headers: tus,
    canRepeat: true,
    signal,
  });
  return {
    sent: Number(headers.get("upload-offset")),
    total: Number(headers.get("upload-length")),
  };
};

export const cancel = async (connection: Connection, url: string) => {
  await connection.sendTo("DELETE /uploads/{id}", url, { canRepeat: true });
};

// If asking how much arrived, and going on from there, can solve it. A 409 is a part that did not start
// where the other one ended: it could have arrived, and only its answer was lost.
const canGoOn = ({ status }: CloudAssetS3Error) =>
  status === undefined || status >= 500 || status === 409 || status === 429;

// Sends the parts that are missing. Each one stays in memory until it arrives: a stream cannot be read
// again.
const sendParts = async (
  connection: Connection,
  url: string,
  source: Source,
  start: number,
  { onProgress, signal }: SendOptions,
) => {
  const { bytes: total } = source;
  let part: Uint8Array = new Uint8Array();
  let partStart = start;
  let failures = 0;

  onProgress?.({ sent: start, total });
  for (let sent = start; sent < total; ) {
    if (sent >= partStart + part.length) {
      partStart = sent;
      part = await source.read(sent, Math.min(partBytes, total - sent));
    }
    const before = sent;
    try {
      await connection.sendTo("PATCH /uploads/{id}", url, {
        headers: {
          ...tus,
          "Upload-Offset": `${sent}`,
          "Content-Type": "application/offset+octet-stream",
        },
        body: part.subarray(sent - partStart) as Uint8Array<ArrayBuffer>,
        canRepeat: false,
        timeoutMs: longTimeout,
        signal,
      });
      sent = partStart + part.length;
    } catch (error) {
      const isWorthIt = error instanceof CloudAssetS3Error && canGoOn(error);
      if (!isWorthIt || connection.maxRetries === 0) throw error;
      await waitBefore(failures, signal);
      ({ sent } = await getProgress(connection, url, signal));
      if (sent < partStart) throw error;
      // It is counted after asking: a part that was cut could have left something there.
      if (sent === before && ++failures > connection.maxRetries) throw error;
    }
    if (sent === before) continue;
    // As long as it goes on, however slowly, nobody gives up.
    failures = 0;
    onProgress?.({ sent, total });
  }
};

// What went wrong in the middle has its reason inside.
const toUploadError = (error: unknown) => {
  if (!(error instanceof CloudAssetS3Error) || error instanceof UploadError) return error;
  const { code, status, requestId } = error;
  const message = `La carga se cortó, y no se pudo seguir: ${error.message}`;
  return new UploadError(message, { code, status, requestId, cause: error });
};

// The whole file arrived, and the platform does not accept it.
export class RejectedError extends UploadError {}

// Sends what is missing of a file, and says that it is whole. It returns the asset, which is not READY yet.
export const sendFile = async (
  connection: Connection,
  url: string,
  source: Source,
  options: SendOptions & { idempotencyKey: string; start: number },
): Promise<Asset> => {
  const { idempotencyKey, start, signal } = options;
  let asset: Asset;
  try {
    await sendParts(connection, url, source, start, options);
    await source.checkEnd();
    const reply = await connection.sendTo("POST /uploads/{id}/complete", url, {
      headers: { "Idempotency-Key": idempotencyKey },
      canRepeat: true,
      timeoutMs: longTimeout,
      signal,
    });
    asset = connection.read<"POST /uploads/{id}/complete">(reply).data;
  } catch (error) {
    signal?.throwIfAborted();
    throw toUploadError(error);
  }
  if (asset.status !== "FAILED") return asset;
  // Its key is free: the application can send another file with it.
  const { code = "PROCESSING_FAILED", message = "No se aceptó el archivo" } = asset.error ?? {};
  throw new RejectedError(message, { code });
};
