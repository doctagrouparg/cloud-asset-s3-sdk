import type { Operations } from "./api.js";
import {
  CloudAssetS3Error,
  NetworkError,
  TimeoutError,
  toApiError,
  toCause,
  ValidationError,
} from "./errors.js";
import { version } from "./version.js";
import { wait } from "./wait.js";

export interface CloudAssetS3Options {
  /** It says who you are, and what you can do. Each environment has its own one. */
  apiKey: string;
  /** Where the API is, like `https://api.example.com`. */
  baseUrl: string;
  /** The project that you work in. The key of a project already says it, and then this only checks it. */
  projectId?: string | undefined;
  /** How long to wait for each answer, in seconds. 30 if you do not say it. */
  timeoutSeconds?: number | undefined;
  /** How many times to repeat what can be repeated without doing it twice. 2 if you do not say it. */
  maxRetries?: number | undefined;
}

type Name = keyof Operations;

// What each operation takes and gives, to name them in the methods.
export type Query<Operation extends Name> = NonNullable<Operations[Operation]["query"]>;
export type Body<Operation extends Name> = Operations[Operation]["body"];
export type Data<Operation extends Name> = Operations[Operation]["data"];

type Given<Key extends string, Value> = [Value] extends [undefined]
  ? { [key in Key]?: undefined }
  : { [key in Key]: Value };

type Question<Operation extends Name> = Given<"path", Operations[Operation]["path"]> &
  Given<"body", Operations[Operation]["body"]> & {
    query?: Operations[Operation]["query"] | undefined;
    /** What goes instead of a JSON: the bytes of a file. */
    file?: Uint8Array;
    /** With it the API knows that it is the same request, so it can be repeated. */
    idempotencyKey?: string;
  } & Pick<Attempts, "longestWaitMs" | "signal">;

// The ones that go to the address of an upload.
type UploadName = Extract<Name, `${string} /uploads/{id}${string}`>;

export interface Answer<Operation extends Name> {
  data: Operations[Operation]["data"];
  meta: Operations[Operation]["meta"];
}

interface Attempts {
  // If doing it twice is the same as doing it once.
  canRepeat: boolean;
  // Without it, the one of the options.
  timeoutMs?: number;
  // If the API says to wait more than this, nobody waits. Without it, as long as the time limit.
  longestWaitMs?: number;
  signal?: AbortSignal | undefined;
}

const userAgent = `cloud-asset-s3/${version} (node ${process.versions.node})`;

// When there is no space for more files, the API says to come back in a minute.
export const longestWaitForSpace = 5 * 60_000;

// Each wait is twice as long as the one before, with a part at random, so that many applications do not
// come back at the same time.
const waitAfter = (retry: number) => 500 * 2 ** retry * (0.5 + Math.random() / 2);

export const waitBefore = (retry: number, signal?: AbortSignal) => wait(waitAfter(retry), signal);

const check = (isFine: boolean, message: string) => {
  // Not a ValidationError: it is a mistake of the program, and it has nothing to do with a request.
  if (!isFine) throw new TypeError(`cloud-asset-s3: ${message}`);
};

const toApiUrl = (baseUrl: string) => {
  const url = URL.canParse(baseUrl) ? new URL(baseUrl) : undefined;
  check(
    url !== undefined && ["http:", "https:"].includes(url.protocol),
    "baseUrl tiene que ser la dirección de la API, como https://api.ejemplo.com",
  );
  const { origin, pathname } = url as URL;
  return `${origin}${pathname.replace(/\/+$/, "")}/api/v1`;
};

const toQuery = (query: object | undefined) => {
  const said = Object.entries(query ?? {}).filter(([, value]) => value !== undefined);
  return said.length > 0
    ? `?${new URLSearchParams(said.map(([key, value]) => [key, `${value}`]))}`
    : "";
};

// "projects" with an empty ID would be the whole list, and with two dots, another route.
const toPart = (name: string, value: string | undefined) => {
  if (value && !/^\.{1,2}$/.test(value)) return encodeURIComponent(value);
  const message = `Falta ${name}, o no es válido`;
  throw new ValidationError(message, { details: [{ field: name, message }] });
};

const methodOf = (name: Name) => name.slice(0, name.indexOf(" "));

// Every request goes through here. What this has is private also when somebody prints it: neither
// console.log() nor JSON.stringify() show the key.
export class Connection {
  readonly #options: CloudAssetS3Options;
  readonly #apiUrl: string;
  readonly #timeoutMs: number;
  readonly #maxRetries: number;

  constructor(options: CloudAssetS3Options) {
    const { apiKey, baseUrl, projectId, timeoutSeconds = 30, maxRetries = 2 } = options;
    check(typeof apiKey === "string" && apiKey.trim() !== "", "falta la apiKey");
    // What a header cannot have would fail in each request, with an error that shows the key.
    check(/^[\x21-\x7e]+$/.test(apiKey), "la apiKey tiene espacios o caracteres que no van");
    check(projectId !== "", "el projectId está vacío");
    check(timeoutSeconds > 0, "timeoutSeconds tiene que ser más que 0");
    check(Number.isInteger(maxRetries) && maxRetries >= 0, "maxRetries tiene que ser 0 o más");
    this.#options = { ...options };
    this.#apiUrl = toApiUrl(baseUrl);
    this.#timeoutMs = timeoutSeconds * 1_000;
    this.#maxRetries = maxRetries;
  }

