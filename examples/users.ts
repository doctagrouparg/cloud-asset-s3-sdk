import type { CloudAssetS3 } from "cloud-asset-s3";

// Somebody joins the team. The link is for them: whoever has it defines the password.
export async function join(platform: CloudAssetS3, email: string, name: string) {
  const { user, passwordLink } = await platform.users.invite({ email, name, role: "VIEWER" });
  return { id: user.id, link: passwordLink.url };
}

// Somebody leaves it. They are out from their next request.
export async function leave(platform: CloudAssetS3, email: string) {
  for await (const user of platform.users.list()) {
    if (user.email === email) return platform.users.remove(user.id);
  }
}

// Somebody lost their computer and their phone. They can come back with a new link.
export async function lockOut(platform: CloudAssetS3, id: string) {
  await platform.users.closeSessions(id);
  await platform.users.resetMfa(id);
  return platform.users.createPasswordLink(id);
}
