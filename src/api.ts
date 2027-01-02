// Written by scripts/generate-api.ts. To change it: pnpm run api:generate

/** One of those, or one that the API added after this version came out. */
export type Open<Value extends string | number> = Value | (string & {});

export type ProjectScope =
  | "uploads:write"
  | "assets:read"
  | "assets:write"
  | "assets:publish"
  | "assets:purge"
  | "folders:read"
  | "folders:write"
  | "media:sign"
  | "media:revoke"
  | "profiles:read"
  | "profiles:write"
  | "jobs:read"
  | "jobs:write"
  | "domains:read"
  | "domains:write"
  | "webhooks:read"
  | "webhooks:write"
  | "usage:read"
  | "audit:read"
  | "api-keys:read"
  | "api-keys:write"
  | "projects:read";

export type Permission =
  | "uploads:write"
  | "assets:read"
  | "assets:write"
  | "assets:publish"
  | "assets:purge"
  | "folders:read"
  | "folders:write"
  | "media:sign"
  | "media:revoke"
  | "profiles:read"
  | "profiles:write"
  | "jobs:read"
  | "jobs:write"
  | "domains:read"
  | "domains:write"
  | "webhooks:read"
  | "webhooks:write"
  | "usage:read"
  | "audit:read"
  | "api-keys:read"
  | "api-keys:write"
  | "platform-keys:write"
  | "platform-profiles:write"
  | "projects:read"
  | "projects:write"
  | "users:read"
  | "users:write"
  | "settings:read"
  | "settings:write";

export type WebhookEvent =
  | "asset.ready"
  | "asset.failed"
  | "asset.access_changed"
  | "asset.trashed"
  | "asset.restored"
  | "asset.purged";

export type User = {
  id: string;
  email: string;
  name: string;
  role: Open<"SUPER_ADMIN" | "ADMIN" | "VIEWER">;
  /** Where their photo is, in this same server, for whoever signed in. Another photo has another address. Null if they have none */
  photoUrl: string | null;
};

export type OpenSession = {
  id: string;
  /** The one that it was opened from */
  ip: string | null;
  /** As the browser wrote it */
  userAgent: string | null;
  createdAt: string;
  /** It can be a minute late */
  lastUsedAt: string;
  /** If it is the one that asks for the list */
  current: boolean;
};

export type Project = {
  id: string;
  name: string;
  slug: string;
  /** If not, it takes no uploads and its files are not delivered */
  enabled: boolean;
  /** Its own ones. Null is the one of the platform, also when that one changes */
  limits: {
    imageMaxBytes: number | null;
    videoMaxBytes: number | null;
    videoMaxSeconds: number | null;
  };
  /** The ones that a new file has to respect: the lowest of its own and the platform's */
  effectiveLimits: {
    /** Of each image */
    imageMaxBytes: number;
    /** Of each video */
    videoMaxBytes: number;
    /** How long each video can be */
    videoMaxSeconds: number;
  };
  quotas: {
    storageBytes: number;
    assets: number;
    /** Of each month */
    videoMinutes: number;
  };
  /** The slug of the image profile that its next images use */
  imageProfile: string;
  /** The slug of the video profile that its next videos use */
  videoProfile: string;
  /** If its files can be sent straight from a browser */
  browserUploadEnabled: boolean;
  /** From which pages */
  browserUploadOrigins: string[];
  /** What tells it from the others, like #1f7a5c. With `to` it is a gradient, and `angle` is the one of CSS */
  color: {
    from: string;
    to: string | null;
    angle: number | null;
  };
  /** Where its image is, in this same server, for whoever can see the project. Another image has another address. Null if it has none */
  imageUrl: string | null;
  createdAt: string;
  /** It goes in the next change */
  updatedAt: string;
};

export type ManagedUser = {
  id: string;
  email: string;
  name: string;
  role: Open<"SUPER_ADMIN" | "ADMIN" | "VIEWER">;
  /** Where their photo is, in this same server, for whoever signed in. Another photo has another address. Null if they have none */
  photoUrl: string | null;
  enabled: boolean;
  /** If not, they did not define it yet, and they cannot sign in */
  hasPassword: boolean;
  /** If they sign in with a second factor */
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  /** It goes in the next change */
  updatedAt: string;
};

export type Quotas = {
  /** What the files of its assets weigh, also the ones in the trash */
  storageBytes: {
    used: number;
    limit: number;
    /** WARNING from 80 % on. With EXCEEDED there are no new uploads, and what is there is still delivered */
    state: Open<"OK" | "WARNING" | "EXCEEDED">;
  };
  /** How many it has, also in the trash. The ones that failed do not count */
  assets: {
    used: number;
    limit: number;
    /** WARNING from 80 % on. With EXCEEDED there are no new uploads, and what is there is still delivered */
    state: Open<"OK" | "WARNING" | "EXCEEDED">;
  };
  /** How long the videos that were ready this month are */
  videoMinutes: {
    used: number;
    limit: number;
    /** WARNING from 80 % on. With EXCEEDED there are no new uploads, and what is there is still delivered */
    state: Open<"OK" | "WARNING" | "EXCEEDED">;
    /** When it starts again: the first day of the next month, in Argentina */
    resetsAt: string;
  };
  /** The one of its project */
  updatedAt: string;
};

export type ApiKey = {
  id: string;
  /** Null if it is of the platform, and works in every project */
  projectId: string | null;
  name: string;
  /** How the key starts, to know which one it is */
  prefix: string;
  scopes: Open<Permission>[];
  status: Open<"active" | "expired" | "revoked">;
  /** Where it can be used from. Empty is from anywhere */
  allowedIps: string[];
  /** Null if it never does */
  expiresAt: string | null;
  /** Null if it was never used. It can be a minute late */
  lastUsedAt: string | null;
  /** A person, or another key. Null if it was a command */
  createdBy: {
    type: Open<"USER" | "API_KEY" | "SYSTEM">;
    id: string | null;
  };
  /** The key whose place it takes. Null if it takes the one of none */
  rotatedFromId: string | null;
  createdAt: string;
};

export type ProjectDomain = {
  id: string;
  /** In lower case */
  name: string;
  /** Only an ACTIVE one delivers the files of the project. It is PENDING until it is verified */
  status: Open<"PENDING" | "ACTIVE">;
  /** Why the last check failed. Null if it did not, or if there was none. An ACTIVE one can have it, and still delivers */
  error: string | null;
  /** Null if it was never checked */
  checkedAt: string | null;
  createdAt: string;
};

export type Folder = {
  id: string;
  /** Null if it is in none */
  parentId: string | null;
  name: string;
  /** Where it is, like productos/1234. It changes when one of its folders gets another name or goes to another place. The ID never does */
  path: string;
  createdAt: string;
  /** It goes in the next change */
  updatedAt: string;
};

