import { vi } from "vitest";

// Nobody waits between two attempts. A test can see how long it would have been.
vi.mock("../src/wait.js", () => ({ wait: vi.fn(async () => {}) }));
