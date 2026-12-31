import type { Quotas, UsageDay } from "./api.js";
import type { Connection, Query } from "./connection.js";

/** What the project uses, and how much of it there is left. */
export class Usage {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  /** The room, the assets and the minutes of video of this month, each one with its limit. */
  getQuotas(): Promise<Quotas> {
    return this.#connection.call("GET /usage/quotas", {});
  }

  /**
   * One total for each day of Argentina, from the oldest to the newest, also for the ones without any use.
   * The last 30 if you do not say which, and 366 at most. The one of today is not complete: its
   * `storageBytes` and its `assets` are `null` until 0:30 of the next one.
   */
  getDaily(query: Query<"GET /usage/daily"> = {}): Promise<UsageDay[]> {
    return this.#connection.call("GET /usage/daily", { query });
  }
}
