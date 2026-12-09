import type {
  MailAccountId,
  MailAccountStatus,
} from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer } from "effect";
import type { AccountSignal } from "../../domain/account";
import { makeMailAccountLifecycle } from "./mail-account-lifecycle";
import { makeMailAccountPermissions } from "./mail-account-permissions";
import { makeMailAccountTokens } from "./mail-account-tokens";

interface NewMailbox {
  readonly authAccountId: string | null;
  readonly email: string | null;
  readonly id: MailAccountId;
  readonly now: Date;
  readonly organizationId: string;
  readonly provider: string;
  readonly scope?: string | null;
  readonly userId: string;
}

export interface TokenSubject {
  readonly accountId: MailAccountId;
  readonly providerAccountId: string;
  readonly providerId: string;
  readonly status: MailAccountStatus;
  readonly tokenFailingSince: Date | null;
  readonly tokenFailures: number;
  readonly userId: string;
}

interface SendingMailbox {
  readonly createdAt: Date;
  readonly email: string;
  readonly id: MailAccountId;
  readonly organizationId: string;
  readonly provider: string;
  readonly scope: string | null;
  readonly userId: string;
}

interface MailboxScope {
  readonly organizationId: string;
  readonly userId?: string;
}

export interface MailAccountsShape {
  readonly applySignal: (
    accountId: MailAccountId,
    signal: AccountSignal,
    now: Date
  ) => Effect.Effect<MailAccountStatus | undefined>;
  readonly beginDisconnect: (
    accountId: MailAccountId,
    now: Date
  ) => Effect.Effect<boolean>;
  readonly clearTokenFailures: (
    accountId: MailAccountId
  ) => Effect.Effect<void>;
  readonly create: (
    mailbox: NewMailbox
  ) => Effect.Effect<MailAccountId | undefined>;
  readonly findByAuthAccount: (
    authAccountId: string
  ) => Effect.Effect<
    | { readonly id: MailAccountId; readonly status: MailAccountStatus }
    | undefined
  >;
  readonly pendingPermission: (
    userId: string,
    since: Date
  ) => Effect.Effect<MailAccountId | undefined>;
  readonly recordGrant: (
    accountId: MailAccountId,
    scope: string | null
  ) => Effect.Effect<void>;
  readonly recordTokenFailure: (
    accountId: MailAccountId,
    now: Date
  ) => Effect.Effect<{ readonly failures: number; readonly since: Date }>;
  readonly remove: (accountId: MailAccountId, now: Date) => Effect.Effect<void>;
  readonly requestPermission: (
    owner: Session,
    accountId: MailAccountId | undefined,
    now: Date
  ) => Effect.Effect<boolean>;
  readonly sendingMailboxes: (
    scope?: MailboxScope
  ) => Effect.Effect<readonly SendingMailbox[]>;
  readonly status: (
    accountId: MailAccountId
  ) => Effect.Effect<MailAccountStatus | undefined>;
  readonly tokenSubject: (
    accountId: MailAccountId
  ) => Effect.Effect<TokenSubject | undefined>;
}

export class MailAccounts extends Context.Tag("@avazal/mail/MailAccounts")<
  MailAccounts,
  MailAccountsShape
>() {}

export const MailAccountsLive = Layer.effect(
  MailAccounts,
  Effect.gen(function* () {
    return MailAccounts.of({
      ...(yield* makeMailAccountLifecycle),
      ...(yield* makeMailAccountPermissions),
      ...(yield* makeMailAccountTokens),
    });
  })
);
