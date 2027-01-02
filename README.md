# cloud-asset-s3-sdk

Official Node.js SDK for cloud-asset-s3, the media asset management, optimization, and delivery platform for images and video. It is on npm as [`cloud-asset-s3`](https://www.npmjs.com/package/cloud-asset-s3).

> While the version is `0.x`, how it is used can change from one to the next. The [changelog](CHANGELOG.md) says what changed, and what to do about it.

> This repository is public. It holds no keys, internal domains or client names, and that includes the tests and the examples.

## Requirements

- To use the SDK: Node.js 24 or 26.
- To work on it: pnpm, in the version set by `packageManager` in `package.json`. The scripts run on Node.js 26, in the exact version set by `devEngines`: pnpm downloads it if it is missing.

## Install

```bash
npm install --save-exact cloud-asset-s3
```

It has no dependencies, and its types come with it. It only has ES modules, and in these versions of Node.js `require("cloud-asset-s3")` works too.

It is made for the applications of whoever runs a cloud-asset-s3: without an API key of one, it does nothing. See [License](#license).

## Use

```ts
import { CloudAssetS3 } from "cloud-asset-s3";

export const cloud = new CloudAssetS3({
  apiKey: process.env.CLOUD_ASSET_S3_API_KEY ?? "",
  baseUrl: process.env.CLOUD_ASSET_S3_BASE_URL ?? "",
});
```

Create one and use it everywhere. If something is missing or makes no sense, it fails right there, before any request.

| Option           | What it is                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------- |
| `apiKey`         | Required. It says who you are and what you can do. Each environment has its own one       |
| `baseUrl`        | Required. Where the API is, like `https://api.example.com`                                |
| `projectId`      | The project that you work in. Only a key of the platform needs it                         |
| `timeoutSeconds` | How long to wait for each answer. 30 if you do not say it                                 |
| `maxRetries`     | How many times to repeat what can be repeated without doing it twice. 2 if you do not say |

- **Only in a backend**. In a page anybody could read the API key, so it fails there on purpose, and says why.
- **Several projects**: `cloud.forProject(projectId)` is the same client in another project. It takes the ID, and only a key of the platform can do it.
- **Retries**: it repeats what only reads, and what has an idempotency key, if the API fails or there is no answer. Any request is repeated if the API says that it did not get to do it (429, or 503 with `Retry-After`). A change that got no answer is never repeated: it could have been done.
- **The key is never shown**: not in the errors, and not if you print the client.

### What it has

Each module has an example that works in [`examples`](examples): the tests run all of them, also against [the real API](#against-the-real-api).

| Module     | What it does                                                                                                                                                                  | Example                                                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `assets`   | See, filter and move the files, one or up to 100 at once, publish and hide them, wait until one is ready, and the trash: put them there, restore and purge them               | [assets.ts](examples/assets.ts), [folders.ts](examples/folders.ts), [media.ts](examples/media.ts), [trash.ts](examples/trash.ts) |
| `images`   | Upload one, from a file, from memory or from a stream; and see and filter only them                                                                                           | [images.ts](examples/images.ts)                                                                                                  |
| `videos`   | The same as `images`, with the videos                                                                                                                                         | [videos.ts](examples/videos.ts)                                                                                                  |
| `media`    | The address of a public file, and a temporary one of a private file, which can be revoked                                                                                     | [media.ts](examples/media.ts)                                                                                                    |
| `uploads`  | A permission so that a page sends its file straight to the platform; how much of an upload arrived, going on with it, and cancelling it                                       | [uploads.ts](examples/uploads.ts), [browser-upload](examples/browser-upload)                                                     |
| `folders`  | Create, see, find, rename, move and remove them                                                                                                                               | [folders.ts](examples/folders.ts)                                                                                                |
| `profiles` | What comes out of each image and of each video: sizes, formats and quality, in versions. `profiles.images.platform` and `profiles.videos.platform` have only the general ones | [profiles.ts](examples/profiles.ts), [videos.ts](examples/videos.ts)                                                             |
| `jobs`     | The work that each file needs until it is ready, and trying it again                                                                                                          | [jobs.ts](examples/jobs.ts)                                                                                                      |
| `webhooks` | Where your application is told what happens with its files, its secret, and what it was told. `verifyWebhook()` checks what arrives                                           | [webhooks.ts](examples/webhooks.ts)                                                                                              |
| `domains`  | The addresses of its own where a project delivers its files: list, add, verify and remove them                                                                                | [domains.ts](examples/domains.ts)                                                                                                |
| `usage`    | What the project used each day, and how much it has left. And what all of them use, only with a key of the platform                                                           | [usage.ts](examples/usage.ts)                                                                                                    |
| `projects` | Create, see, change, enable and disable them, their color and their image, and their quotas. Only with a key of the platform                                                  | [projects.ts](examples/projects.ts), [usage.ts](examples/usage.ts)                                                               |
| `apiKeys`  | Create, list, rotate and revoke the ones of a project. `apiKeys.platform` has the ones that work in all of them                                                               | [api-keys.ts](examples/api-keys.ts)                                                                                              |
| `users`    | Invite, see, change and remove who enters the dashboard, their links to define a password, their sessions and their second factor. Only with a key of the platform            | [users.ts](examples/users.ts)                                                                                                    |
| `audit`    | Who did what, and when, one by one or with what was done at once in only one record                                                                                           | [audit.ts](examples/audit.ts)                                                                                                    |
| `settings` | The limits of the whole platform, and which version each program runs. Only with a key of the platform                                                                        | [settings.ts](examples/settings.ts)                                                                                              |

- **Uploads**: `cloud.images.upload({ file, idempotencyKey })` returns the asset without waiting until it is `READY`. `file` as a text is always the path of a local file, never an address: do not make it with what a user writes. A stream also has to say its `originalName`, its `contentType` and its `bytes`. Only one part of 8 MB is in memory at a time.
- **If an upload is cut**, it asks how much arrived and goes on from there, as long as something arrives between one cut and the next. With an `idempotencyKey`, which is what you call that file, calling it again after a restart also goes on, or gives the asset that is already there. `onProgress` says how it goes, and a `signal` cancels it.
- **From a page**: `cloud.uploads.createGrant()` gives the address where a browser can send one file, and nothing else, without going through your server. The page uses any client of tus. The project has to allow it, and from which pages.
- **Addresses**: a file starts private. `cloud.assets.setAccess([id], "PUBLIC")` publishes it, and then `cloud.media.getUrl(id)` is an address that never changes: keep it. If it is private, `cloud.media.getSignedUrl(id, { expiresIn: 300 })` gives one that stops working. A change that is not done yet leaves `accessPending` in the asset.
- **Private photos in a list**: `cloud.media.getSignedUrls(ids, { minWidth: 320 })` gives, of up to 100, the smallest image that is at least that wide, or the biggest if none is. It goes instead of `variant`, so nobody has to know how the files of each profile are called. `cloud.media.revoke(id)` ends the ones of an asset before they expire, and needs a key with `media:revoke`.
- **Videos** are uploaded in the same way, and take minutes to be ready. Which files each one has depends on its profile, so do not take them for granted: `cloud.media.getUrl(id)` gives the HLS list or, if there is none, the MP4 of 720p.
- **Webhooks**: `verifyWebhook({ body, headers, secret })` checks that a message is of the platform and from the last 5 minutes, and gives what happened. `body` is what arrived, as it arrived, and not the JSON that Express already read. The same message can come twice: with its `id`, do its work once.
- **Many at once**: `cloud.assets.moveMany(ids, folderId)` and `cloud.assets.removeMany(ids)` take up to 100, as `setAccess()` does, in only one request. They say what happened with each one: one that is not there any more is `NOT_FOUND`, and it is not an error.
- **Trash**: `cloud.assets.remove(id)` deletes nothing yet: `asset.purgeAt` says until when `restore(id)` can take it back. `purge(id)` deletes it now, for good, and needs a key with `assets:purge`. What is in the trash counts in the quotas. `cloud.assets.list({ trashed: true, sort: "purgeAt" })` starts with what has less time left.
- **Quotas**: with one that ran out there are no new uploads, which are a `QuotaExceededError`, and everything is still delivered. `cloud.usage.getQuotas()` says `WARNING` from 80 % on.
- **Color and image of a project**: they are how people tell it from the others in the dashboard. `cloud.projects.update(project, { color: { from: "#1f7a5c" } })`, and with `to` it is a gradient. `cloud.projects.setImage(id, file)` takes the path of a local file or what it has inside: a JPEG, PNG or WebP of up to 2 MB. Its `imageUrl` needs a credential, so a page cannot show it: for that, `cloud.projects.getImage(id)` gives its bytes.
- **All the projects**: `cloud.usage.getOverview()` says what each one uses, what somebody has to look at in it, and what they add up to. Only for a key of the platform.
- **General profiles**: another version of one is for the next files of every project that uses it. `cloud.profiles.images.platform.createVersion(slug, rules)` needs a key of the platform with `platform-profiles:write`, and the list says how many projects use each one.
- **Audit log**: `cloud.audit.listGroups()` has in only one record what was done to many things in one request, with how many they are and the names of three. `cloud.audit.list({ requestId, action })` has all of them.
- **Domains**: somebody has to add it in Cloudflare first, by hand. Then `cloud.domains.create({ name })` and `cloud.domains.verify(id)`: one that does not answer yet is not an error, and comes with its `status` and why. `cloud.media.getUrl()` still gives the address of the platform, and the path is the same one in both.
- **Lists**: `for await (const project of cloud.projects.list())` gets to all of them, and asks for each page when it is needed. To show only one, `await cloud.projects.list({ page: 2 }).page()`.
- **Order**: the files come from the newest to the oldest or, with `cloud.assets.list({ sort: "name" })`, by name, with `photo-2` before `photo-10`. The folders always come by name.
- **Folders**: `cloud.folders.move(folder, parentId)` moves one with everything inside, and `null` takes it out of any other. No ID and no address of a file changes, but the paths do: an upload that says its folder with the old path is a `NotFoundError`, or creates that folder again if it has `createFolder`.
- **Changes**: what other people can also change is changed with what you read, like `cloud.projects.update(project, { name })`. If somebody changed it since then, it is an `EditConflictError`, and nothing changes.

### Errors

Every error is a `CloudAssetS3Error`, with a `code` that never changes, the `status`, and the `requestId`, which is what to say when asking for help. Each class is something that a program can decide about, so nobody has to read the message.

| Class                      | When                                                                         | What to do                                |
| -------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------- |
| `AuthenticationError`      | The key does not exist, it expired, or somebody revoked it                   | Look at the key                           |
| `AuthorizationError`       | The key cannot do that, or it is of another project                          | Ask for a key with that permission        |
| `ValidationError`          | Something that you sent is not valid. `details` says each field and why      | Correct it                                |
| `NotFoundError`            | It does not exist, or it is of another project: nobody says which            | Do not ask again                          |
| `ConflictError`            | It cannot be done with what there already is                                 | Read `code`                               |
| `EditConflictError`        | Somebody changed it since you read it. It is a `ConflictError` too           | Read it again, and send your change again |
| `QuotaExceededError`       | The project has no room, or no minutes of video, left                        | Tell whoever runs the project             |
| `RateLimitError`           | Too many requests in a minute, also after the retries                        | Wait `retryAfterSeconds`                  |
| `UploadError`              | The file did not get there whole, its permission expired, or it was rejected | Ask for another file, or send it again    |
| `ProcessingError`          | The asset is `FAILED`: its file could not be processed                       | Read `code`                               |
| `WebhookVerificationError` | `verifyWebhook()`: the message is not of the platform, or it is not from now | Answer with a 400, and do nothing         |
| `NetworkError`             | There was no answer. If it was a change, it could have been done             | Try again later                           |
| `TimeoutError`             | The answer took too long. If it was a change, it could have been done        | Try again later                           |

A code that this version does not know comes as a `CloudAssetS3Error`.

```ts
import { QuotaExceededError, ValidationError } from "cloud-asset-s3";

try {
  await cloud.folders.create({ name });
} catch (error) {
  if (error instanceof ValidationError) return showNextToEachField(error.details);
  if (error instanceof QuotaExceededError) return tellTheOwner();
  throw error;
}
```

## Development

```bash
pnpm install
```

| Command                 | What it does                                                            |
| ----------------------- | ----------------------------------------------------------------------- |
| `pnpm run lint`         | Checks format and code, and that `src/api.ts` is what the contract says |
| `pnpm run lint:fix`     | Fixes what can be fixed automatically                                   |
| `pnpm run typecheck`    | Checks types                                                            |
| `pnpm test`             | Runs the tests, on Node.js 26                                           |
| `pnpm run test:api`     | Runs every example against the real API. It needs Docker                |
| `pnpm run build`        | Compiles to `dist/`                                                     |
| `pnpm run api:generate` | Writes `src/api.ts` from the contract of the API                        |

**On Node.js 24**, each pull request runs them too. To do it here: `pnpm dlx node@runtime:24.24.0 node_modules/vitest/vitest.mjs run`.

**The types come from the contract of the API**, the `openapi.json` of cloud-asset-s3-backend. `contract.json` says which commit of it. To use a newer one, change it there and run `pnpm run api:generate`; to try one that is not on GitHub yet, `pnpm run api:generate ../cloud-asset-s3-backend/openapi.json`. If a type of the code does not match, `pnpm run typecheck` says where.

**It covers the whole API**, except signing in: a test compares each operation of the contract with the methods. If the API has something new, add its method or, if it has to wait, its ticket to `pending`, in `contract.json`. While there is something there, no version can be published.

### Against the real API

`pnpm test` uses an API that answers what each test says, so it cannot tell if the real one answers something else. `pnpm run test:api` starts the real one with Docker, on free ports, and deletes everything at the end:

- It is made from the public code of the backend, in the commit of `contract.json`. So it is always the one that this version says that it works with, and it needs no server, no published image and no secret.
- It has its database, its workers, its storage and its delivery gate: a photo is uploaded, processed, published and opened. No key is kept anywhere: they are created when it starts.
- It runs every file of `examples`, and a test fails if one is missing. Each answer of the API is also compared with the contract: if a field changed its name, it says in which operation.
- If the API does not start, it says so and shows its logs, because that is not a failure of the SDK.
- Webhooks are not delivered there: the API never sends anything to an internal network, and this machine is one.

Each pull request runs it on Node.js 24 and 26. The first time takes some minutes, until Docker has what it downloads. To try a change of the API that is not on GitHub yet: `API_SOURCE=../cloud-asset-s3-backend pnpm run test:api`.

It has no dependencies, and that is on purpose: whoever installs it only trusts this code.

Direct dependencies use exact versions, and `pnpm-lock.yaml` is always committed.

## Branches

This is a library: it has no `staging` branch and no environments.

| Branch    | Use                  | Enters through                                                             |
| --------- | -------------------- | -------------------------------------------------------------------------- |
| `develop` | Latest finished work | Squash, from `feature/CAS3-ID-description` or `bugfix/CAS3-ID-description` |
| `master`  | Released versions    | Merge commit, from `develop` or `hotfix/CAS3-ID-description`               |

- Nothing is pushed directly to `develop` or `master`.
- The pull request title starts with `feat`, `fix`, `refactor`, `test`, `docs` or `chore`. It becomes the commit message on `develop`.
- A hotfix leaves from `master` and only carries the correction. It goes into `develop` first and, once it was tested there, into `master`: both times with a merge commit.
- A version is a `vX.Y.Z` tag on `master`. Once published, it is never moved or deleted: a mistake is fixed in the next version.
- A new version changes `version` in `package.json` and in `src/version.ts`, and has its part in `CHANGELOG.md`, which says from which contract it is made. A test looks at the three.

The checks come from [platform-cicd](https://github.com/doctagrouparg/platform-cicd) and are required to merge. They also look at the package: which files it has, and that it loads in an empty project on Node.js 24 and 26. A new kind of file goes in `package-files`, in `ci.yml` and in `publish.yml`.

## Publish a version

There is no token of npm, anywhere: npm trusts [`publish.yml`](.github/workflows/publish.yml), and a person approves each version.

1. In a branch, change `version` in `package.json` and in `src/version.ts`, and write its part of the changelog. Take it to `develop`.
2. Rehearse it there: **Actions → Publish → Run workflow**. It does everything but upload the package, and the page of the run lists its files.
3. Take `develop` to `master`, and put the tag `vX.Y.Z` on that merge commit. The version stays on npm, waiting: nobody can install it yet.
4. Approve it on npm, in **Staged Packages**, with the second factor. Or reject it: then that number is not used again, and the next version has the correction.

It takes npm some minutes to show a version after it is approved.

## License

`UNLICENSED`. The code can be read, but no permission is granted to use it: see [LICENSE](LICENSE).
