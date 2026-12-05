import type { ApiKey } from "@/ledger/api/contract/access";
import { found, type Handlers, nextId } from "@/ledger/api/mock/handler";

const DAY = 86_400_000;

const randomSecret = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) =>
    byte.toString(36).padStart(2, "0")
  ).join("");

export const settingsHandlers = {
  "workspace.get": (store) => store.workspace,
  "workspace.update": (store, patch) => {
    store.workspace = { ...store.workspace, ...patch };
    return store.workspace;
  },
  "invites.list": (store) => ({ items: store.invites }),
  "invites.cancel": (store, { id }) => {
    const invite = found(
      "invites.cancel",
      store.invites.find((candidate) => candidate.id === id),
      id
    );
    store.invites = store.invites.filter((candidate) => candidate !== invite);
    return invite;
  },
  "members.invite": (store, { email, role }) => {
    const invite = { id: nextId("inv"), email, role };
    store.invites = [...store.invites, invite];
    return invite;
  },
  "members.update": (store, { id, role }) => {
    const member = found(
      "members.update",
      store.members.find((candidate) => candidate.personId === id),
      id
    );
    const updated = { ...member, role };
    store.members = store.members.map((candidate) =>
      candidate === member ? updated : candidate
    );
    return updated;
  },
  "keys.list": (store) => ({ items: store.keys }),
  "keys.create": (store, { name, access, expiresInDays }) => {
    const secret = `avk_live_${randomSecret()}`;
    const key: ApiKey = {
      id: nextId("key"),
      name,
      access,
      prefix: secret.slice(0, 13),
      createdAt: new Date().toISOString(),
      expiresAt:
        expiresInDays === null
          ? undefined
          : new Date(Date.now() + expiresInDays * DAY).toISOString(),
    };
    store.keys = [...store.keys, key];
    return { key, secret };
  },
  "keys.revoke": (store, { id }) => {
    const key = found(
      "keys.revoke",
      store.keys.find((candidate) => candidate.id === id),
      id
    );
    store.keys = store.keys.filter((candidate) => candidate.id !== id);
    return key;
  },
  "apps.list": (store) => ({ items: store.apps }),
  "usage.get": (store) => store.usage,
} satisfies Partial<Handlers>;
