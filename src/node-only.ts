import { refuse } from "./refuse.js";

// A bundler already puts browser.ts in a page. This is for what does not look at package.json. It is the
// first import of index.ts, so nothing else runs before it.
if (typeof process === "undefined" || !process.versions?.node) refuse();
