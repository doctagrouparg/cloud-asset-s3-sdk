import type { Webhook, WebhookDelivery } from "./api.js";
import type { Body, Connection, Data, Query } from "./connection.js";
import { listByCursor, listByPage } from "./list.js";

export type NewWebhook = Body<"POST /webhooks">;
export type WebhookChanges = Omit<Body<"PATCH /webhooks/{id}">, "updatedAt">;
/** `secret` is what each message is signed with. Nothing else gives it again: keep it now. */
export type WebhookWithSecret = Data<"POST /webhooks">;

type DeliveriesQuery = Query<"GET /webhooks/{id}/deliveries">;

/** Where an application is told what happens with its files. To receive a message, `verifyWebhook()`. */
export class Webhooks {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  list(query: Query<"GET /webhooks"> = {}) {
    return listByPage(query, (query) => this.#connection.send("GET /webhooks", { query }));
  }

  get(id: string): Promise<Webhook> {
    return this.#connection.call("GET /webhooks/{id}", { path: { id } });
  }

  /** It is the only time that its secret comes. */
  create(webhook: NewWebhook): Promise<WebhookWithSecret> {
    return this.#connection.call("POST /webhooks", { body: webhook });
  }

  /**
   * Changes only what you say. With `enabled: false` nothing else is sent. If somebody changed it since you
   * read it, nothing changes, and it is an `EditConflictError`.
   */
  update(
    { id, updatedAt }: Pick<Webhook, "id" | "updatedAt">,
    changes: WebhookChanges,
  ): Promise<Webhook> {
    return this.#connection.call("PATCH /webhooks/{id}", {
      path: { id },
      body: { ...changes, updatedAt },
    });
  }

  async remove(id: string): Promise<void> {
    await this.#connection.call("DELETE /webhooks/{id}", { path: { id } });
  }

  /** Another secret. For a day everything is signed with both, so that you can change it without a hurry. */
  rotateSecret(id: string): Promise<WebhookWithSecret> {
    return this.#connection.call("POST /webhooks/{id}/rotate-secret", { path: { id } });
  }

  /** What it was told, from the newest to the oldest, with each attempt and what your server answered. */
  listDeliveries(id: string, query: DeliveriesQuery = {}) {
    return listByCursor(query, (query) =>
      this.#connection.send("GET /webhooks/{id}/deliveries", { path: { id }, query }),
    );
  }

  /** Tells it again, with the same `webhook-id`. */
  resend(deliveryId: string): Promise<WebhookDelivery> {
    return this.#connection.call("POST /webhooks/deliveries/{id}/resend", {
      path: { id: deliveryId },
    });
  }
}
