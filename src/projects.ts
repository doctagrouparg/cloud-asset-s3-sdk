import type { Project, Quotas } from "./api.js";
import type { Body, Connection, Query } from "./connection.js";
import { listByPage } from "./list.js";
import { readWhole } from "./source.js";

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

  /**
   * The image that tells it from the others, or another one. `file` is the path of a local file, or what it has
   * inside: a JPEG, PNG or WebP of up to 2 MB. Only its center is kept, small. If the API does not accept it, it
   * is a `ValidationError` with why.
   */
  async setImage(id: string, file: string | Uint8Array): Promise<Project> {
    return this.#connection.call("PUT /projects/{id}/image", {
      path: { id },
      file: await readWhole(file),
    });
  }

  /**
   * A WebP of 256 × 256 at most. The `imageUrl` of the project needs a credential, so a page cannot use it: give
   * it this. If the project has no image, it is a `NotFoundError`.
   */
  getImage(id: string): Promise<Uint8Array> {
    return this.#connection.getImage("GET /projects/{id}/image", { path: { id } });
  }

  /** It keeps its color. Doing it twice is doing it once. */
  removeImage(id: string): Promise<Project> {
    return this.#connection.call("DELETE /projects/{id}/image", { path: { id } });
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
