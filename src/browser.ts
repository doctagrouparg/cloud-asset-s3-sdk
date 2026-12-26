import { refuse } from "./refuse.js";

// What a bundler puts in a page instead of index.ts, because of "browser" in package.json. It fails as
// soon as the page is opened, and says why. Every name is here because a bundler looks for them first,
// and would stop with another message.
export const CloudAssetS3 = refuse();
export const CloudAssetS3Error = CloudAssetS3;
export const NetworkError = CloudAssetS3;
export const TimeoutError = CloudAssetS3;
