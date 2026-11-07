export interface DeviceSession {
  readonly session: { readonly token: string };
  readonly user: {
    readonly email: string;
    readonly id: string;
    readonly image?: string | null | undefined;
    readonly name: string;
  };
}

export interface DeviceAccount {
  readonly active: boolean;
  readonly email: string;
  readonly image: string | null;
  readonly name: string;
  readonly token: string;
}

export const deviceAccounts = (
  listed: readonly DeviceSession[],
  active: DeviceSession | null
): readonly DeviceAccount[] => {
  const activeId = active?.user.id;
  const sessions =
    active && !listed.some(({ user }) => user.id === activeId)
      ? [...listed, active]
      : listed;
  return sessions
    .map(({ session, user }) => ({
      active: user.id === activeId,
      email: user.email,
      image: user.image ?? null,
      name: user.name || user.email,
      token: session.token,
    }))
    .sort((a, b) => a.email.localeCompare(b.email));
};

export const hasOtherAccount = (
  listed: readonly DeviceSession[],
  userId: string
) => listed.some(({ user }) => user.id !== userId);

interface AccountSignOut {
  readonly current: () => Promise<DeviceSession | null>;
  readonly listed: () => Promise<readonly DeviceSession[]>;
  readonly revoke: (sessionToken: string) => Promise<unknown>;
  readonly signOutDevice: () => Promise<unknown>;
}

export const signOutAccount = async (calls: AccountSignOut) => {
  const [current, listed] = await Promise.all([
    calls.current(),
    calls.listed().catch(() => null),
  ]);
  await (current &&
  (listed === null || hasOtherAccount(listed, current.user.id))
    ? calls.revoke(current.session.token)
    : calls.signOutDevice());
};
