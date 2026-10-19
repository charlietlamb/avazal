import type { ConnectFailure } from "@avazal/schema/errors";
import { Context, Data } from "effect";

export interface LinkedAccount {
  readonly accountId: string;
  readonly id: string;
  readonly idToken?: string | null | undefined;
  readonly providerId: string;
  readonly scope?: string | null | undefined;
  readonly userId: string;
}

export type ResolveOrganization = () => Promise<string | undefined>;

export class LinkRejected extends Data.TaggedError("LinkRejected")<{
  readonly code: ConnectFailure;
}> {
  override get message() {
    return `gmail link rejected: ${this.code}`;
  }
}

export interface AccountHooksShape {
  readonly onLinked: (
    account: LinkedAccount,
    organization: ResolveOrganization
  ) => Promise<void>;
  readonly onUnlinking: (account: LinkedAccount) => Promise<void>;
  readonly onUpdated: (
    account: LinkedAccount,
    organization: ResolveOrganization
  ) => Promise<void>;
}

export class AccountHooks extends Context.Tag("@avazal/auth/AccountHooks")<
  AccountHooks,
  AccountHooksShape
>() {}
