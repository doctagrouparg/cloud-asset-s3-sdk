# cloud-asset-s3-sdk

Official Node.js SDK for cloud-asset-s3, the media asset management, optimization, and delivery platform for images and video. It will be published on npm as `cloud-asset-s3`.

> Work in progress: there is no published version yet.

> This repository is public. It holds no keys, internal domains or client names, and that includes the tests and the examples.

## Requirements

- To use the SDK: Node.js 24 or 26.
- To work on it: pnpm, in the version set by `packageManager` in `package.json`. The scripts run on Node.js 26, in the exact version set by `devEngines`, and the tests on 24 too: pnpm downloads both if they are missing.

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

## Development

```bash
pnpm install
```

| Command                 | What it does                                                            |
| ----------------------- | ----------------------------------------------------------------------- |
| `pnpm run lint`         | Checks format and code, and that `src/api.ts` is what the contract says |
| `pnpm run lint:fix`     | Fixes what can be fixed automatically                                   |
| `pnpm run typecheck`    | Checks types                                                            |
| `pnpm test`             | Runs the tests, on Node.js 26 and 24                                    |
| `pnpm run test:24`      | Runs them only on Node.js 24                                            |
| `pnpm run build`        | Compiles to `dist/`                                                     |
| `pnpm run api:generate` | Writes `src/api.ts` from the contract of the API                        |

**The types come from the contract of the API**, the `openapi.json` of cloud-asset-s3-backend. `contract.json` says which commit of it. To use a newer one, change it there and run `pnpm run api:generate`; to try one that is not on GitHub yet, `pnpm run api:generate ../cloud-asset-s3-backend/openapi.json`. If a type of the code does not match, `pnpm run typecheck` says where.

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

The checks come from [platform-cicd](https://github.com/doctagrouparg/platform-cicd) and are required to merge.

## License

`UNLICENSED`. The code can be read, but no permission is granted to use it.
