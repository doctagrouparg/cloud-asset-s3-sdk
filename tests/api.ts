import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { onTestFinished } from "vitest";
import { CloudAssetS3, type CloudAssetS3Options } from "../src/index.js";

export interface Question {
  // Like "GET /projects".
  route: string;
  query: Record<string, string>;
  headers: IncomingMessage["headers"];
  // What the JSON said or, if it is not one, its bytes.
  body: unknown;
}

export interface Answer {
  status?: number;
  data?: unknown;
  meta?: object;
  error?: { code: string; message?: string; details?: { field: string; message: string }[] };
  headers?: Record<string, string>;
  // Instead of the JSON.
  text?: string;
  // What to do instead of answering, like cutting the connection.
  instead?: (response: ServerResponse) => void;
}

type Route = Answer | ((question: Question) => Answer | Promise<Answer>);

export const requestId = "019b6a6e-0000-7000-8000-000000000000";
export const apiKey = "cas3_test_aaaaaaaaaaaaaaaa";

const bodyOf = async (request: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  if (request.headers["content-type"] !== "application/json") return bytes;
  return JSON.parse(bytes.toString());
};

// An API that answers what each test says, and keeps what it was asked. Of several answers of a route,
// the last one is for the rest of the questions.
export async function startApi(routes: Record<string, Route | Route[]>) {
  const questions: Question[] = [];
  const timesOf = new Map<string, number>();

  const answer = async (question: Question): Promise<Answer> => {
    const { route } = question;
    const own = routes[route];
    if (!own) return { status: 500, error: { code: "NO_ROUTE", message: route } };
    const list = Array.isArray(own) ? own : [own];
    const times = timesOf.get(route) ?? 0;
    timesOf.set(route, times + 1);
    const next = list[Math.min(times, list.length - 1)] ?? {};
    return typeof next === "function" ? next(question) : next;
  };

  const server = createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "", "http://api");
    try {
      const question = {
        route: `${request.method} ${pathname.replace("/api/v1", "")}`,
        query: Object.fromEntries(searchParams),
        headers: request.headers,
        body: await bodyOf(request),
      };
      questions.push(question);
      const {
        status = 200,
        data = null,
        meta = {},
        error,
        headers,
        text,
        instead,
      } = await answer(question);
      if (instead) return instead(response);
      const json = error ? { error: { message: "No", requestId, ...error } } : { data, meta };
      response.writeHead(status, { "X-Request-Id": requestId, ...headers });
      response.end(status === 204 ? undefined : (text ?? JSON.stringify(json)));
    } catch {
      // Whoever asked went away in the middle.
      response.destroy();
    }
  }).listen(0, "127.0.0.1");
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  await once(server, "listening");

  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const open = (options: Partial<CloudAssetS3Options> = {}) =>
    new CloudAssetS3({ apiKey, baseUrl, ...options });
  return { baseUrl, questions, open, cloud: open(), close: () => server.closeAllConnections() };
}

// What ends the connection without an answer.
export const cut: Answer = { instead: (response) => response.destroy() };
export const error = (status: number, code: string, message = "No"): Answer => ({
  status,
  error: { code, message },
});

// An error, or a failure of the test if it went well.
export const errorOf = async (promise: Promise<unknown>): Promise<unknown> => {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("It went well");
};
