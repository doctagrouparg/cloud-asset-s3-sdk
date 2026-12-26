// Every error of this package. Each class is what a program can decide something about, so nobody has to
// read the message, which can change.

export interface ErrorDetail {
  /** What is not valid, like `variants.0.name`, or which quota ran out. */
  field: string;
  message: string;
}

export interface ErrorInfo {
  code: string;
  status?: number | undefined;
  requestId?: string | undefined;
  details?: ErrorDetail[] | undefined;
  retryAfterSeconds?: number | undefined;
  cause?: Error | undefined;
}

/** What all of them are. Whoever does not need to tell them apart only looks at this one. */
export class CloudAssetS3Error extends Error {
  override readonly name: string = "CloudAssetS3Error";
  /** It never changes. One that this version does not know can come. */
  readonly code: string;
  /** The one of the answer. Without it, there was no answer, or it did not come from the API. */
  readonly status: number | undefined;
  /** What to say when asking for help: with it, the request can be found. */
  readonly requestId: string | undefined;
  /** How long the API says to wait, if it says it. */
  readonly retryAfterSeconds: number | undefined;

  constructor(message: string, { cause, code, status, requestId, retryAfterSeconds }: ErrorInfo) {
    super(message, cause && { cause });
    this.code = code;
    this.status = status;
    this.requestId = requestId;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  // Without it, JSON.stringify() would leave the message out.
  toJSON() {
    return { ...this, message: this.message };
  }
}

/** There was no answer. If it was a change, it could have been done. */
export class NetworkError extends CloudAssetS3Error {
  override readonly name: string = "NetworkError";

  constructor(message: string, cause?: Error) {
    super(message, { code: "NETWORK_ERROR", cause });
  }
}

/** The answer took too long. If it was a change, it could have been done. */
export class TimeoutError extends CloudAssetS3Error {
  override readonly name: string = "TimeoutError";

  constructor(message: string) {
    super(message, { code: "TIMEOUT" });
  }
}

const parse = (text: string) => {
  try {
    const { error } = JSON.parse(text);
    if (typeof error?.code === "string" && typeof error.message === "string") {
      return error as {
        code: string;
        message: string;
        requestId?: string;
        details?: ErrorDetail[];
      };
    }
  } catch {}
  return null;
};

const toSeconds = (retryAfter: string | null) => {
  if (!retryAfter) return undefined;
  // In seconds, or a date.
  const seconds = Number(retryAfter);
  const wait = Number.isNaN(seconds) ? (Date.parse(retryAfter) - Date.now()) / 1_000 : seconds;
  return Number.isNaN(wait) ? undefined : Math.max(0, wait);
};

// Of an answer that is not good. It can be a page of what is in front of the API, instead of a JSON.
export const toApiError = ({
  status,
  headers,
  text,
}: {
  status: number;
  headers: Headers;
  text: string;
}) => {
  const error = parse(text);
  const { code, message, requestId, details } = error ?? {
    code: `HTTP_${status}`,
    message: `La API respondió con un ${status}, sin decir por qué`,
  };
  return new CloudAssetS3Error(message, {
    code,
    status,
    requestId: requestId ?? headers.get("x-request-id") ?? undefined,
    details,
    retryAfterSeconds: toSeconds(headers.get("retry-after")),
  });
};

// Only what it is and why. The original one can have the whole request, with the key and the address.
export const toCause = (error: unknown): Error | undefined => {
  if (!(error instanceof Error)) return undefined;
  const reason = error.cause instanceof Error ? error.cause : error;
  const { code } = reason as { code?: unknown };
  return new Error(typeof code === "string" ? code : reason.name);
};
