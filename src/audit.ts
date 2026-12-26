import type { Connection, Query } from "./connection.js";
import { listByCursor } from "./list.js";

export type AuditQuery = Query<"GET /audit-logs">;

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
    const { projectId } = this.#connection;
    return listByCursor({ ...(projectId && { projectId }), ...query }, (query) =>
      this.#connection.send("GET /audit-logs", { query }),
    );
  }
}
