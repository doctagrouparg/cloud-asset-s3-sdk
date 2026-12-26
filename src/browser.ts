import { refuse } from "./refuse.js";

// What a bundler puts in a page instead of index.ts, because of "browser" in package.json. It fails as
// soon as the page is opened, and says why. Every name is here because a bundler looks for them first,
// and would stop with another message.
export const CloudAssetS3 = refuse();
export const AuthenticationError = CloudAssetS3;
export const AuthorizationError = CloudAssetS3;
export const CloudAssetS3Error = CloudAssetS3;
export const ConflictError = CloudAssetS3;
export const EditConflictError = CloudAssetS3;
export const NetworkError = CloudAssetS3;
export const NotFoundError = CloudAssetS3;
export const ProcessingError = CloudAssetS3;
export const QuotaExceededError = CloudAssetS3;
export const RateLimitError = CloudAssetS3;
export const TimeoutError = CloudAssetS3;
export const UploadError = CloudAssetS3;
export const ValidationError = CloudAssetS3;
export const verifyWebhook = CloudAssetS3;
export const WebhookVerificationError = CloudAssetS3;
