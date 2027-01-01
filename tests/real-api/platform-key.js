// It runs inside the image of the API. Only a person who signs in, with a second factor, can create a key of the
// platform, so the first one is made here, as "make seed" of the backend does: with the services of the API, which
// follow the same rules.
import { prisma } from "/app/dist/lib/prisma.js";
import { createApiKeysModule } from "/app/dist/modules/api-keys/index.js";
import { system } from "/app/dist/modules/audit/index.js";
import { createSettings } from "/app/dist/modules/settings/index.js";

import { permissionSchema } from "/app/dist/shared/permissions.js";

const { service } = createApiKeysModule({
  db: prisma,
  appEnv: process.env.APP_ENV,
  settings: createSettings({ db: prisma }),
});
const all = permissionSchema.options;
const inADay = new Date(Date.now() + 24 * 60 * 60_000);

try {
  const { key } = await service.create(
    null,
    { name: "Pruebas del SDK", scopes: all, expiresAt: inADay },
    { actor: system, permissions: all },
  );
  process.stdout.write(key);
} finally {
  await prisma.close();
}