  get projectId() {
    return this.#options.projectId;
  }

  get maxRetries() {
    return this.#maxRetries;
  }

  // The same ones, in another project, or in none.
  optionsFor(projectId: string | undefined): CloudAssetS3Options {
    return { ...this.#options, projectId };
  }

  // For what only matters by its data.
  async call<Operation extends Name>(
    name: Operation,
    question: Question<Operation>,
  ): Promise<Data<Operation>> {
    return (await this.send(name, question)).data;
  }

  async send<Operation extends Name>(
    name: Operation,
    question: Question<Operation>,
  ): Promise<Answer<Operation>> {
    return this.read(await this.#ask(name, question));
  }

  // For the ones that answer with an image, and not with a JSON.
  async getImage<Operation extends Name>(
    name: Operation,
    question: Question<Operation>,
  ): Promise<Uint8Array> {
    const reply = await this.#ask(name, question);
    if (!reply.headers.get("content-type")?.startsWith("image/")) throw notUnderstood(reply);
    return reply.bytes;
  }

  #ask<Operation extends Name>(
    name: Operation,
    { path, query, body, file, idempotencyKey, longestWaitMs, signal }: Question<Operation>,
  ): Promise<Reply> {
    const { apiKey, projectId } = this.#options;
    const parts: Record<string, string> = path ?? {};
    const route = name
      .slice(name.indexOf(" ") + 1)
      .replace(/\{(\w+)\}/g, (_, part: string) => toPart(part, parts[part]));
    const method = methodOf(name);
    const content = file ?? (body && JSON.stringify(body));

    return this.fetch(
      `${this.#apiUrl}${route}${toQuery(query)}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          ...(projectId && { "X-Project-Id": projectId }),
          ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
          // What a file is, the API sees it in the file itself.
          ...(content && {
            "Content-Type": file ? "application/octet-stream" : "application/json",
          }),
        },
        ...(content && { body: content as string | Uint8Array<ArrayBuffer> }),
      },
      {
        canRepeat: method === "GET" || idempotencyKey !== undefined,
        ...(longestWaitMs !== undefined && { longestWaitMs }),
        signal,
      },
    );
  }

  // To the address of an upload. It is a permission by itself, so the key does not go.
  sendTo(
    name: UploadName,
    url: string,
    { headers = {}, body, ...attempts }: Pick<RequestInit, "headers" | "body"> & Attempts,
  ): Promise<Reply> {
    const address = name.endsWith("/complete") ? `${url}/complete` : url;
    return this.fetch(
      address,
      { method: methodOf(name), headers, ...(body && { body }) },
      attempts,
    );
  }

  // What a good answer says.
  read<Operation extends Name>(reply: Reply): Answer<Operation> {
    let answer: unknown;
    try {
      answer = JSON.parse(toText(reply.bytes));
    } catch {}
    if (typeof answer === "object" && answer !== null && "data" in answer) {
      return answer as Answer<Operation>;
    }
    throw notUnderstood(reply);
  }

  // It only returns a good answer. Any other thing is an error, after trying again what can be.
  async fetch(url: string, request: RequestInit, attempts: Attempts): Promise<Reply> {
    const {
      canRepeat,
      signal,
      timeoutMs = this.#timeoutMs,
      longestWaitMs = this.#timeoutMs,
    } = attempts;
    for (let retry = 0; ; retry++) {
      const { reply, error } = await attempt(url, request, timeoutMs, signal);
      if (reply) return reply;
      // The first two did not get to do anything, so they can be repeated whatever they are.
      const { status, retryAfterSeconds } = error;
      const wasRejected = status === 429 || (status === 503 && retryAfterSeconds !== undefined);
      const isServerProblem = status === undefined || status >= 500;
      if (retry >= this.#maxRetries || !(wasRejected || (canRepeat && isServerProblem)))
        throw error;

      const askedMs = (retryAfterSeconds ?? 0) * 1_000;
      if (askedMs > longestWaitMs) throw error;
      await wait(Math.max(waitAfter(retry), askedMs), signal);
    }
  }
}

export interface Reply {
  status: number;
  headers: Headers;
  bytes: Uint8Array;
}

const toText = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

const notUnderstood = ({ status, headers }: Reply) =>
  new CloudAssetS3Error("La API respondió algo que no se entiende", {
    code: "UNEXPECTED_ANSWER",
    status,
    requestId: headers.get("x-request-id") ?? undefined,
  });

const attempt = async (
  url: string,
  request: RequestInit,
  timeoutMs: number,
  signal: AbortSignal | undefined,
): Promise<{ reply: Reply; error?: never } | { reply?: never; error: CloudAssetS3Error }> => {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(url, {
      ...request,
      headers: { ...request.headers, "User-Agent": userAgent },
      // A redirect would take the key, or the file, to somewhere else.
      redirect: "manual",
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    });
    // Also under the time limit: it can stop in the middle.
    const bytes = new Uint8Array(await response.arrayBuffer());
    const { status, headers } = response;
    if (response.ok) return { reply: { status, headers, bytes } };
    return { error: toApiError({ status, headers, text: toText(bytes) }) };
  } catch (error) {
    signal?.throwIfAborted();
    // Without the address: the one of an upload is a permission by itself.
    if (timeout.aborted) {
      return { error: new TimeoutError(`La API no respondió en ${timeoutMs / 1_000} segundos`) };
    }
    return { error: new NetworkError("No se pudo hablar con la API", toCause(error)) };
  }
};
