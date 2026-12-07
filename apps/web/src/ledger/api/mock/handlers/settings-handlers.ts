import { found, type Handlers, nextId } from "@/ledger/api/mock/handler";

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
  "usage.get": (store) => store.usage,
} satisfies Partial<Handlers>;
