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
