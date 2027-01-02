# Changelog

What changes in each version for whoever uses it. While it is `0.x`, the second number goes up when something that worked has to be changed, and the last one when nothing has.

## 0.1.2

Nothing that worked has to be changed. It has what the API added, as it is in [this contract](https://github.com/doctagrouparg/cloud-asset-s3-backend/blob/7f6c1a999c7345d0d27eb2e9634ff80d2d8b6fa1/openapi.json).

- `assets.moveMany()` and `assets.removeMany()` move, or send to the trash, up to 100 files in one request, and say what happened with each one.
- The trash can come with `sort: "purgeAt"`: first what is going to be deleted before.
- `assets.get()` says who uploaded the file, and since when it is ready.
- `audit.listGroups()` has in only one record what was done to many things in one request. Every record also has the names of what it is about and, if a person did it, who they are now.
- A project has a `color`, which can be a gradient, and an image: `projects.setImage()`, `projects.getImage()` and `projects.removeImage()`.
- `usage.getOverview()` says what each project uses, what somebody has to look at in it, and what all of them add up to. It needs a key of the platform.
- `profiles.images.platform` and `profiles.videos.platform` have only the general profiles, and how many projects use each one. Changing them needs a key of the platform with `platform-profiles:write`, which is new.

## 0.1.1

Nothing changes in how it is used. It is the first version that GitHub Actions publishes, so its page on npm shows from which commit it came. It is made from [this contract](https://github.com/doctagrouparg/cloud-asset-s3-backend/blob/2c9bec39bb83c6d3e46e7230308896477f809860/openapi.json), the same one as 0.1.0.

## 0.1.0

The first version. It covers the whole API, except signing in, as it is in [this contract](https://github.com/doctagrouparg/cloud-asset-s3-backend/blob/2c9bec39bb83c6d3e46e7230308896477f809860/openapi.json).

- Upload images and videos from a file, from memory or from a stream. An upload that is cut goes on from where it was.
- See, filter, move, publish and hide the files, with their folders, their addresses, public or temporary, and the trash.
- Give a page a permission to upload one file, without the API key.
- Know when a file is ready, with webhooks or by waiting for it, and try again one that failed.
- Run the platform: projects, API keys, domains, profiles, quotas, users, usage, the audit log and its limits.
- Every error has a class of its own and a `code` that never changes, and none of them shows the key.

It needs Node.js 24 or 26. In a browser it fails on purpose.
