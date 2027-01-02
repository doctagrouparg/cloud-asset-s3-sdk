import type { Connection, Query } from "./connection.js";
import { listByCursor } from "./list.js";

export type AuditQuery = Omit<Query<"GET /audit-logs">, "group">;

/** Who did what, and when. Nobody can change it. */
export class Audit {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  /**
   * From the newest to the oldest. If this client is in a project, only what is about that one. An `action`
   * that this version does not know can come.
   */
  list(query: AuditQuery = {}) {
    return this.#list(query);
  }

  /**
   * The same, but what was done to many things in one request is only one, with its `count` and the names of 3 of
   * them in `resources`. To see all of them, `list()` with its `requestId` and its `action`.
   */
  listGroups(query: AuditQuery = {}) {
    return this.#list({ ...query, group: "request" });
  }

  #list(query: Query<"GET /audit-logs">) {
    const { projectId } = this.#connection;
    return listByCursor({ ...(projectId && { projectId }), ...query }, (query) =>
      this.#connection.send("GET /audit-logs", { query }),
    );
  }
}
