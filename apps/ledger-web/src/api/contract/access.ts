export const ACCESS_AREAS = [
  "events",
  "people",
  "triggers",
  "settings",
] as const;

export type AccessArea = (typeof ACCESS_AREAS)[number];

export const ACCESS_LEVELS = ["none", "read", "write"] as const;

export type AccessLevel = (typeof ACCESS_LEVELS)[number];

export type Access = Readonly<Record<AccessArea, AccessLevel>>;

export interface ApiKey {
  readonly access: Access;
  readonly createdAt: string;
  readonly expiresAt?: string;
  readonly id: string;
  readonly lastUsedAt?: string;
  readonly name: string;
  readonly prefix: string;
}

export interface ConnectedApp {
  readonly access: Access;
  readonly id: string;
  readonly kind: "claude" | "cursor";
  readonly lastUsedAt?: string;
  readonly name: string;
}

export interface CreateKeyInput {
  readonly access: Access;
  readonly expiresInDays: number | null;
  readonly name: string;
}

export interface CreatedKey {
  readonly key: ApiKey;
  readonly secret: string;
}
