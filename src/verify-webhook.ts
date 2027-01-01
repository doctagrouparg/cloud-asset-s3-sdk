import { createHmac, timingSafeEqual } from "node:crypto";
import type { Asset, Open, WebhookEvent } from "./api.js";
import { CloudAssetS3Error } from "./errors.js";

/** What happened with a file. */
export interface WebhookMessage {
  /** The same one if it is sent again: with it, an application does not do its work twice. */
  id: string;
  /** What happened. One that this version does not know can come: it is not an error. */
  type: Open<WebhookEvent>;
  /** When it happened. */
  timestamp: string;
  /** How the asset was then. To know how it is now, ask for it. */
  data: {
    projectId: string;
    assetId: string;
    kind: Asset["type"];
    status: Asset["status"];
    access: Asset["access"];
  };
}

export interface ReceivedWebhook {
  /** The body as it arrived, without reading it as a JSON: with one space more, the signature is another. */
  body: string | Uint8Array;
  /** The ones of the request, of Node.js or of `fetch`. */
  headers: Headers | Record<string, string | string[] | undefined>;
  /** The one that came when the webhook was created, which starts with `whsec_`. */
  secret: string;
}

/** The message is not of the platform, or it is not from now. Do nothing with it, and answer with a 400. */
export class WebhookVerificationError extends CloudAssetS3Error {
  override readonly name: string = "WebhookVerificationError";
}

// How far its time can be from ours. If somebody kept an old one, they cannot send it again.
const longestMinutes = 5;

const reject = (code: string, message: string) => new WebhookVerificationError(message, { code });

const readHeader = (headers: ReceivedWebhook["headers"], name: string) => {
  const value =
    headers instanceof Headers
      ? headers.get(name)
      : Object.entries(headers).find(([own]) => own.toLowerCase() === name)?.[1];
  if (typeof value === "string" && value !== "") return value;
  throw reject("WEBHOOK_WITHOUT_HEADERS", `Al aviso le falta el encabezado ${name}`);
};

const toBytes = (body: ReceivedWebhook["body"]) => {
  if (typeof body === "string") return Buffer.from(body);
  if (body instanceof Uint8Array) return body;
  const message =
    "Hay que pasar el cuerpo tal como llegó, en un texto o en un Buffer, y no el JSON ya leído: la firma es de esos bytes";
  throw reject("WEBHOOK_BODY_ALREADY_READ", message);
};

const toKey = (secret: string | undefined) => {
  const key = Buffer.from((secret ?? "").replace(/^whsec_/, ""), "base64");
  // It is a mistake of the program, and it has nothing to do with who sent the message.
  if (key.length === 0) throw new TypeError("cloud-asset-s3: falta el secreto del webhook");
  return key;
};

const checkSignature = (signed: Uint8Array[], signatures: string, key: Buffer) => {
  const hmac = createHmac("sha256", key);
  for (const part of signed) hmac.update(part);
  const expected = hmac.digest();
  // While a secret takes the place of another one, there is one signature of each.
  const isGood = signatures.split(" ").some((signature) => {
    const [version, value = ""] = signature.split(",");
    const received = Buffer.from(value, "base64");
    return (
      version === "v1" && received.length === expected.length && timingSafeEqual(received, expected)
    );
  });
  if (!isGood)
    throw reject("WEBHOOK_SIGNATURE_INVALID", "La firma del aviso no es de la plataforma");
};

const checkTime = (seconds: number) => {
  const minutes = (Date.now() / 1_000 - seconds) / 60;
  if (Math.abs(minutes) <= longestMinutes) return;
  const howFar = `${Math.round(Math.abs(minutes))} minutos`;
  const message =
    minutes > 0
      ? `El aviso es viejo: se firmó hace ${howFar}`
      : `El aviso se firmó ${howFar} después de la hora de este servidor`;
  throw reject(
    "WEBHOOK_TOO_OLD",
    `${message}. Si recién llega, hay que revisar la hora del servidor`,
  );
};

/**
 * Checks that a message is of the platform and from now, and reads it. If not, it is a
 * `WebhookVerificationError`.
 *
 * ```ts
 * const { id, type, data } = verifyWebhook({ body, headers: request.headers, secret });
 * ```
 */
export const verifyWebhook = ({ body, headers, secret }: ReceivedWebhook): WebhookMessage => {
  const key = toKey(secret);
  const bytes = toBytes(body);
  const id = readHeader(headers, "webhook-id");
  const timestamp = readHeader(headers, "webhook-timestamp");
  const signatures = readHeader(headers, "webhook-signature");

  // First the signature: until then, nobody knows who wrote the rest.
  checkSignature([Buffer.from(`${id}.${timestamp}.`), bytes], signatures, key);
  checkTime(Number(timestamp));
  return { id, ...JSON.parse(Buffer.from(bytes).toString()) };
};
