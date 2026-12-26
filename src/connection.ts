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
    /** With it the API knows that it is the same request, so it can be repeated. */
    idempotencyKey?: string;
  };

export interface Answer<Operation extends Name> {
  data: Operations[Operation]["data"];
  meta: Operations[Operation]["meta"];
}

interface Attempts {
  // If doing it twice is the same as doing it once.
  canRepeat: boolean;
  // Without it, the one of the options.
  timeoutMs?: number;
  signal?: AbortSignal | undefined;
}

const userAgent = `cloud-asset-s3/${version} (node ${process.versions.node})`;

// The first wait. Each one is twice as long as the one before.
const firstWait = 500;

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
    { path, query, body, idempotencyKey }: Question<Operation>,
  ): Promise<Answer<Operation>> {
    const { apiKey, projectId } = this.#options;
    const parts: Record<string, string> = path ?? {};
    const route = name
      .slice(name.indexOf(" ") + 1)
      .replace(/\{(\w+)\}/g, (_, part: string) => toPart(part, parts[part]));
    const method = methodOf(name);

    const response = await this.fetch(
      `${this.#apiUrl}${route}${toQuery(query)}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          ...(projectId && { "X-Project-Id": projectId }),
          ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
          ...(body && { "Content-Type": "application/json" }),
        },
        ...(body && { body: JSON.stringify(body) }),
      },
      { canRepeat: method === "GET" || idempotencyKey !== undefined },
    );
    return this.read(response);
  }

  // What a good answer says.
  read<Operation extends Name>({ status, headers, text }: Reply): Answer<Operation> {
    let answer: unknown;
    try {
      answer = JSON.parse(text);
    } catch {}
    if (typeof answer === "object" && answer !== null && "data" in answer) {
      return answer as Answer<Operation>;
    }
    throw new CloudAssetS3Error("La API respondió algo que no se entiende", {
      code: "UNEXPECTED_ANSWER",
      status,
      requestId: headers.get("x-request-id") ?? undefined,
    });
  }

  // It only returns a good answer. Any other thing is an error, after trying again what can be. It does
  // not add the key: what goes to the address of an upload does not need it.
  async fetch(url: string, request: RequestInit, attempts: Attempts): Promise<Reply> {
    const { canRepeat, signal, timeoutMs = this.#timeoutMs } = attempts;
    for (let retry = 0; ; retry++) {
      const { reply, error } = await attempt(url, request, timeoutMs, signal);
      if (reply) return reply;
      // The first two did not get to do anything, so they can be repeated whatever they are.
      const { status, retryAfterSeconds } = error;
      const wasRejected = status === 429 || (status === 503 && retryAfterSeconds !== undefined);
      const isServerProblem = status === undefined || status >= 500;
      if (retry >= this.#maxRetries || !(wasRejected || (canRepeat && isServerProblem)))
        throw error;

      // With a part at random, so that many applications do not come back at the same time.
      const own = firstWait * 2 ** retry * (0.5 + Math.random() / 2);
      const ms = Math.max(own, (retryAfterSeconds ?? 0) * 1_000);
      if (ms > this.#timeoutMs) throw error;
      await wait(ms, signal);
    }
  }
}

export interface Reply {
  status: number;
  headers: Headers;
  text: string;
}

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
    const text = await response.text();
    const { status, headers } = response;
    if (response.ok) return { reply: { status, headers, text } };
    return { error: toApiError({ status, headers, text }) };
  } catch (error) {
    signal?.throwIfAborted();
    // Without the address: the one of an upload is a permission by itself.
    if (timeout.aborted) {
      return { error: new TimeoutError(`La API no respondió en ${timeoutMs / 1_000} segundos`) };
    }
    return { error: new NetworkError("No se pudo hablar con la API", toCause(error)) };
  }
};
