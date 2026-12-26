interface Reply<Item, Meta> {
  data: Item[];
  meta: Meta;
}

/** One page, and what the API says about it, like `total` or `nextCursor`. */
export type Page<Item, Meta> = { items: Item[] } & Meta;

/**
 * What a list of the API gives. Go through it and every one comes, asking for the next page only when it is
 * needed:
 *
 * ```ts
 * for await (const project of cloud.projects.list()) console.log(project.name);
 * ```
 *
 * To show one page, `await cloud.projects.list({ page: 2 }).page()`.
 */
export class List<Item, Meta> implements AsyncIterable<Item> {
  readonly #load: () => Promise<Reply<Item, Meta>>;
  readonly #all: () => AsyncGenerator<Item, void>;

  constructor(load: () => Promise<Reply<Item, Meta>>, all: () => AsyncGenerator<Item, void>) {
    this.#load = load;
    this.#all = all;
  }

  /** Only one page: the one that you asked for or, if you did not say it, the first one. */
  async page(): Promise<Page<Item, Meta>> {
    const { data, meta } = await this.#load();
    return { items: data, ...meta };
  }

  [Symbol.asyncIterator]() {
    return this.#all();
  }
}

// Whoever goes through all of them does not care about the size of each page: the biggest one asks less.
const biggest = 100;

export const listByPage = <
  Query extends { page?: number; pageSize?: number },
  Item extends { id: string },
  Meta extends { totalPages: number },
>(
  query: Query,
  load: (query: Query) => Promise<Reply<Item, Meta>>,
) =>
  new List(
    () => load(query),
    async function* () {
      const seen = new Set<string>();
      let page = query.page ?? 1;
      for (let last = page; page <= last; page++) {
        const { data, meta } = await load({ pageSize: biggest, ...query, page });
        last = meta.totalPages;
        for (const item of data) {
          // If somebody adds one in the middle, the others move, and the last one of a page is also the
          // first one of the next.
          if (seen.has(item.id)) continue;
          seen.add(item.id);
          yield item;
        }
      }
    },
  );

export const listByCursor = <
  Query extends { limit?: number; cursor?: string },
  Item,
  Meta extends { nextCursor?: string },
>(
  query: Query,
  load: (query: Query) => Promise<Reply<Item, Meta>>,
) =>
  new List(
    () => load(query),
    async function* () {
      let next: string | undefined = query.cursor;
      do {
        const { data, meta } = await load({
          limit: biggest,
          ...query,
          ...(next !== undefined && { cursor: next }),
        });
        yield* data;
        next = meta.nextCursor;
      } while (next !== undefined);
    },
  );
