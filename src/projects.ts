import type { Project, Quotas } from "./api.js";
import type { Body, Connection, Query } from "./connection.js";
import { listByPage } from "./list.js";

export type NewProject = Body<"POST /projects">;
export type ProjectChanges = Omit<Body<"PATCH /projects/{id}">, "updatedAt">;
export type QuotaLimits = Omit<Body<"PUT /projects/{id}/quotas">, "updatedAt">;

/** One for each application, with its own files. Only a key of the platform can create and change them. */
export class Projects {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  list(query: Query<"GET /projects"> = {}) {
    return listByPage(query, (query) => this.#connection.send("GET /projects", { query }));
  }

  get(id: string): Promise<Project> {
    return this.#connection.call("GET /projects/{id}", { path: { id } });
  }

  /** If another one has that `slug`, it is a `ConflictError`. */
  create(project: NewProject): Promise<Project> {
    return this.#connection.call("POST /projects", { body: project });
  }

  /**
   * Changes only what you say. It takes the project as you read it: if somebody changed it since then,
   * nothing changes, and it is an `EditConflictError`.
   */
  update(
    { id, updatedAt }: Pick<Project, "id" | "updatedAt">,
    changes: ProjectChanges,
  ): Promise<Project> {
    return this.#connection.call("PATCH /projects/{id}", {
      path: { id },
      body: { ...changes, updatedAt },
    });
  }

  /** What it uses, and how much it can. With the key of a project, `usage.getQuotas()` says the same. */
  getQuotas(id: string): Promise<Quotas> {
    return this.#connection.call("GET /projects/{id}/quotas", { path: { id } });
  }

  /**
   * The three of them at once. They can be less than what it already uses: nothing is deleted, and there are
   * no new uploads. It takes the `updatedAt` of the project, or the one that came with its quotas: if
   * somebody changed them since then, nothing changes, and it is an `EditConflictError`.
   */
  setQuotas(
    { id, updatedAt }: Pick<Project, "id" | "updatedAt">,
    limits: QuotaLimits,
  ): Promise<Quotas> {
    return this.#connection.call("PUT /projects/{id}/quotas", {
      path: { id },
      body: { ...limits, updatedAt },
    });
  }

  enable(id: string): Promise<Project> {
    return this.#connection.call("POST /projects/{id}/enable", { path: { id } });
  }

  /** It takes no more uploads, and its files are not delivered. Nothing is deleted. */
  disable(id: string): Promise<Project> {
    return this.#connection.call("POST /projects/{id}/disable", { path: { id } });
  }
}
