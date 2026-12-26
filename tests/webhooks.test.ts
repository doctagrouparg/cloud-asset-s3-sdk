import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { Webhook } from "standardwebhooks";
import { expect, onTestFinished, test, vi } from "vitest";
import { askAgain, createWebhookServer, subscribe } from "../examples/webhooks.js";
import { type ReceivedWebhook, verifyWebhook, type WebhookMessage } from "../src/index.js";
import { error, errorOf, startApi } from "./api.js";

// Any 32 bytes.
const secretOf = (byte: number) => `whsec_${Buffer.alloc(32, byte).toString("base64")}`;
const secret = secretOf(1);

const event = {
  type: "asset.ready",
  timestamp: "2026-12-26T12:00:00.000Z",
  data: { projectId: "p1", assetId: "a1", kind: "IMAGE", status: "READY", access: "PRIVATE" },
};
const body = JSON.stringify(event);
const id = "msg_019b6a6e";

// Signed as the platform does it, with the library that https://www.standardwebhooks.com publishes.
const headersOf = ({ secrets = [secret], at = new Date(), text = body } = {}) => ({
  "webhook-id": id,
  "webhook-timestamp": `${Math.floor(at.getTime() / 1_000)}`,
  "webhook-signature": secrets.map((own) => new Webhook(own).sign(id, at, text)).join(" "),
});
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

const failureOf = (message: Partial<ReceivedWebhook>) =>
  errorOf((async () => verifyWebhook({ body, headers: headersOf(), secret, ...message }))());

test.each([
  ["a text", body, (headers: Record<string, string>) => headers],
  ["a Buffer", Buffer.from(body), (headers: Record<string, string>) => new Headers(headers)],
  [
    "the headers in capitals",
    body,
    (headers: Record<string, string>) =>
      Object.fromEntries(
        Object.entries(headers).map(([name, value]) => [name.toUpperCase(), value]),
      ),
  ],
])("a message of the platform is read, from %s", (_, received, toHeaders) => {
  const message = verifyWebhook({ body: received, headers: toHeaders(headersOf()), secret });
  expect(message).toEqual({ id, ...event });
});

test("accents and an event that this version does not know are fine", () => {
  const text = JSON.stringify({ ...event, type: "asset.painted", data: { note: "año" } });
  const message = verifyWebhook({ body: text, headers: headersOf({ text }), secret });
  expect(message).toMatchObject({ type: "asset.painted", data: { note: "año" } });
});

test("while the secret changes, either of the two works", () => {
  const headers = headersOf({ secrets: [secretOf(2), secret] });
  for (const own of [secret, secretOf(2)]) {
    expect(verifyWebhook({ body, headers, secret: own })).toMatchObject({ id });
  }
});

test.each([
  ["another secret", { secret: secretOf(3) }],
  ["a body that changed", { body: body.replace("a1", "a2") }],
  ["a body that somebody read and wrote again", { body: JSON.stringify(event, null, 1) }],
  ["another ID", { headers: { ...headersOf(), "webhook-id": "msg_other" } }],
  ["another time", { headers: { ...headersOf(), "webhook-timestamp": "1" } }],
  ["a signature of another kind", { headers: { ...headersOf(), "webhook-signature": "v2,AAAA" } }],
  ["a signature that is not one", { headers: { ...headersOf(), "webhook-signature": "x" } }],
])("with %s it is rejected", async (_, message) => {
  expect(await failureOf(message)).toMatchObject({
    name: "WebhookVerificationError",
    code: "WEBHOOK_SIGNATURE_INVALID",
  });
});

test.each([
  ["an old one", 6, /es viejo: se firmó hace 6 minutos.*revisar la hora/],
  ["one from the future", -10, /10 minutos después de la hora de este servidor.*revisar la hora/],
])("%s is rejected, and it says to look at the time", async (_, minutes, message) => {
  expect(await failureOf({ headers: headersOf({ at: minutesAgo(minutes) }) })).toMatchObject({
    code: "WEBHOOK_TOO_OLD",
    message: expect.stringMatching(message),
  });
  expect(verifyWebhook({ body, headers: headersOf({ at: minutesAgo(4) }), secret })).toBeDefined();
});

