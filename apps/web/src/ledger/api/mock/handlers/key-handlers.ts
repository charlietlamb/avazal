import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import { DAY_MS } from "@/ledger/api/mock/clock";
import { found, type HandlersOf, nextId } from "@/ledger/api/mock/handler";

const randomSecret = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) =>
    byte.toString(36).padStart(2, "0")
  ).join("");

export const keyHandlers = {
  "keys.list": (store) => ({ items: store.keys }),
  "keys.create": (store, { name, scopes, expiresInDays }) => {
    const secret = `avl_${randomSecret()}`;
    const createdAt = Date.now();
    const key = {
      id: nextId("key"),
      name,
      prefix: secret.slice(0, 12),
      scopes,
      createdAt: new Date(createdAt).toISOString(),
      expiresAt:
        expiresInDays === undefined
          ? undefined
          : new Date(createdAt + expiresInDays * DAY_MS).toISOString(),
    };
    store.keys = [key, ...store.keys];
    return { key, secret };
  },
  "keys.revoke": (store, { id }) => {
    const key = found(
      "keys.revoke",
      store.keys.find((candidate) => candidate.id === id),
      id
    );
    store.keys = store.keys.filter((candidate) => candidate !== key);
    return key;
  },
  "apps.list": (store) => ({ items: store.apps }),
} satisfies Partial<HandlersOf<DashboardOperations>>;