export type Asset = {
  id: string;
  type: Open<"IMAGE" | "VIDEO">;
  /** It can only be delivered when it is READY */
  status: Open<"UPLOADING" | "QUEUED" | "PROCESSING" | "READY" | "FAILED">;
  access: Open<"PRIVATE" | "PUBLIC">;
  /** If the files do not know yet its last change of access, or that it went to the trash: it is done by itself, and until then they are seen as before */
  accessPending: boolean;
  /** Null if it is in none. In the trash, the one where it was: it goes back there or, if that one is not there any more, to none */
  folderId: string | null;
  /** Only to show it */
  originalName: string;
  /** The version of the image profile that it is processed with, also if the profile changes later. Null if it is a video */
  imageProfileId: string | null;
  /** The same, of the video profile. Null if it is an image */
  videoProfileId: string | null;
  /** What its file really is, whatever the application said. Null until it arrives, or if nobody recognizes it */
  contentType: string | null;
  /** In pixels, of its original as it is seen. Once it is READY, of its biggest file. Null if nobody knows it yet */
  width: number | null;
  height: number | null;
  /** How long a video is, with its fraction. Null in an image, or if nobody knows it yet */
  durationSeconds: number | null;
  /** What all its files weigh together. Null until it is READY */
  bytes: number | null;
  /** Why it is FAILED. Null if it is not */
  error: {
    code: Open<
      | "UNSUPPORTED_GIF"
      | "UNSUPPORTED_SVG"
      | "UNSUPPORTED_HEIC"
      | "UNSUPPORTED_ANIMATED_WEBP"
      | "UNSUPPORTED_FORMAT"
      | "FILE_TOO_LARGE"
      | "DIMENSIONS_EXCEEDED"
      | "DURATION_EXCEEDED"
      | "CORRUPT_FILE"
      | "PROCESSING_FAILED"
    >;
    message: string;
  } | null;
  /** Since when it is in the trash, where nobody can see its files. Null if it is not */
  trashedAt: string | null;
  /** Until when it can be restored, 30 days later. Then it is deleted for good. Null if it is not in the trash */
  purgeAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AssetDetail = {
  id: string;
  type: Open<"IMAGE" | "VIDEO">;
  /** It can only be delivered when it is READY */
  status: Open<"UPLOADING" | "QUEUED" | "PROCESSING" | "READY" | "FAILED">;
  access: Open<"PRIVATE" | "PUBLIC">;
  /** If the files do not know yet its last change of access, or that it went to the trash: it is done by itself, and until then they are seen as before */
  accessPending: boolean;
  /** Null if it is in none. In the trash, the one where it was: it goes back there or, if that one is not there any more, to none */
  folderId: string | null;
  /** Only to show it */
  originalName: string;
  /** The version of the image profile that it is processed with, also if the profile changes later. Null if it is a video */
  imageProfileId: string | null;
  /** The same, of the video profile. Null if it is an image */
  videoProfileId: string | null;
  /** What its file really is, whatever the application said. Null until it arrives, or if nobody recognizes it */
  contentType: string | null;
  /** In pixels, of its original as it is seen. Once it is READY, of its biggest file. Null if nobody knows it yet */
  width: number | null;
  height: number | null;
  /** How long a video is, with its fraction. Null in an image, or if nobody knows it yet */
  durationSeconds: number | null;
  /** What all its files weigh together. Null until it is READY */
  bytes: number | null;
  /** Why it is FAILED. Null if it is not */
  error: {
    code: Open<
      | "UNSUPPORTED_GIF"
      | "UNSUPPORTED_SVG"
      | "UNSUPPORTED_HEIC"
      | "UNSUPPORTED_ANIMATED_WEBP"
      | "UNSUPPORTED_FORMAT"
      | "FILE_TOO_LARGE"
      | "DIMENSIONS_EXCEEDED"
      | "DURATION_EXCEEDED"
      | "CORRUPT_FILE"
      | "PROCESSING_FAILED"
    >;
    message: string;
  } | null;
  /** Since when it is in the trash, where nobody can see its files. Null if it is not */
  trashedAt: string | null;
  /** Until when it can be restored, 30 days later. Then it is deleted for good. Null if it is not in the trash */
  purgeAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** The one of imageProfileId */
  imageProfile: {
    slug: string;
    version: number;
  } | null;
  /** The one of videoProfileId */
  videoProfile: {
    slug: string;
    version: number;
  } | null;
  /** From the smallest to the biggest. Empty until it is READY */
  variants: {
    /** The one that its profile gives it */
    name: string;
    contentType: string;
    width: number;
    height: number;
    bytes: number;
    /** Its address, which never changes. Only while the asset is PUBLIC, and it works once it is READY. Null if it is PRIVATE */
    url: string | null;
  }[];
  /** If it is FAILED and it could end well with another try: that is done with its job. It stops being true a day later, when its original is not kept any more */
  canRetry: boolean;
  /** Null if nobody knows it, because it is from before it was saved */
  uploadedBy: {
    type: Open<"USER" | "API_KEY" | "SYSTEM">;
    id: string;
    /** Of the person or of the API key, now. Null if it is not there any more */
    name: string | null;
    photoUrl: string | null;
  } | null;
  /** Since when it is READY. Null if it is not, or if it is from before it was saved */
  readyAt: string | null;
  /** Its last 20 changes, from the newest to the oldest. The rest are in the audit log. Null for whoever does not have audit:read */
  history: AuditRecord[] | null;
};

export type AuditRecord = {
  id: string;
  createdAt: string;
  actor: {
    type: Open<"USER" | "API_KEY" | "SYSTEM">;
    /** Null if it was the system, or somebody who is not registered */
    id: string | null;
    /** As it was then: the email of the user, or the name of the key */
    name: string | null;
    ip: string | null;
    /** Who that user is now. Null if it is not a user, or if it was deleted */
    person: {
      name: string;
      photoUrl: string | null;
    } | null;
  };
  /** Its first part says what resourceId is */
  action: string;
  resourceId: string | null;
  /** Null if it is not about a project */
  projectId: string | null;
  /** Of each field that changed, what it had and what it has */
  changes: Record<
    string,
    {
      from?: unknown;
      to?: unknown;
    }
  > | null;
  requestId: string;
  /** What it is about. In a group, the first 3. Empty if it is about nothing in particular */
  resources: {
    id: string;
    /** How it is called now. If it is not there any more, as it was called: the one of an asset stays for 90 days. Null if nobody knows it */
    name: string | null;
    exists: boolean;
  }[];
  /** How many records are in this one. It is 1 without group. With more, the id, the resourceId and the changes are the ones of the newest */
  count: number;
};

export type MediaToken = {
  assetId: string;
  /** It is a permission by itself: whoever has it sees the file until it expires. Nobody keeps it, so it cannot be asked for again: only another one */
  url: string;
  expiresAt: string;
};

export type ImageProfile = {
  /** The one of this version */
  id: string;
  slug: string;
  /** If it is of the platform, and works in every project */
  general: boolean;
  version: number;
  /** If it is the version that the next images use */
  active: boolean;
  createdAt: string;
  /** How many projects use it now, and how many there are. It is only in the list with platform=true */
  usedBy?: {
    projects: number;
    total: number;
  };
  /** What comes out of each image. None is bigger than the image itself */
  variants: {
    name: string;
    width: number | null;
    /** With only one of the two, the other one keeps the proportions. With both, the image fits inside */
    height: number | null;
    /** If it fills the width and the height, and what is left over is cut */
    crop: boolean;
    format: Open<"webp" | "jpeg">;
    quality: number;
    /** If it weighs more, its quality goes down until it does not */
    maxBytes: number | null;
  }[];
};

export type VideoProfile = {
  /** The one of this version */
  id: string;
  slug: string;
  /** If it is of the platform, and works in every project */
  general: boolean;
  version: number;
  /** If it is the version that the next videos use */
  active: boolean;
  createdAt: string;
  /** How many projects use it now, and how many there are. It is only in the list with platform=true */
  usedBy?: {
    projects: number;
    total: number;
  };
  /** The qualities of its HLS list, by the shortest side. A video only has the ones that it is big enough for. Empty if there is no HLS */
  hls: number[];
  /** The ones that have their own MP4. The lowest is always there. If the video is smaller, it keeps its size */
  mp4: number[];
};

export type Job = {
  id: string;
  assetId: string;
  /** The one of its asset. Only to show it */
  originalName: string;
  type: Open<"IMAGE" | "VIDEO">;
  /** One that fails for something that can pass is QUEUED again. It is FAILED when there are no more attempts, or when trying again would be the same */
  status: Open<"QUEUED" | "RUNNING" | "COMPLETED" | "FAILED">;
  /** How many times it was started */
  attempts: number;
  /** From 0 to 100, of its last attempt */
  progress: number;
  /** How many videos go before this one, of any project. It is close, and not exact: one of a project that has less of them can still go first. Null if it is not waiting, or if it is an image */
  before: number | null;
  /** Why its last attempt failed. Null if it did not */
  error: {
    code: Open<
      | "UNSUPPORTED_GIF"
      | "UNSUPPORTED_SVG"
      | "UNSUPPORTED_HEIC"
      | "UNSUPPORTED_ANIMATED_WEBP"
      | "UNSUPPORTED_FORMAT"
      | "FILE_TOO_LARGE"
      | "DIMENSIONS_EXCEEDED"
      | "DURATION_EXCEEDED"
      | "CORRUPT_FILE"
      | "PROCESSING_FAILED"
    >;
    message: string;
  } | null;
  /** If it is FAILED and it could end well with another try. It stops being true a day later, when its original is not kept any more, and while its asset is in the trash */
  canRetry: boolean;
  createdAt: string;
  /** Since when it waits. It changes when somebody tries it again */
  queuedAt: string;
  startedAt: string | null;
  /** Null until it does not go on */
  finishedAt: string | null;
};

export type Webhook = {
  id: string;
  url: string;
  events: Open<WebhookEvent>[];
  enabled: boolean;
  /** Until when everything is signed with the secret from before too. Null if there is none */
  previousSecretUntil: string | null;
  /** Since when nothing gets there: an event used up its attempts, and nothing that happened later arrived. Null if it is not so */
  failingSince: string | null;
  createdAt: string;
  /** It goes in the next change */
  updatedAt: string;
};

export type WebhookDelivery = {
  /** What goes in "webhook-id", after "msg_" */
  id: string;
  webhookId: string;
  event: Open<WebhookEvent>;
  /** It can be of one that does not exist any more */
  assetId: string;
  /** It is FAILED when nobody tries it again */
  status: Open<"PENDING" | "DELIVERED" | "FAILED">;
  /** Why nobody tries it again, if it is not that all its attempts failed */
  error: string | null;
  /** When it happened */
  createdAt: string;
  /** Null if there is no other */
  nextAttemptAt: string | null;
  /** From the first to the last */
  attempts: {
    startedAt: string;
    /** How long it took */
    ms: number;
    /** The code of the answer. Only a 2xx is good. Null if there was none */
    status: number | null;
    /** Why there was no answer */
    error: string | null;
    /** How the answer starts, up to 1,000 characters */
    response: string | null;
  }[];
};

export type Overview = {
  from: string;
  to: string;
  /** What all the projects add up to, also the ones that are disabled */
  totals: {
    quotas: {
      storageBytes: {
        used: number;
        limit: number;
      };
      assets: {
        used: number;
        limit: number;
      };
      /** Of this month */
      videoMinutes: {
        used: number;
        limit: number;
      };
    };
    jobs: {
      /** How many wait now */
      queued: number;
      running: number;
    };
    /** In all those days */
    period: UsagePeriod;
    /** In as many days, right before them */
    previousPeriod: UsagePeriod;
    /** From the first one to the last one, also the ones without any use */
    days: OverviewDay[];
  };
  /** Sorted by slug */
  projects: OverviewProject[];
};

export type UsagePeriod = {
  uploads: number;
  failedJobs: number;
  deliveries: number;
  deliveredBytes: number;
};

export type OverviewDay = {
  /** The one of Argentina */
  day: string;
  /** Zero until the day is added up, at 0:30 of the next */
  uploads: number;
  deliveries: number;
  deliveredBytes: number;
};

export type OverviewProject = {
  id: string;
  name: string;
  slug: string;
  enabled: boolean;
  /** What tells it from the others, like #1f7a5c. With `to` it is a gradient, and `angle` is the one of CSS */
  color: {
    from: string;
    to: string | null;
    angle: number | null;
  };
  imageUrl: string | null;
  quotas: Quotas;
  jobs: {
    /** How many wait now */
    queued: number;
    running: number;
  };
  /** In all those days */
  period: UsagePeriod;
  /** In as many days, right before them */
  previousPeriod: UsagePeriod;
  /** From the first one to the last one, also the ones without any use */
  days: OverviewDay[];
  /** What somebody has to look at. Empty if all is well */
  attention: Attention[];
};

export type Attention =
  | {
      /** It is running out of something */
      code: "QUOTA";
      quota: Open<"storageBytes" | "assets" | "videoMinutes">;
      state: Open<"WARNING" | "EXCEEDED">;
      used: number;
      limit: number;
    }
  | {
      /** A job waits for more than an hour: nobody does them, or they are too many */
      code: "QUEUE_LATE";
      waiting: number;
      since: string;
    }
  | {
      /** In the last 24 hours */
      code: "JOBS_FAILED";
      count: number;
    }
  | {
      /** Nothing gets there. Only for whoever can see the webhooks */
      code: "WEBHOOK_FAILING";
      webhookId: string;
      url: string;
      since: string;
    }
  | {
      /** In the next 30 days. Only for whoever can see the API keys */
      code: "API_KEYS_EXPIRING";
      count: number;
      /** The first one that ends */
      name: string;
      expiresAt: string;
    };

export type UsageDay = {
  /** The one of Argentina */
  day: string;
  /** What the files of the project weighed at the end of the day. Null until the day is added up, at 0:30 of the next one */
  storageBytes: number | null;
  /** How many it had at the end of the day. Null until the day is added up, at 0:30 of the next one */
  assets: number | null;
  /** How many files arrived, also the ones that were of no use */
  uploads: number;
  /** What the originals of the assets that were ready weighed */
  processedBytes: number;
  /** How long the videos that were ready are */
  videoMinutes: number;
  /** How long the last attempt of each job that ended took */
  processingMs: number;
  completedJobs: number;
  failedJobs: number;
  /** How many times a file was handed over. It is updated every hour, also today */
  deliveries: number;
  deliveredBytes: number;
  /** How many times it was not, like with an address that expired */
  deniedDeliveries: number;
};

export type PlatformLimits = {
  /** The most that an image can have, in any project */
  imageMaxBytes: PlatformLimit;
  /** The most that a video can have, in any project */
  videoMaxBytes: PlatformLimit;
  /** How long a video can be, in any project */
  videoMaxSeconds: PlatformLimit;
  /** How much can wait at the same time to be processed */
  tempMaxBytes: PlatformLimit;
  /** How much of that can be of one project */
  tempProjectPercent: PlatformLimit;
  /** How many images are processed at once */
  imageConcurrency: PlatformLimit;
  /** How many requests each API key, or each person, can make in a minute */
  requestsPerKey: PlatformLimit;
  /** How many requests can arrive in a minute from each address without a credential that works */
  requestsPerIp: PlatformLimit;
};

export type PlatformLimit = {
  value: number;
  /** What it has if nobody changed it */
  default: number;
  min: number;
  max: number;
};

/** Each operation of the API: what it needs, and what it answers. */
export interface Operations {
  "POST /auth/login": {
    path: undefined;
    query: undefined;
    body: {
      email: string;
      password: string;
    };
    data:
      | {
          user: User;
          /** The ones of the role */
          permissions: Open<Permission>[];
          /** The second factor. If it is required and not enabled, the person can only turn it on or sign out */
          mfa: {
            enabled: boolean;
            /** If the role needs it */
            required: boolean;
          };
          /** It goes in X-CSRF-Token, in every change */
          csrfToken: string;
        }
      | {
          /** The code goes to /auth/mfa/verify */
          mfaRequired: true;
        };
    meta: Record<string, never>;
  };
  "POST /auth/mfa/verify": {
    path: undefined;
    query: undefined;
    body: {
      /** The one that the application shows, or a recovery one. Spaces and dashes do not matter */
      code: string;
    };
    data: {
      user: User;
      /** The ones of the role */
      permissions: Open<Permission>[];
      /** The second factor. If it is required and not enabled, the person can only turn it on or sign out */
      mfa: {
        enabled: boolean;
        /** If the role needs it */
        required: boolean;
      };
      /** It goes in X-CSRF-Token, in every change */
      csrfToken: string;
    };
    meta: Record<string, never>;
  };
  "GET /auth/session": {
    path: undefined;
    query: undefined;
    body: undefined;
    data: {
      user: User;
      /** The ones of the role */
      permissions: Open<Permission>[];
      /** The second factor. If it is required and not enabled, the person can only turn it on or sign out */
      mfa: {
        enabled: boolean;
        /** If the role needs it */
        required: boolean;
      };
      /** It goes in X-CSRF-Token, in every change */
      csrfToken: string;
    };
    meta: Record<string, never>;
  };
  "POST /auth/logout": {
    path: undefined;
    query: undefined;
    body: undefined;
    data: null;
    meta: Record<string, never>;
  };
  "POST /auth/password": {
    path: undefined;
    query: undefined;
    body: {
      currentPassword: string;
      newPassword: string;
    };
    data: null;
    meta: Record<string, never>;
  };
  "POST /auth/password-link": {
    path: undefined;
    query: undefined;
    body: {
      /** What the link has after the # */
      token: string;
      newPassword: string;
    };
    data: null;
    meta: Record<string, never>;
  };
  "GET /auth/sessions": {
    path: undefined;
    query: {
      page?: number;
      pageSize?: number;
    };
    body: undefined;
    data: OpenSession[];
    meta: {
      /** How many there are in all the pages */
      total: number;
      totalPages: number;
    };
  };
  "DELETE /auth/sessions/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: null;
    meta: Record<string, never>;
  };
  "GET /users/{id}/sessions": {
    path: {
      id: string;
    };
    query: {
      page?: number;
      pageSize?: number;
    };
    body: undefined;
    data: OpenSession[];
    meta: {
      /** How many there are in all the pages */
      total: number;
      totalPages: number;
    };
  };
  "DELETE /users/{id}/sessions": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: null;
    meta: Record<string, never>;
  };
  "POST /users/{id}/password-link": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: {
      /** For the person who has to define their password. It works once, and no other answer has it */
      url: string;
      expiresAt: string;
    };
    meta: Record<string, never>;
  };
  "POST /auth/mfa/setup": {
    path: undefined;
    query: undefined;
    body: {
      currentPassword: string;
    };
    data: {
      /** To write it by hand in the application of the codes */
      secret: string;
      /** The same, for the QR code */
      uri: string;
    };
    meta: Record<string, never>;
  };
  "POST /auth/mfa/confirm": {
    path: undefined;
    query: undefined;
    body: {
      /** The one that the application shows. Spaces do not matter */
      code: string;
    };
    data: {
      /** To sign in without the application. Each one works once, and no other answer has them */
      recoveryCodes: string[];
    };
    meta: Record<string, never>;
  };
  "POST /auth/mfa/disable": {
    path: undefined;
    query: undefined;
    body: {
      currentPassword: string;
      /** The one that the application shows, or a recovery one. Spaces and dashes do not matter */
      code: string;
    };
    data: null;
    meta: Record<string, never>;
  };
  "DELETE /users/{id}/mfa": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: null;
    meta: Record<string, never>;
  };
  "GET /auth/favorites": {
    path: undefined;
    query: undefined;
    body: undefined;
    data: Project[];
    meta: Record<string, never>;
  };
  "PUT /auth/favorites/{projectId}": {
    path: {
      projectId: string;
    };
    query: undefined;
    body: undefined;
    data: null;
    meta: Record<string, never>;
  };
  "DELETE /auth/favorites/{projectId}": {
    path: {
      projectId: string;
    };
    query: undefined;
    body: undefined;
    data: null;
    meta: Record<string, never>;
  };
  "PUT /auth/photo": {
    path: undefined;
    query: undefined;
    body: undefined;
    data: User;
    meta: Record<string, never>;
  };
  "DELETE /auth/photo": {
    path: undefined;
    query: undefined;
    body: undefined;
    data: User;
    meta: Record<string, never>;
  };
  "GET /auth/photos/{id}": {
    path: {
      id: string;
    };
    query: {
      /** The version that its address says. With it, the browser can keep the image */
      v?: string;
    };
    body: undefined;
    data: undefined;
    meta: undefined;
  };
  "GET /users": {
    path: undefined;
    query: {
      page?: number;
      pageSize?: number;
    };
    body: undefined;
    data: ManagedUser[];
    meta: {
      /** How many there are in all the pages */
      total: number;
      totalPages: number;
    };
  };
  "POST /users": {
    path: undefined;
    query: undefined;
    body: {
      /** In lower case. No other user can have it */
      email: string;
      name: string;
      role: "SUPER_ADMIN" | "ADMIN" | "VIEWER";
    };
    data: {
      user: ManagedUser;
      passwordLink: {
        /** For the person who has to define their password. It works once, and no other answer has it */
        url: string;
        expiresAt: string;
      };
    };
    meta: Record<string, never>;
  };
  "GET /users/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: ManagedUser;
    meta: Record<string, never>;
  };
  "PATCH /users/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: {
      /** The one that it had when it was read. If somebody changed it since then, nothing changes and the answer is EDIT_CONFLICT */
      updatedAt: string;
      name?: string;
      /** It counts from their next request */
      role?: "SUPER_ADMIN" | "ADMIN" | "VIEWER";
      /** Without it, they are out from their next request, and cannot sign in */
      enabled?: boolean;
    };
    data: ManagedUser;
    meta: Record<string, never>;
  };
  "DELETE /users/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: null;
    meta: Record<string, never>;
  };
  "GET /projects": {
    path: undefined;
    query: {
      page?: number;
      pageSize?: number;
    };
    body: undefined;
    data: Project[];
    meta: {
      /** How many there are in all the pages */
      total: number;
      totalPages: number;
    };
  };
  "POST /projects": {
    path: undefined;
    query: undefined;
    body: {
      name: string;
      /** Short name, like tienda-norte. No other project can have it */
      slug: string;
      /** None can be higher than the one of the platform. With null, it is the one of the platform */
      limits?: {
        imageMaxBytes?: number | null;
        videoMaxBytes?: number | null;
        videoMaxSeconds?: number | null;
      };
      /** White letters have to be readable on it, so it cannot be a light one */
      color?: {
        from: string;
        /** Where the gradient ends. Without it, the project has only one color */
        to?: string | null;
        /** Where the gradient goes, as in CSS: 90 is to the right. It is 135 if it is missing */
        angle?: number | null;
      };
    };
    data: Project;
    meta: Record<string, never>;
  };
  "GET /projects/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: Project;
    meta: Record<string, never>;
  };
  "PATCH /projects/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: {
      /** The one that it had when it was read. If somebody changed it since then, nothing changes and the answer is EDIT_CONFLICT */
      updatedAt: string;
      name?: string;
      /** Short name, like tienda-norte. No other project can have it */
      slug?: string;
      /** None can be higher than the one of the platform. With null, it is the one of the platform */
      limits?: {
        imageMaxBytes?: number | null;
        videoMaxBytes?: number | null;
        videoMaxSeconds?: number | null;
      };
      /** The slug of the image profile that its next images use */
      imageProfile?: string;
      /** The slug of the video profile that its next videos use */
      videoProfile?: string;
      /** If its files can be sent straight from a browser. It needs at least one origin */
      browserUploadEnabled?: boolean;
      /** From which pages, like https://tienda.com. Each one goes whole, also the ones that start with www */
      browserUploadOrigins?: string[];
      /** White letters have to be readable on it, so it cannot be a light one */
      color?: {
        from: string;
        /** Where the gradient ends. Without it, the project has only one color */
        to?: string | null;
        /** Where the gradient goes, as in CSS: 90 is to the right. It is 135 if it is missing */
        angle?: number | null;
      };
    };
    data: Project;
    meta: Record<string, never>;
  };
  "GET /projects/{id}/image": {
    path: {
      id: string;
    };
    query: {
      /** The version that its address says. With it, the browser can keep the image */
      v?: string;
    };
    body: undefined;
    data: undefined;
    meta: undefined;
  };
  "PUT /projects/{id}/image": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: Project;
    meta: Record<string, never>;
  };
  "DELETE /projects/{id}/image": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: Project;
    meta: Record<string, never>;
  };
  "GET /projects/{id}/quotas": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: Quotas;
    meta: Record<string, never>;
  };
  "PUT /projects/{id}/quotas": {
    path: {
      id: string;
    };
    query: undefined;
    body: {
      /** The one that it had when it was read. If somebody changed it since then, nothing changes and the answer is EDIT_CONFLICT */
      updatedAt: string;
      storageBytes: number;
      assets: number;
      /** Of each month */
      videoMinutes: number;
    };
    data: Quotas;
    meta: Record<string, never>;
  };
  "POST /projects/{id}/enable": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: Project;
    meta: Record<string, never>;
  };
  "POST /projects/{id}/disable": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: Project;
    meta: Record<string, never>;
  };
  "GET /api-keys": {
    path: undefined;
    query: {
      /** With true, the keys of the platform, which work in every project. It also needs platform-keys:write, and no X-Project-Id */
      platform?: boolean;
      page?: number;
      pageSize?: number;
    };
    body: undefined;
    data: ApiKey[];
    meta: {
      /** How many there are in all the pages */
      total: number;
      totalPages: number;
    };
  };
  "POST /api-keys": {
    path: undefined;
    query: {
      /** With true, the keys of the platform, which work in every project. It also needs platform-keys:write, and no X-Project-Id */
      platform?: boolean;
    };
    body:
      | {
          /** To know who uses it */
          name: string;
          /** None comes by default */
          scopes: ProjectScope[];
          /** Without it, it never expires */
          expiresAt?: string | null;
        }
      | {
          /** To know who uses it */
          name: string;
          /** None comes by default */
          scopes: Permission[];
          /** In a year at most. This kind always expires */
          expiresAt: string;
          /** Where it can be used from. Without them, from anywhere */
          allowedIps?: string[];
        };
    data: {
      apiKey: ApiKey;
      /** The whole key. No other answer has it */
      key: string;
    };
    meta: Record<string, never>;
  };
  "DELETE /api-keys/{id}": {
    path: {
      id: string;
    };
    query: {
      /** With true, the keys of the platform, which work in every project. It also needs platform-keys:write, and no X-Project-Id */
      platform?: boolean;
    };
    body: undefined;
    data: {
      apiKey: ApiKey;
      /** The ones that this key created. Nothing revokes them by itself: somebody has to look at them */
      createdKeys: ApiKey[];
    };
    meta: Record<string, never>;
  };
  "POST /api-keys/{id}/rotate": {
    path: {
      id: string;
    };
    query: {
      /** With true, the keys of the platform, which work in every project. It also needs platform-keys:write, and no X-Project-Id */
      platform?: boolean;
    };
    body: {
      /** Without it, it never expires */
      expiresAt?: string | null;
    };
    data: {
      apiKey: ApiKey;
      /** The whole key. No other answer has it */
      key: string;
    };
    meta: Record<string, never>;
  };
  "GET /domains": {
    path: undefined;
    query: {
      page?: number;
      pageSize?: number;
    };
    body: undefined;
    data: ProjectDomain[];
    meta: {
      /** How many there are in all the pages */
      total: number;
      totalPages: number;
    };
  };
  "POST /domains": {
    path: undefined;
    query: undefined;
    body: {
      /** Only the name, like cdn.example.com. It has to be in the Cloudflare account */
      name: string;
    };
    data: ProjectDomain;
    meta: Record<string, never>;
  };
  "DELETE /domains/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: null;
    meta: Record<string, never>;
  };
  "POST /domains/{id}/verify": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: ProjectDomain;
    meta: Record<string, never>;
  };
  "GET /folders": {
    path: undefined;
    query: {
      /** Only the ones that are right inside that folder, or root for the ones that are in none. Without it, all of them */
      parentId?: string;
      /** Any part of the name, with capitals or without them */
      search?: string;
      page?: number;
      pageSize?: number;
    };
    body: undefined;
    data: Folder[];
    meta: {
      /** How many there are in all the pages */
      total: number;
      totalPages: number;
    };
  };
  "POST /folders": {
    path: undefined;
    query: undefined;
    body: {
      /** No other one in the same place can have it, not even with other capitals */
      name: string;
      /** The folder that it goes in. Without it, in none */
      parentId?: string | null;
    };
    data: Folder;
    meta: Record<string, never>;
  };
  "GET /folders/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: Folder;
    meta: Record<string, never>;
  };
  "PATCH /folders/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: {
      /** The one that it had when it was read. If somebody changed it since then, nothing changes and the answer is EDIT_CONFLICT */
      updatedAt: string;
      /** No other one in the same place can have it, not even with other capitals */
      name?: string;
      /** The folder that it goes in now, with everything that it has inside. With null, in none. Without it, it stays where it is */
      parentId?: string | null;
    };
    data: Folder;
    meta: Record<string, never>;
  };
  "DELETE /folders/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: null;
    meta: Record<string, never>;
  };
  "GET /assets": {
    path: undefined;
    query: {
      /** Only the ones that are right in that folder, and not in the ones inside it. With root, the ones that are in none */
      folderId?: string;
      type?: "IMAGE" | "VIDEO";
      status?: "UPLOADING" | "QUEUED" | "PROCESSING" | "READY" | "FAILED";
      access?: "PRIVATE" | "PUBLIC";
      /** The ID of an asset, or any part of its original name, with capitals or without them */
      search?: string;
      /** With true, the ones that are in the trash, and only those. The other filters work the same */
      trashed?: boolean;
      /** With name, from A to Z by the original name, with photo-2 before photo-10. With purgeAt, which is only for the ones in the trash, first the ones that are going to be deleted before. Without it, from the newest to the oldest */
      sort?: "newest" | "name" | "purgeAt";
      /** From that moment on */
      from?: string;
      /** Before that moment */
      to?: string;
      limit?: number;
      /** The nextCursor of the previous page. It only works with the same sort */
      cursor?: string;
    };
    body: undefined;
    data: Asset[];
    meta: {
      /** The last page does not have it */
      nextCursor?: string;
    };
  };
  "POST /assets/access": {
    path: undefined;
    query: undefined;
    body: {
      /** With PUBLIC, anybody who has the address sees them. With PRIVATE, nobody does */
      access: "PRIVATE" | "PUBLIC";
      assetIds: string[];
    };
    data: {
      id: string;
      /** APPLIED if from now on it is like that for everybody. PENDING if it is saved and the files do not know it yet: it is done by itself, and until then they are seen as before. NOT_FOUND if there is no such asset in the project, or if it is in the trash */
      result: Open<"APPLIED" | "PENDING" | "NOT_FOUND">;
    }[];
    meta: Record<string, never>;
  };
  "POST /assets/move": {
    path: undefined;
    query: undefined;
    body: {
      /** Where it goes. With null, in none */
      folderId: string | null;
      assetIds: string[];
    };
    data: {
      id: string;
      /** APPLIED if it is there, also if it already was. NOT_FOUND if there is no such asset in the project, or if it is in the trash */
      result: Open<"APPLIED" | "NOT_FOUND">;
    }[];
    meta: Record<string, never>;
  };
  "POST /assets/trash": {
    path: undefined;
    query: undefined;
    body: {
      assetIds: string[];
    };
    data: {
      id: string;
      /** APPLIED if nobody can see it from now on. PENDING if it is saved and the files do not know it yet: it is done by itself, and until then it is seen as before. NOT_FOUND if there is no such asset in the project */
      result: Open<"APPLIED" | "PENDING" | "NOT_FOUND">;
    }[];
    meta: Record<string, never>;
  };
  "GET /assets/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: AssetDetail;
    meta: Record<string, never>;
  };
  "PATCH /assets/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: {
      /** The one that it had when it was read. If somebody changed it since then, nothing changes and the answer is EDIT_CONFLICT */
      updatedAt: string;
      /** Where it goes. With null, in none */
      folderId: string | null;
    };
    data: Asset;
    meta: Record<string, never>;
  };
  "DELETE /assets/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: {
      asset: Asset;
      /** PENDING if it is saved and the files do not know it yet: it is done by itself. Until then, one that was sent to the trash is seen as before */
      result: Open<"APPLIED" | "PENDING">;
    };
    meta: Record<string, never>;
  };
  "POST /assets/{id}/purge": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: {
      id: string;
      /** APPLIED if nothing of it is left. PENDING if some of its files are still there: they are deleted by themselves, and nobody can see them meanwhile */
      result: Open<"APPLIED" | "PENDING">;
    };
    meta: Record<string, never>;
  };
  "POST /assets/{id}/restore": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: {
      asset: Asset;
      /** PENDING if it is saved and the files do not know it yet: it is done by itself. Until then, one that was sent to the trash is seen as before */
      result: Open<"APPLIED" | "PENDING">;
    };
    meta: Record<string, never>;
  };
  "POST /media-tokens": {
    path: undefined;
    query: undefined;
    body: {
      assetIds: string[];
      /** Which file of each one. Without it, optimized for an image and, for a video, hls or, if it has none, 720p. If there is no such one either, the biggest */
      variant?: string;
      /** Instead of variant, for a list of them: the smallest image of each one that is at least that wide, in pixels. If none is, the biggest one. Of a video, one of its images */
      minWidth?: number;
      /** In how many seconds they stop working. Without it, 5 minutes for an image and an hour for a video */
      expiresIn?: number;
    };
    data: MediaToken[];
    meta: Record<string, never>;
  };
  "POST /media-tokens/revoke": {
    path: undefined;
    query: undefined;
    body: {
      assetId: string;
    };
    data: {
      assetId: string;
      /** APPLIED if none of them works any more. PENDING if it is saved and the files do not know it yet: it is done by itself, and until then they still work */
      result: Open<"APPLIED" | "PENDING">;
    };
    meta: Record<string, never>;
  };
  "GET /image-profiles": {
    path: undefined;
    query: {
      /** With true, only the general ones, which are of the whole platform, and no X-Project-Id */
      platform?: boolean;
      page?: number;
      pageSize?: number;
    };
    body: undefined;
    data: ImageProfile[];
    meta: {
      /** How many there are in all the pages */
      total: number;
      totalPages: number;
    };
  };
  "POST /image-profiles": {
    path: undefined;
    query: undefined;
    body: {
      /** Neither a general one nor another of the project has it */
      slug: string;
      variants: {
        /** Like small. It is in the address of the file */
        name: string;
        width?: number | null;
        height?: number | null;
        crop?: boolean;
        format?: "webp" | "jpeg";
        quality?: number;
        maxBytes?: number | null;
      }[];
    };
    data: ImageProfile;
    meta: Record<string, never>;
  };
  "GET /image-profiles/{slug}": {
    path: {
      slug: string;
    };
    query: {
      /** With true, only the general ones, which are of the whole platform, and no X-Project-Id */
      platform?: boolean;
    };
    body: undefined;
    data: ImageProfile;
    meta: Record<string, never>;
  };
  "GET /image-profiles/{slug}/versions": {
    path: {
      slug: string;
    };
    query: {
      /** With true, only the general ones, which are of the whole platform, and no X-Project-Id */
      platform?: boolean;
      page?: number;
      pageSize?: number;
    };
    body: undefined;
    data: ImageProfile[];
    meta: {
      /** How many there are in all the pages */
      total: number;
      totalPages: number;
    };
  };
  "POST /image-profiles/{slug}/versions": {
    path: {
      slug: string;
    };
    query: {
      /** With true, only the general ones, which are of the whole platform, and no X-Project-Id */
      platform?: boolean;
    };
    body: {
      variants: {
        /** Like small. It is in the address of the file */
        name: string;
        width?: number | null;
        height?: number | null;
        crop?: boolean;
        format?: "webp" | "jpeg";
        quality?: number;
        maxBytes?: number | null;
      }[];
    };
    data: ImageProfile;
    meta: Record<string, never>;
  };
  "GET /video-profiles": {
    path: undefined;
    query: {
      /** With true, only the general ones, which are of the whole platform, and no X-Project-Id */
      platform?: boolean;
      page?: number;
      pageSize?: number;
    };
    body: undefined;
    data: VideoProfile[];
    meta: {
      /** How many there are in all the pages */
      total: number;
      totalPages: number;
    };
  };
  "POST /video-profiles": {
    path: undefined;
    query: undefined;
    body: {
      /** Neither a general one nor another of the project has it */
      slug: string;
      /** The qualities of the HLS list: 480, 720 and 1080. The player goes from one to another by itself. Without any, there is no HLS */
      hls?: number[];
      /** The qualities that have their own MP4: 720, always, and 1080 */
      mp4: number[];
    };
    data: VideoProfile;
    meta: Record<string, never>;
  };
  "GET /video-profiles/{slug}": {
    path: {
      slug: string;
    };
    query: {
      /** With true, only the general ones, which are of the whole platform, and no X-Project-Id */
      platform?: boolean;
    };
    body: undefined;
    data: VideoProfile;
    meta: Record<string, never>;
  };
  "GET /video-profiles/{slug}/versions": {
    path: {
      slug: string;
    };
    query: {
      /** With true, only the general ones, which are of the whole platform, and no X-Project-Id */
      platform?: boolean;
      page?: number;
      pageSize?: number;
    };
    body: undefined;
    data: VideoProfile[];
    meta: {
      /** How many there are in all the pages */
      total: number;
      totalPages: number;
    };
  };
  "POST /video-profiles/{slug}/versions": {
    path: {
      slug: string;
    };
    query: {
      /** With true, only the general ones, which are of the whole platform, and no X-Project-Id */
      platform?: boolean;
    };
    body: {
      /** The qualities of the HLS list: 480, 720 and 1080. The player goes from one to another by itself. Without any, there is no HLS */
      hls?: number[];
      /** The qualities that have their own MP4: 720, always, and 1080 */
      mp4: number[];
    };
    data: VideoProfile;
    meta: Record<string, never>;
  };
  "POST /uploads": {
    path: undefined;
    query: undefined;
    body: {
      /** Only to show it later */
      originalName: string;
      /** What the application says that it is. If it is an image or a video is decided here, and the rest is looked at when it arrives */
      contentType:
        | "image/jpeg"
        | "image/png"
        | "image/webp"
        | "image/avif"
        | "video/mp4"
        | "video/quicktime"
        | "video/webm";
      /** How much it weighs. The limit is the one of effectiveLimits, in the project */
      bytes: number;
      /** Its SHA-256, in hexadecimal. It tells apart two files that weigh the same */
      checksum?: string;
      /** The ID of a folder, or its path, like productos/1234. The path does not work any more when one of its folders gets another name or goes to another place, and the ID does */
      folder?: string;
      /** To create the folders of that path that do not exist. It also needs folders:write. Without it, the answer is a 404 */
      createFolder?: boolean;
      /** If a page is going to send the file, and not the application. The project has to allow it, and from which pages */
      fromBrowser?: boolean;
    };
    data: {
      asset: Asset;
      /** Null if the whole file is already here, and there is nothing to send */
      upload: {
        /** Where the file goes, with the protocol tus. It is a permission by itself: whoever has it can upload this file, and nothing else */
        url: string;
        expiresAt: string;
      } | null;
    };
    meta: Record<string, never>;
  };
  "HEAD /uploads/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: undefined;
    meta: undefined;
  };
  "PATCH /uploads/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: undefined;
    meta: undefined;
  };
  "DELETE /uploads/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: null;
    meta: Record<string, never>;
  };
  "POST /uploads/{id}/complete": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: Asset;
    meta: Record<string, never>;
  };
  "GET /processing/jobs": {
    path: undefined;
    query: {
      status?: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
      /** Only the ones of that asset */
      assetId?: string;
      limit?: number;
      /** The nextCursor of the previous page */
      cursor?: string;
    };
    body: undefined;
    data: Job[];
    meta: {
      /** The last page does not have it */
      nextCursor?: string;
      /** How many jobs of the project wait for their turn, whatever the filters say */
      waiting: number;
      /** Since when the oldest of them waits. Null if none does */
      waitingSince: string | null;
    };
  };
  "GET /processing/jobs/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: Job;
    meta: Record<string, never>;
  };
  "POST /processing/jobs/{id}/retry": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: Job;
    meta: Record<string, never>;
  };
  "GET /webhooks": {
    path: undefined;
    query: {
      page?: number;
      pageSize?: number;
    };
    body: undefined;
    data: Webhook[];
    meta: {
      /** How many there are in all the pages */
      total: number;
      totalPages: number;
    };
  };
  "POST /webhooks": {
    path: undefined;
    query: undefined;
    body: {
      /** Where each event is sent. It starts with https:// and is public */
      url: string;
      /** What it is told about */
      events: WebhookEvent[];
    };
    data: {
      webhook: Webhook;
      /** What the events are signed with, as Standard Webhooks does. It is only in this answer: nobody can see it again */
      secret: string;
    };
    meta: Record<string, never>;
  };
  "GET /webhooks/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: Webhook;
    meta: Record<string, never>;
  };
  "PATCH /webhooks/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: {
      /** The one that it had when it was read. If somebody changed it since then, nothing changes and the answer is EDIT_CONFLICT */
      updatedAt: string;
      /** Where each event is sent. It starts with https:// and is public */
      url?: string;
      /** What it is told about */
      events?: WebhookEvent[];
      /** With false, nothing else is sent */
      enabled?: boolean;
    };
    data: Webhook;
    meta: Record<string, never>;
  };
  "DELETE /webhooks/{id}": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: null;
    meta: Record<string, never>;
  };
  "GET /webhooks/{id}/deliveries": {
    path: {
      id: string;
    };
    query: {
      status?: "PENDING" | "DELIVERED" | "FAILED";
      limit?: number;
      /** The nextCursor of the previous page */
      cursor?: string;
    };
    body: undefined;
    data: WebhookDelivery[];
    meta: {
      /** The last page does not have it */
      nextCursor?: string;
    };
  };
  "POST /webhooks/deliveries/{id}/resend": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: WebhookDelivery;
    meta: Record<string, never>;
  };
  "POST /webhooks/{id}/rotate-secret": {
    path: {
      id: string;
    };
    query: undefined;
    body: undefined;
    data: {
      webhook: Webhook;
      /** What the events are signed with, as Standard Webhooks does. It is only in this answer: nobody can see it again */
      secret: string;
    };
    meta: Record<string, never>;
  };
  "GET /usage/overview": {
    path: undefined;
    query: {
      /** The first day, like 2026-12-01. If it is missing, 29 days before the last one */
      from?: string;
      /** The last day, which is in the answer too. If it is missing, today */
      to?: string;
      /** Only that one, and the totals are its own */
      projectId?: string;
    };
    body: undefined;
    data: Overview;
    meta: Record<string, never>;
  };
  "GET /usage/quotas": {
    path: undefined;
    query: undefined;
    body: undefined;
    data: Quotas;
    meta: Record<string, never>;
  };
  "GET /usage/daily": {
    path: undefined;
    query: {
      /** The first day, like 2026-12-01. If it is missing, 29 days before the last one */
      from?: string;
      /** The last day, which is in the answer too. If it is missing, today */
      to?: string;
    };
    body: undefined;
    data: UsageDay[];
    meta: Record<string, never>;
  };
  "GET /audit-logs": {
    path: undefined;
    query: {
      projectId?: string;
      /** The ID of the user, or of the API key */
      actorId?: string;
      /** Like "user.created" */
      action?: string;
      /** The ID of what was created or changed, like the one of an asset */
      resourceId?: string;
      /** What was done in that request. Together with its createdAt in from, and a millisecond later in to, it is the fastest way to see all of a group */
      requestId?: string;
      /** With request, what was done to many things at once is only one record, with the count and the names of 3 */
      group?: "request";
      /** From that moment on */
      from?: string;
      /** Before that moment */
      to?: string;
      limit?: number;
      /** The nextCursor of the previous page. It only works with the same group */
      cursor?: string;
    };
    body: undefined;
    data: AuditRecord[];
    meta: {
      /** The last page does not have it */
      nextCursor?: string;
    };
  };
  "GET /settings": {
    path: undefined;
    query: undefined;
    body: undefined;
    data: {
      limits: PlatformLimits;
      /** The programs that were alive in the last 3 minutes, each with its version. Null if Redis does not answer */
      services:
        | {
            /** Like "api" or "image-worker" */
            name: string;
            version: string;
            /** It says that it is alive every minute */
            seenAt: string;
          }[]
        | null;
    };
    meta: Record<string, never>;
  };
  "PATCH /settings": {
    path: undefined;
    query: undefined;
    body: {
      /** The most that an image can have, in any project */
      imageMaxBytes?: number;
      /** The most that a video can have, in any project */
      videoMaxBytes?: number;
      /** How long a video can be, in any project */
      videoMaxSeconds?: number;
      /** How much can wait at the same time to be processed */
      tempMaxBytes?: number;
      /** How much of that can be of one project */
      tempProjectPercent?: number;
      /** How many images are processed at once */
      imageConcurrency?: number;
      /** How many requests each API key, or each person, can make in a minute */
      requestsPerKey?: number;
      /** How many requests can arrive in a minute from each address without a credential that works */
      requestsPerIp?: number;
    };
    data: {
      limits: PlatformLimits;
      /** The programs that were alive in the last 3 minutes, each with its version. Null if Redis does not answer */
      services:
        | {
            /** Like "api" or "image-worker" */
            name: string;
            version: string;
            /** It says that it is alive every minute */
            seenAt: string;
          }[]
        | null;
    };
    meta: Record<string, never>;
  };
}
