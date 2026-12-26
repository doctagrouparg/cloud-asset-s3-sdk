import { createServer } from "node:http";
import { buffer } from "node:stream/consumers";
import {
  type CloudAssetS3,
  verifyWebhook,
  type WebhookMessage,
  WebhookVerificationError,
} from "cloud-asset-s3";

// Asks to be told when a file is ready or fails. The secret goes to where the application keeps its own, in
// CLOUD_ASSET_S3_WEBHOOK_SECRET.
export async function subscribe(cloud: CloudAssetS3, url: string) {
  const events = ["asset.ready", "asset.failed"] as const;
  const { webhook, secret } = await cloud.webhooks.create({ url, events: [...events] });
  return { id: webhook.id, secret };
}

// The server that receives the messages. "seen" has the ones that were already done: in a real application
// it is a table, because the same one can come twice, also after a restart.
export const createWebhookServer = (
  secret: string,
  work: (message: WebhookMessage) => Promise<void>,
  seen = new Set<string>(),
) =>
  createServer(async (request, response) => {
    // As it arrives. In Express, this route needs express.raw(), and not express.json().
    const body = await buffer(request);
    let message: WebhookMessage;
    try {
      message = verifyWebhook({ body, headers: request.headers, secret });
    } catch (error) {
      if (!(error instanceof WebhookVerificationError)) throw error;
      console.warn(error.message);
      response.writeHead(400).end();
      return;
    }

    // First the answer: if it takes more than a few seconds, the platform sends it again.
    response.writeHead(200).end();
    if (seen.has(message.id)) return;
    seen.add(message.id);
    await work(message).catch(console.error);
  });

// What did not arrive in the last days, once the server of the application works again.
export async function askAgain(cloud: CloudAssetS3, webhookId: string) {
  let resent = 0;
  for await (const { id } of cloud.webhooks.listDeliveries(webhookId, { status: "FAILED" })) {
    await cloud.webhooks.resend(id);
    resent++;
  }
  return resent;
}
