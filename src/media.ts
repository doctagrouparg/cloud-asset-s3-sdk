import type { AssetDetail, MediaToken } from "./api.js";
import type { Body, Connection, Data } from "./connection.js";
import { ConflictError, NotFoundError } from "./errors.js";

export interface VariantOptions {
  /**
   * Which of its files, like `large`. Without it, `optimized` in an image, and in a video its HLS list or,
   * if its profile has none, the MP4 of 720p. If there is no such one either, the biggest.
   */
  variant?: string | undefined;
}

export interface WidthOptions {
  /**
   * For a list of photos, instead of `variant`: the smallest image that is at least that wide, in pixels, or
   * the biggest if none is. That way it works with any profile. Of a video, it is one of its images.
   */
  minWidth?: number | undefined;
}

/** Which file is said with `variant` or with `minWidth`, but not with both. */
export type SignedUrlOptions = {
  /** In how many seconds it stops working. An hour at most. Without it, 5 minutes, or an hour for a video. */
  expiresIn?: number | undefined;
} & ((VariantOptions & { minWidth?: undefined }) | (WidthOptions & { variant?: undefined }));

type Variant = AssetDetail["variants"][number];

// The same ones that the API chooses for a temporary address.
const usual: Record<string, string[]> = { IMAGE: ["optimized"], VIDEO: ["hls", "720p"] };

const findVariant = ({ type, variants }: AssetDetail, name?: string): Variant | undefined => {
  for (const wanted of name === undefined ? (usual[type] ?? []) : [name]) {
    const found = variants.find((variant) => variant.name === wanted);
    if (found) return found;
  }
  // They go from the smallest to the biggest.
  return name === undefined ? variants.at(-1) : undefined;
};

/** The addresses that a page can show. */
export class Media {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  /**
   * The address of a public asset. It never changes: you can keep it instead of asking for it each time. If
   * the asset is private, or it is not `READY`, it is a `ConflictError`: an address would not work.
   */
  async getUrl(assetId: string, { variant: name }: VariantOptions = {}): Promise<string> {
    const asset = await this.#connection.call("GET /assets/{id}", { path: { id: assetId } });
    if (asset.status !== "READY") {
      throw new ConflictError(`El asset todavía no está listo: está en ${asset.status}`, {
        code: "ASSET_NOT_READY",
      });
    }
    const variant = findVariant(asset, name);
    if (!variant) {
      throw new NotFoundError(`El asset no tiene la variante ${name}`, { code: "NOT_FOUND" });
    }
    if (variant.url === null) {
      const message = "El asset es privado: publicalo, o pedí una dirección temporal";
      throw new ConflictError(message, { code: "ASSET_NOT_PUBLIC" });
    }
    return variant.url;
  }

  /**
   * An address that stops working. Whoever has it sees the file until then: it does not go in a log, nor in
   * a page that many people see.
   */
  async getSignedUrl(assetId: string, options?: SignedUrlOptions): Promise<MediaToken> {
    const [token] = await this.getSignedUrls([assetId], options);
    // The API answers one for each, or none and an error.
    return token as MediaToken;
  }

  /** The ones of up to 100 assets. All of them, or none and an error. */
  getSignedUrls(assetIds: string[], options: SignedUrlOptions = {}): Promise<MediaToken[]> {
    const { variant, minWidth, expiresIn } = options;
    const body: Body<"POST /media-tokens"> = {
      assetIds,
      ...(variant !== undefined && { variant }),
      ...(minWidth !== undefined && { minWidth }),
      ...(expiresIn !== undefined && { expiresIn }),
    };
    return this.#connection.call("POST /media-tokens", { body });
  }

  /**
   * All the temporary addresses of an asset stop working, also the ones that did not expire. The key needs
   * `media:revoke`, which is not the same as `media:sign`, the one to ask for them.
   */
  revoke(assetId: string): Promise<Data<"POST /media-tokens/revoke">> {
    return this.#connection.call("POST /media-tokens/revoke", { body: { assetId } });
  }
}
