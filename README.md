# cloud-asset-s3-sdk

Official Node.js SDK for cloud-asset-s3, the media asset management, optimization, and delivery platform for images and video. It will be published on npm as `cloud-asset-s3`.

> Work in progress: the client is not implemented yet and there is no published version.

> This repository is public. It holds no keys, internal domains or client names, and that includes the tests and the examples.

## Requirements

- To use the SDK: Node.js 24 or 26.
- To work on it: pnpm, in the version set by `packageManager` in `package.json`. The scripts run on Node.js 26, in the exact version set by `devEngines`, and the tests on 24 too: pnpm downloads both if they are missing.

## Development

```bash
pnpm install
```

| Command              | What it does                          |
| -------------------- | ------------------------------------- |
| `pnpm run lint`      | Checks format and code                |
| `pnpm run lint:fix`  | Fixes what can be fixed automatically |
| `pnpm run typecheck` | Checks types                          |
| `pnpm test`          | Runs the tests, on Node.js 26 and 24  |
| `pnpm run test:24`   | Runs them only on Node.js 24          |
| `pnpm run build`     | Compiles to `dist/`                   |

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
