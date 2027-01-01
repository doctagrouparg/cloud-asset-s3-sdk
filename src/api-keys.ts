import type { ProjectScope } from "./api.js";
import { type Body, Connection, type Data, type Query } from "./connection.js";
import { listByPage } from "./list.js";

type AnyKey = Body<"POST /api-keys">;

export type NewApiKey = Extract<AnyKey, { scopes: ProjectScope[] }>;
export type NewPlatformKey = Exclude<AnyKey, NewApiKey>;
/** `key` is the whole one. Nothing else gives it again: keep it now. */
export type CreatedKey = Data<"POST /api-keys">;
export type RevokedKey = Data<"DELETE /api-keys/{id}">;

type ListQuery = Omit<Query<"GET /api-keys">, "platform">;

class Keys<New extends AnyKey> {
  readonly #connection: Connection;
  // It is the same address for both kinds.
  readonly #query: { platform?: true };

  constructor(connection: Connection, query: { platform?: true }) {
    this.#connection = connection;
    this.#query = query;
  }

  list(query: ListQuery = {}) {
    return listByPage(query, (query) =>
      this.#connection.send("GET /api-keys", { query: { ...query, ...this.#query } }),
    );
  }

  /** It is the only time that the whole key comes. */
  create(key: New): Promise<CreatedKey> {
    return this.#connection.call("POST /api-keys", { query: this.#query, body: key });
  }

  /**
   * Another one with the same permissions. This one works until you revoke it. The new one does not take
   * its `expiresAt`: say it again.
   */
  rotate(id: string, options: Body<"POST /api-keys/{id}/rotate"> = {}): Promise<CreatedKey> {
    return this.#connection.call("POST /api-keys/{id}/rotate", {
      path: { id },
      query: this.#query,
      body: options,
    });
  }

  /** It stops working at once. It also says which ones that key had created: they still work. */
  revoke(id: string): Promise<RevokedKey> {
    return this.#connection.call("DELETE /api-keys/{id}", { path: { id }, query: this.#query });
  }
}

/** The ones of a project. */
export class ApiKeys extends Keys<NewApiKey> {
  /** The ones that work in every project. */
  readonly platform: Keys<NewPlatformKey>;

  constructor(connection: Connection) {
    super(connection, {});
    // They are of no project, and the API does not take one here.
    this.platform = new Keys(new Connection(connection.optionsFor(undefined)), { platform: true });
  }
}
