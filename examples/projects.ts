import { type CloudAssetS3, ConflictError } from "cloud-asset-s3";

// A new application: its project, and the first key of its backend. It needs a key of the platform.
export async function openApplication(platform: CloudAssetS3, name: string, slug: string) {
  const project = await platform.projects.create({ name, slug });

  const { key } = await platform.forProject(project.id).apiKeys.create({
    name: `Backend de ${name}`,
    // With folders:write, an upload can create the folder that it goes to.
    scopes: ["uploads:write", "folders:write", "assets:read", "assets:write", "assets:publish"],
  });
  // Nobody can see it again: it goes straight to where the application keeps its secrets.
  return { project, key };
}

// The same, for a script that can run twice.
export async function findOrOpen(platform: CloudAssetS3, name: string, slug: string) {
  try {
    return (await openApplication(platform, name, slug)).project;
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error;
    for await (const project of platform.projects.list()) {
      if (project.slug === slug) return project;
    }
    throw error;
  }
}
