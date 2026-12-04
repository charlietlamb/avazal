import type { Organization } from "@/api/contract/auth";
import { found, type Handlers, nextId } from "@/api/mock/handler";

const DONE = { status: true } as const;

export const authHandlers = {
  "auth.getSession": (store) => ({
    user: store.auth.user,
    session: store.auth.sessions[0],
  }),
  "auth.signIn.social": (_store, { callbackURL }) => ({
    url: callbackURL,
    redirect: true,
  }),
  "auth.signIn.magicLink": () => DONE,
  "auth.signOut": () => ({ success: true }),
  "auth.updateUser": (store, { name }) => {
    store.auth.user = { ...store.auth.user, name };
    store.viewer = {
      ...store.viewer,
      person: { ...store.viewer.person, name },
    };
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
  "auth.organization.create": (store, { name, slug }) => {
    const organization: Organization = {
      id: nextId("org"),
      name,
      slug,
      logo: null,
    };
    store.auth.joinable = [...store.auth.joinable, organization];
    return organization;
  },
  "auth.organization.getInvitation": (store, { id }) =>
    found(
      "auth.organization.getInvitation",
      store.auth.invitations.find((invitation) => invitation.id === id),
      id
    ),
  "auth.organization.listUserInvitations": (store) =>
    store.auth.invitations.filter(
      (invitation) => invitation.status === "pending"
    ),
  "auth.organization.acceptInvitation": (store, { invitationId }) => {
    const invitation = {
      ...found(
        "auth.organization.acceptInvitation",
        store.auth.invitations.find(
          (candidate) => candidate.id === invitationId
        ),
        invitationId
      ),
      status: "accepted",
    } as const;
    store.auth.invitations = store.auth.invitations.map((candidate) =>
      candidate.id === invitationId ? invitation : candidate
    );
    return { invitation };
  },
  "workspaces.joinable": (store) => ({ items: store.auth.joinable }),
  "workspaces.join": (store, { id }) =>
    found(
      "workspaces.join",
      store.auth.joinable.find((organization) => organization.id === id),
      id
    ),
} satisfies Partial<Handlers>;
