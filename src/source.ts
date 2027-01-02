import { createHash } from "node:crypto";
import { type FileHandle, open } from "node:fs/promises";
import { basename, extname } from "node:path";
import type { Body } from "./connection.js";
import { UploadError, ValidationError } from "./errors.js";

type ContentType = Body<"POST /uploads">["contentType"];

export type ImageType = Extract<ContentType, `image/${string}`>;
export type VideoType = Exclude<ContentType, ImageType>;

export interface FileOptions<Type extends ContentType> {
  /**
   * The path of a local file, what it has inside, or a stream. A text is always a path, and never an
   * address: do not make it with what a user writes.
   */
  file: string | Uint8Array | AsyncIterable<Uint8Array>;
  /** Only to show it. Without it, the name of the file. If there is no path, it has to be here. */
  originalName?: string | undefined;
  /** Without it, what the extension of the file says. If there is no path, it has to be here. */
  contentType?: Type | undefined;
  /** How much it weighs. Only a stream needs it, because nobody knows it before the end. */
  bytes?: number | undefined;
}

// A file that can be read by parts, so that it is never whole in memory.
export interface Source {
  originalName: string;
  contentType: ContentType;
  bytes: number;
  // That many bytes from there on. In a stream it only goes forward.
  read(offset: number, size: number): Promise<Uint8Array>;
  // Fails if there was more than it said.
  checkEnd(): Promise<void>;
  // Its SHA-256. A stream cannot have it: it would have to be read twice.
  hash(): Promise<string | undefined>;
  close(): Promise<void>;
}

type Opened = Omit<Source, "originalName" | "contentType">;

const typeOf: Record<string, ContentType> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
};

const invalid = (field: string, message: string, cause?: Error) =>
  new ValidationError(message, { details: [{ field, message }], cause });

const changed = () =>
  new UploadError("El archivo no tiene los bytes que dijo al empezar", { code: "FILE_CHANGED" });

const readFrom = async (handle: FileHandle, offset: number, size: number) => {
  const part = Buffer.allocUnsafe(size);
  for (let read = 0; read < size; ) {
    const { bytesRead } = await handle.read(part, read, size - read, offset + read);
    if (bytesRead === 0) throw changed();
    read += bytesRead;
  }
  return part;
};

const openPath = async (path: string): Promise<Opened> => {
  if (/^[a-z][\w+.-]*:\/\//i.test(path)) {
    throw invalid("file", "file es siempre un archivo local, nunca una dirección web");
  }
  const handle = await open(path).catch((error: NodeJS.ErrnoException) => {
    // The path is not in the message: it can say more than it should.
    throw invalid("file", "No se pudo abrir el archivo", new Error(error.code ?? error.name));
  });
  const stats = await handle.stat();
  if (!stats.isFile()) {
    await handle.close();
    throw invalid("file", "file no es un archivo");
  }
  return {
    bytes: stats.size,
    read: (offset, size) => readFrom(handle, offset, size),
    checkEnd: async () => {
      if ((await handle.stat()).size !== stats.size) throw changed();
    },
    hash: async () => {
      const hash = createHash("sha256");
      for await (const chunk of handle.createReadStream({ start: 0, autoClose: false })) {
        hash.update(chunk);
      }
      return hash.digest("hex");
    },
    close: () => handle.close(),
  };
};

const openBytes = (file: Uint8Array): Opened => ({
  bytes: file.length,
  read: async (offset, size) => file.subarray(offset, offset + size),
  checkEnd: async () => {},
  hash: async () => createHash("sha256").update(file).digest("hex"),
  close: async () => {},
});

const openStream = (file: AsyncIterable<Uint8Array | string>, bytes: number): Opened => {
  const chunks = file[Symbol.asyncIterator]();
  // What came with the last part and is of the next one.
  let left: Uint8Array = new Uint8Array();
  let position = 0;

  // If there is something in "left", after waiting for it.
  const hasMore = async () => {
    while (left.length === 0) {
      const { done, value } = await chunks.next();
      if (done) return false;
      left = typeof value === "string" ? Buffer.from(value) : value;
    }
    return true;
  };
  const take = async (size: number, target?: Uint8Array) => {
    for (let taken = 0; taken < size; ) {
      if (!(await hasMore())) throw changed();
      const piece = left.subarray(0, size - taken);
      target?.set(piece, taken);
      left = left.subarray(piece.length);
      taken += piece.length;
      position += piece.length;
    }
  };
  return {
    bytes,
    read: async (offset, size) => {
      // What had already arrived, if the application starts again with the same key.
      await take(offset - position);
      const part = Buffer.allocUnsafe(size);
      await take(size, part);
      return part;
    },
    checkEnd: async () => {
      if (await hasMore()) throw changed();
    },
    hash: async () => undefined,
    close: async () => {
      await chunks.return?.();
    },
  };
};

const isStream = (file: unknown): file is AsyncIterable<Uint8Array> =>
  typeof file === "object" && file !== null && Symbol.asyncIterator in file;

const openFile = async ({ file, bytes }: FileOptions<ContentType>) => {
  if (typeof file === "string") return openPath(file);
  if (file instanceof Uint8Array) return openBytes(file);
  if (!isStream(file)) throw invalid("file", "file es una ruta, un Buffer o un stream");
  if (bytes === undefined)
    throw invalid("bytes", "Con un stream hay que decir cuánto pesa, en bytes");
  return openStream(file, bytes);
};

// For a small one, which goes in only one request.
export const readWhole = async (file: string | Uint8Array): Promise<Uint8Array> => {
  if (file instanceof Uint8Array) return file;
  if (typeof file !== "string") throw invalid("file", "file es una ruta o un Buffer");
  const { bytes, read, close } = await openPath(file);
  try {
    return await read(0, bytes);
  } finally {
    await close();
  }
};

// Fails before asking for anything if something is missing.
export const openSource = async (options: FileOptions<ContentType>): Promise<Source> => {
  const { file } = options;
  const path = typeof file === "string" ? file : undefined;
  const originalName = options.originalName ?? (path && basename(path));
  const contentType = options.contentType ?? (path && typeOf[extname(path).toLowerCase()]);
  if (!originalName) throw invalid("originalName", "Falta el nombre del archivo");
  if (!contentType) throw invalid("contentType", "No se sabe de qué tipo es: hay que decirlo");
  return { ...(await openFile(options)), originalName, contentType };
};
