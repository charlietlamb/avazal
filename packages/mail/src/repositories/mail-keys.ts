import { Keyring } from "@avazal/crypto/keyring";
import { mailScope, orgScope } from "@avazal/crypto/scope";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { Effect } from "effect";

export interface AccountKeys {
  readonly of: (accountId: string) => ScopeKeys;
}

export interface MailKeyring {
  readonly account: (accountId: string) => Effect.Effect<ScopeKeys>;
  readonly accounts: (
    accountIds: Iterable<string>
  ) => Effect.Effect<AccountKeys>;
  readonly organization: (organizationId: string) => Effect.Effect<ScopeKeys>;
}

const keysOf = (loaded: ReadonlyMap<string, ScopeKeys>): AccountKeys => ({
  of: (accountId) => {
    const keys = loaded.get(accountId);
    if (keys === undefined) {
      throw new Error(`keys for mail account ${accountId} were not loaded`);
    }
    return keys;
  },
});

export const mailKeyring: Effect.Effect<MailKeyring, never, Keyring> =
  Effect.map(Keyring, (keyring) => {
    const account = (accountId: string) =>
      keyring.forScope(mailScope(accountId)).pipe(Effect.orDie);
    return {
      account,
      accounts: (accountIds) =>
        Effect.forEach(
          new Set(accountIds),
          (accountId) =>
            Effect.map(
              account(accountId),
              (keys) => [accountId, keys] as const
            ),
          { concurrency: "unbounded" }
        ).pipe(Effect.map((entries) => keysOf(new Map(entries)))),
      organization: (organizationId) =>
        keyring.forScope(orgScope(organizationId)).pipe(Effect.orDie),
    };
  });

export const openRows = <Row extends { readonly accountId: string }, A>(
  keyring: MailKeyring,
  rows: readonly Row[],
  open: (keys: ScopeKeys, row: Row) => A
): Effect.Effect<A[]> =>
  Effect.map(keyring.accounts(rows.map((row) => row.accountId)), (keys) =>
    rows.map((row) => open(keys.of(row.accountId), row))
  );
