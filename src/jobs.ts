import type { Job } from "./api.js";
import type { Connection, Query } from "./connection.js";
import { listByCursor } from "./list.js";

/** The work that each asset needs until it is ready. */
export class Jobs {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  /**
   * From the newest to the oldest, each one with the name of its file and, in `canRetry`, if it can be tried
   * again. Its `.page()` also says how many wait for their turn.
   */
  list(query: Query<"GET /processing/jobs"> = {}) {
    return listByCursor(query, (query) => this.#connection.send("GET /processing/jobs", { query }));
  }

  get(id: string): Promise<Job> {
    return this.#connection.call("GET /processing/jobs/{id}", { path: { id } });
  }

  /**
   * Tries again one that failed. If that would be the same, or if its original is not kept any more, it is a
   * `ConflictError`: the file has to be uploaded again.
   */
  retry(id: string): Promise<Job> {
    return this.#connection.call("POST /processing/jobs/{id}/retry", { path: { id } });
  }
}
