import type { Overview, Quotas, UsageDay } from "./api.js";
import type { Connection, Query } from "./connection.js";

/** What the projects use, and how much of it there is left. */
export class Usage {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  /**
   * All the projects: what each one uses, what somebody has to look at in it, and what they add up to. If this
   * client is in a project, only that one. The last 30 days if you do not say which. In `attention`, a `code`
   * that this version does not know can come. It needs a key of the platform: the one of a project gets an
   * `AuthorizationError`.
   */
  getOverview(query: Query<"GET /usage/overview"> = {}): Promise<Overview> {
    const { projectId } = this.#connection;
    return this.#connection.call("GET /usage/overview", {
      query: { ...(projectId && { projectId }), ...query },
    });
  }

  /** The room, the assets and the minutes of video of this month of the project, each one with its limit. */
  getQuotas(): Promise<Quotas> {
    return this.#connection.call("GET /usage/quotas", {});
  }

  /**
   * One total of the project for each day of Argentina, from the oldest to the newest, also for the ones without any use.
   * The last 30 if you do not say which, and 366 at most. The one of today is not complete: its
   * `storageBytes` and its `assets` are `null` until 0:30 of the next one.
   */
  getDaily(query: Query<"GET /usage/daily"> = {}): Promise<UsageDay[]> {
    return this.#connection.call("GET /usage/daily", { query });
  }
}
