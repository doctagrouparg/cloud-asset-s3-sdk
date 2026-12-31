import type { ProjectDomain } from "./api.js";
import type { Body, Connection, Query } from "./connection.js";
import { listByPage } from "./list.js";

export type NewDomain = Body<"POST /domains">;

/**
 * The addresses of its own where a project delivers its files, like `cdn.example.com`. The one of the
 * platform also works, always: `media.getUrl()` gives that one, and only the name is different.
 */
export class Domains {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  /** From the newest to the oldest. */
  list(query: Query<"GET /domains"> = {}) {
    return listByPage(query, (query) => this.#connection.send("GET /domains", { query }));
  }

  /**
   * Only the name, without `https://`. It is `PENDING` and delivers nothing until you verify it. If any
   * project already has it, it is a `ConflictError`, which does not say who.
   */
  create(domain: NewDomain): Promise<ProjectDomain> {
    return this.#connection.call("POST /domains", { body: domain });
  }

  /**
   * Asks the domain if it is of the platform. If it is not, that is not an error of this package: it returns
   * the domain with its `status` and why in `error`. The certificate of a new one can take some minutes.
   */
  verify(id: string): Promise<ProjectDomain> {
    return this.#connection.call("POST /domains/{id}/verify", { path: { id } });
  }

  /** In a minute, nothing is delivered there any more. The files are still in the domain of the platform. */
  async remove(id: string): Promise<void> {
    await this.#connection.call("DELETE /domains/{id}", { path: { id } });
  }
}
