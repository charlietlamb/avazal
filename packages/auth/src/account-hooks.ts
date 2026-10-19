import { Context } from "effect";

export interface LinkedAccount {
  readonly accountId: string;
  readonly id: string;
  readonly idToken?: string | null | undefined;
  readonly providerId: string;
  readonly userId: string;
}

export interface AccountHooksShape {
  readonly onLinked: (account: LinkedAccount) => Promise<void>;
  readonly onUnlinking: (account: LinkedAccount) => Promise<void>;
  readonly onUpdated: (account: LinkedAccount) => Promise<void>;
}

export class AccountHooks extends Context.Tag("@avazal/auth/AccountHooks")<
  AccountHooks,
  AccountHooksShape
>() {}
