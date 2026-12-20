import {
  defineRequestState,
  getCurrentAuthContext,
} from "@better-auth/core/context";
import type { DBAdapter } from "@better-auth/core/db/adapter";
import { APIError } from "better-auth/api";

const GMAIL = "gmail";
const TOKEN_PATHS = new Set([
  "/get-access-token",
  "/refresh-token",
  "/account-info",
]);

const privateCredentialField = {
  type: "string",
  required: false,
  input: false,
  returned: false,
} as const;

export const gmailCredentialFields = {
  gmailCredentialVersion: privateCredentialField,
  gmailGrantGeneration: privateCredentialField,
} as const;

interface Snapshot {
  readonly gmailCredentialVersion: string | null | undefined;
  readonly id: string;
  readonly providerId: string;
}

const readVersions = defineRequestState(() => new Map<string, Snapshot>());
const isTokenRoute = async () =>
  TOKEN_PATHS.has(
    (await getCurrentAuthContext().catch(() => undefined))?.path ?? ""
  );

const staleAccount = () =>
  new APIError("CONFLICT", { message: "Gmail connection changed" });

export const guardGmailRefreshWrites = (adapter: DBAdapter): DBAdapter => ({
  ...adapter,
  async findMany<T>(query: Parameters<DBAdapter["findMany"]>[0]) {
    const rows = await adapter.findMany<T & Snapshot>(query);
    if (query.model === "account" && (await isTokenRoute())) {
      const versions = await readVersions.get();
      for (const { id, providerId, gmailCredentialVersion } of rows) {
        if (!versions.has(id)) {
          versions.set(id, { id, providerId, gmailCredentialVersion });
        }
      }
    }
    return rows;
  },
  async update<T>(query: Parameters<DBAdapter["update"]>[0]) {
    if (query.model !== "account" || !(await isTokenRoute())) {
      return adapter.update<T>(query);
    }
    const id = query.where.find(({ field }) => field === "id")?.value;
    const snapshot =
      typeof id === "string" ? (await readVersions.get()).get(id) : undefined;
    if (!snapshot) {
      throw staleAccount();
    }
    if (snapshot.providerId !== GMAIL) {
      return adapter.update<T>(query);
    }
    const updated = await adapter.update<T>({
      ...query,
      where: [
        ...query.where,
        { field: "providerId", value: GMAIL },
        {
          field: "gmailCredentialVersion",
          value: snapshot.gmailCredentialVersion ?? null,
        },
      ],
      update: {
        ...query.update,
        gmailCredentialVersion: crypto.randomUUID(),
      },
    });
    if (!updated) {
      throw staleAccount();
    }
    return updated;
  },
});
