import type { AuthSession, CurrentSession } from "@/ledger/api/contract/auth";
import type { Invite, Role, Workspace } from "@/ledger/api/contract/workspace";

export interface JoinDomain {
  readonly canManage: boolean;
  readonly domain: string | null;
  readonly enabled: boolean;
}

interface InviteInput {
  readonly email: string;
  readonly role: Role;
}

interface RoleChange {
  readonly personId: string;
  readonly role: Role;
}

export interface AccountPort {
  readonly cancelInvitation: (id: string) => Promise<unknown>;
  readonly changeRole: (change: RoleChange) => Promise<unknown>;
  readonly createWorkspace: (name: string) => Promise<unknown>;
  readonly currentSession: () => Promise<CurrentSession>;
  readonly invitations: () => Promise<readonly Invite[]>;
  readonly inviteMember: (input: InviteInput) => Promise<unknown>;
  readonly joinDomain: () => Promise<JoinDomain>;
  readonly listWorkspaces: () => Promise<
    readonly Pick<Workspace, "id" | "logo" | "name">[]
  >;
  readonly renameUser: (name: string) => Promise<unknown>;
  readonly renameWorkspace: (name: string) => Promise<unknown>;
  readonly revokeOtherSessions: () => Promise<unknown>;
  readonly revokeSession: (token: string) => Promise<unknown>;
  readonly sessions: () => Promise<readonly AuthSession[]>;
  readonly setJoinByDomain: (enabled: boolean) => Promise<unknown>;
  readonly switchWorkspace: (id: string) => Promise<unknown>;
}
