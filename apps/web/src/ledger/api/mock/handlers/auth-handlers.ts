import { type Handlers, nextId } from "@/ledger/api/mock/handler";

const DONE = { status: true } as const;

export const authHandlers = {
  "auth.getSession": (store) => ({
    user: store.auth.user,
    session: store.auth.sessions[0],
  }),
  "auth.updateUser": (store, { name }) => {
    store.auth.user = { ...store.auth.user, name };
    store.members = store.members.map((member) =>
      member.personId === store.viewer.person.id ? { ...member, name } : member
    );
    return DONE;
  },
  "auth.listSessions": (store) => store.auth.sessions,
  "auth.revokeSession": (store, { token }) => {
    store.auth.sessions = store.auth.sessions.filter(
      (session) => session.token !== token
    );
    return DONE;
  },
  "auth.revokeOtherSessions": (store) => {
    store.auth.sessions = store.auth.sessions.slice(0, 1);
    return DONE;
  },
  "auth.passkey.listUserPasskeys": (store) => store.auth.passkeys,
  "auth.passkey.addPasskey": (store, { name }) => {
    const passkey = {
      id: nextId("pk"),
      name: name ?? "Passkey",
      createdAt: new Date().toISOString(),
      deviceType: "multiDevice",
      backedUp: true,
    } as const;
    store.auth.passkeys = [...store.auth.passkeys, passkey];
    return passkey;
  },
  "auth.passkey.deletePasskey": (store, { id }) => {
    store.auth.passkeys = store.auth.passkeys.filter(
      (passkey) => passkey.id !== id
    );
    return DONE;
  },
} satisfies Partial<Handlers>;
