import type { ManagedUser } from "./api.js";
import type { Body, Connection, Data, Query } from "./connection.js";
import { listByPage } from "./list.js";

export type NewUser = Body<"POST /users">;
export type UserChanges = Omit<Body<"PATCH /users/{id}">, "updatedAt">;
export type InvitedUser = Data<"POST /users">;
export type PasswordLink = Data<"POST /users/{id}/password-link">;

/** Who enters the dashboard. Only a key of the platform can see and change them. */
export class Users {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  list(query: Query<"GET /users"> = {}) {
    return listByPage(query, (query) => this.#connection.send("GET /users", { query }));
  }

  get(id: string): Promise<ManagedUser> {
    return this.#connection.call("GET /users/{id}", { path: { id } });
  }

  /** Nobody sends anything: it returns the link where they define their password, for you to give it. */
  invite(user: NewUser): Promise<InvitedUser> {
    return this.#connection.call("POST /users", { body: user });
  }

  /**
   * Changes only what you say, like their role. With `enabled: false` they are out from their next request.
   * If somebody changed the user since you read it, nothing changes, and it is an `EditConflictError`.
   */
  update(
    { id, updatedAt }: Pick<ManagedUser, "id" | "updatedAt">,
    changes: UserChanges,
  ): Promise<ManagedUser> {
    return this.#connection.call("PATCH /users/{id}", {
      path: { id },
      body: { ...changes, updatedAt },
    });
  }

  /** If it is the last `SUPER_ADMIN`, it is a `ConflictError`. */
  async remove(id: string): Promise<void> {
    await this.#connection.call("DELETE /users/{id}", { path: { id } });
  }

  /** Another link, if the first one expired or if they forgot their password. The ones before stop working. */
  createPasswordLink(id: string): Promise<PasswordLink> {
    return this.#connection.call("POST /users/{id}/password-link", { path: { id } });
  }

  /** Where they have the dashboard open. */
  listSessions(id: string, query: Query<"GET /users/{id}/sessions"> = {}) {
    return listByPage(query, (query) =>
      this.#connection.send("GET /users/{id}/sessions", { path: { id }, query }),
    );
  }

  /** Closes all of them. */
  async closeSessions(id: string): Promise<void> {
    await this.#connection.call("DELETE /users/{id}/sessions", { path: { id } });
  }

  /** For who lost their phone: the next time, they turn on their second factor again. */
  async resetMfa(id: string): Promise<void> {
    await this.#connection.call("DELETE /users/{id}/mfa", { path: { id } });
  }
}