test("the JSON that was already read is rejected, and it says what has to be there", async () => {
  expect(await failureOf({ body: event as never })).toMatchObject({
    code: "WEBHOOK_BODY_ALREADY_READ",
    message: expect.stringContaining("tal como llegó"),
  });
});

test("without a header or without a secret it says so", async () => {
  const { "webhook-signature": _, ...headers } = headersOf();
  expect(await failureOf({ headers })).toMatchObject({
    code: "WEBHOOK_WITHOUT_HEADERS",
    message: expect.stringContaining("webhook-signature"),
  });
  expect(await failureOf({ secret: "" })).toBeInstanceOf(TypeError);
  expect(await failureOf({ secret: undefined as never })).toBeInstanceOf(TypeError);
});

test("the example answers before working, and does the same one only once", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const done: WebhookMessage[] = [];
  let finish = () => {};
  const working = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const server = createWebhookServer(secret, async (message) => {
    await working;
    done.push(message);
  }).listen(0, "127.0.0.1");
  onTestFinished(() => {
    server.close();
  });
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const send = async (text: string) =>
    (await fetch(url, { method: "POST", headers: headersOf(), body: text })).status;

  expect(await send(body)).toBe(200);
  expect(await send(body)).toBe(200);
  expect(await send(`${body} `)).toBe(400);
  expect(done).toEqual([]);
  finish();
  await vi.waitFor(() => expect(done).toEqual([{ id, ...event }]));
});

const updatedAt = "2026-12-26T12:00:00.000Z";
const webhook = { id: "w1", url: "https://tienda.ejemplo.test/avisos", updatedAt };

test("a webhook is created, changed, and removed", async () => {
  const { cloud, questions } = await startApi({
    "POST /webhooks": { status: 201, data: { webhook, secret } },
    "GET /webhooks": { data: [webhook], meta: { total: 1, totalPages: 1 } },
    "GET /webhooks/w1": { data: webhook },
    "PATCH /webhooks/w1": { data: { ...webhook, enabled: false } },
    "POST /webhooks/w1/rotate-secret": { data: { webhook, secret: secretOf(2) } },
    "DELETE /webhooks/w1": { data: null },
  });

  expect(await subscribe(cloud, webhook.url)).toEqual({ id: "w1", secret });
  expect((await cloud.webhooks.list().page()).items).toEqual([webhook]);
  const read = await cloud.webhooks.get("w1");
  expect(await cloud.webhooks.update(read, { enabled: false })).toMatchObject({ enabled: false });
  expect(await cloud.webhooks.rotateSecret("w1")).toMatchObject({ secret: secretOf(2) });
  await cloud.webhooks.remove("w1");

  expect(questions[0]?.body).toEqual({ url: webhook.url, events: ["asset.ready", "asset.failed"] });
  expect(questions[3]?.body).toEqual({ enabled: false, updatedAt });
});

test("what did not arrive is asked for again", async () => {
  const { cloud, questions } = await startApi({
    "GET /webhooks/w1/deliveries": { data: [{ id: "d1" }, { id: "d2" }] },
    "POST /webhooks/deliveries/d1/resend": { data: { id: "d1", status: "PENDING" } },
    "POST /webhooks/deliveries/d2/resend": { data: { id: "d2", status: "PENDING" } },
  });
  expect(await askAgain(cloud, "w1")).toBe(2);
  expect(questions[0]?.query).toEqual({ status: "FAILED", limit: "100" });
});

test("the one of another project does not exist", async () => {
  const { cloud } = await startApi({ "GET /webhooks/w9": error(404, "NOT_FOUND") });
  expect(await errorOf(cloud.webhooks.get("w9"))).toMatchObject({ name: "NotFoundError" });
});
