import type { Body, Connection, Data } from "./connection.js";

export type PlatformSettings = Data<"GET /settings">;
export type LimitChanges = Body<"PATCH /settings">;

/** The limits of every project at once. Only a key of the platform can see and change them. */
export class Settings {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  /** Each limit with the values that it can have, and which version each program runs. */
  get(): Promise<PlatformSettings> {
    return this.#connection.call("GET /settings", {});
  }

  /** Changes only what you say. Every program knows it in less than a minute, without starting again. */
  update(changes: LimitChanges): Promise<PlatformSettings> {
    return this.#connection.call("PATCH /settings", { body: changes });
  }
}
