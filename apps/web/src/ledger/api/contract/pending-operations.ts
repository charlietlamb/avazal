import type {
  AuthSession,
  AuthStatus,
  CurrentSession,
  Passkey,
} from "@/ledger/api/contract/auth";
import type { Identities } from "@/ledger/api/contract/person";
import type { None } from "@/ledger/api/contract/server-operations";
import type {
  Invite,
  Member,
  Role,
  Usage,
  Workspace,
} from "@/ledger/api/contract/workspace";

interface Items<T> {
  readonly items: readonly T[];
}

export const TIME_RANGES = ["today", "week", "month"] as const;

export type TimeRange = (typeof TIME_RANGES)[number];

interface Op<Input, Output> {
  readonly input: Input;
  readonly output: Output;
}

interface ById {
  readonly id: string;
}

export interface PendingOperations {
  "auth.getSession": Op<None, CurrentSession>;
  "auth.listSessions": Op<None, readonly AuthSession[]>;
  "auth.passkey.addPasskey": Op<{ readonly name?: string }, Passkey>;
  "auth.passkey.deletePasskey": Op<ById, AuthStatus>;
  "auth.passkey.listUserPasskeys": Op<None, readonly Passkey[]>;
  "auth.revokeOtherSessions": Op<None, AuthStatus>;
  "auth.revokeSession": Op<{ readonly token: string }, AuthStatus>;
  "auth.updateUser": Op<{ readonly name: string }, AuthStatus>;
  "identities.dismiss": Op<ById, Identities>;
  "identities.link": Op<
    { readonly accountKey: string; readonly personId: string },
    Identities
  >;
  "identities.list": Op<None, Identities>;
  "invites.cancel": Op<ById, Invite>;
  "invites.list": Op<None, Items<Invite>>;
  "members.invite": Op<{ readonly email: string; readonly role: Role }, Invite>;
  "members.update": Op<{ readonly id: string; readonly role: Role }, Member>;
  "usage.get": Op<None, Usage>;
  "workspace.get": Op<None, Workspace>;
  "workspace.update": Op<Partial<Omit<Workspace, "id">>, Workspace>;
}

export type PendingInput<Name extends keyof PendingOperations> =
  PendingOperations[Name]["input"];
