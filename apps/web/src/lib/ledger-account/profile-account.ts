import type { AccountPort } from "@/ledger/api/contract/account";
import { authClient } from "@/lib/auth/auth-client";
import { AuthRequestError, unwrap } from "@/lib/auth/auth-result";
import { toAuthSession } from "@/lib/ledger-account/to-auth-session";

type ProfileAccount = Pick<
  AccountPort,
  | "currentSession"
  | "renameUser"
  | "revokeOtherSessions"
  | "revokeSession"
  | "sessions"
>;

export const profileAccount: ProfileAccount = {
  currentSession: async () => {
    const current = await unwrap(authClient.getSession());
    if (current === null) {
      throw new AuthRequestError("Not signed in", 401);
    }
    return {
      session: toAuthSession(current.session),
      user: {
        id: current.user.id,
        name: current.user.name,
        email: current.user.email,
        image: current.user.image ?? null,
      },
    };
  },
  renameUser: (name) => unwrap(authClient.updateUser({ name })),
  revokeOtherSessions: () => unwrap(authClient.revokeOtherSessions()),
  revokeSession: (token) => unwrap(authClient.revokeSession({ token })),
  sessions: async () =>
    (await unwrap(authClient.listSessions())).map(toAuthSession),
};
