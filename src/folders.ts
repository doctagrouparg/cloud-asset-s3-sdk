import type { Folder } from "./api.js";
import type { Body, Connection, Query } from "./connection.js";
import { listByPage } from "./list.js";

export type NewFolder = Body<"POST /folders">;

/** Where the assets are put in order. The address of a file does not have them, so moving it breaks nothing. */
export class Folders {
  readonly #connection: Connection;

  constructor(connection: Connection) {
    this.#connection = connection;
  }

  /** All of them or, with `parentId`, only the ones that are right inside that one. */
  list(query: Query<"GET /folders"> = {}) {
    return listByPage(query, (query) => this.#connection.send("GET /folders", { query }));
  }

  get(id: string): Promise<Folder> {
    return this.#connection.call("GET /folders/{id}", { path: { id } });
  }

  /** If there is already one with that name in the same place, it is a `ConflictError`. */
  create(folder: NewFolder): Promise<Folder> {
    return this.#connection.call("POST /folders", { body: folder });
  }

  /**
   * Its ID stays the same, and its path does not. If somebody changed it since you read it, nothing
   * changes, and it is an `EditConflictError`.
   */
  rename({ id, updatedAt }: Pick<Folder, "id" | "updatedAt">, name: string): Promise<Folder> {
    return this.#connection.call("PATCH /folders/{id}", {
      path: { id },
      body: { name, updatedAt },
    });
  }

  /** Only an empty one. If there is something in it, it is a `ConflictError`. */
  async remove(id: string): Promise<void> {
    await this.#connection.call("DELETE /folders/{id}", { path: { id } });
  }
}
