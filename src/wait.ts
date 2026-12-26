import { setTimeout as sleep } from "node:timers/promises";

// Apart, so that the tests do not have to wait.
export const wait = (ms: number, signal?: AbortSignal) => sleep(ms, undefined, { signal });
