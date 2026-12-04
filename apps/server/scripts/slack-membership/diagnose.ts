import { AuthLive } from "@avazal/auth";
import { AccountHooks } from "@avazal/auth/account-hooks";
import { AuthConfigLive } from "@avazal/auth/config";
import { ConnectionsLive } from "@avazal/auth/connections/connections";
import {
  MemberAccounts,
  MemberLifecycleLive,
} from "@avazal/auth/membership/member-lifecycle";
import { OrganizationBrand } from "@avazal/auth/organizations/organization-brand";
import { OrganizationDeletion } from "@avazal/auth/organizations/organization-deletion";
import { BillingOff } from "@avazal/billing/ports/billing";
import {
  ChatPreferencesStore,
  ChatPreferencesStoreLive,
} from "@avazal/chat/repositories/chat-preferences";
import {
  ChatSidebarStore,
  ChatSidebarStoreLive,
} from "@avazal/chat/repositories/sidebar/chat-sidebar-store";
import {
  ChatTokens,
  ChatTokensLive,
} from "@avazal/chat-sync/services/connections/chat-tokens";
import { DatabaseLive } from "@avazal/db/client";
import { WorkspaceCryptoLive } from "@avazal/db/keys/workspace-crypto-live";
import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { EmailLive } from "@avazal/email";
import { EmailConfigLive } from "@avazal/email/config";
import { ChatAccountId } from "@avazal/schema/chat/ids";
import { BunRuntime } from "@effect/platform-bun";
import { Console, Effect, Layer, Option, Schema } from "effect";
import {
  channelLine,
  churn,
  isJoinedRow,
  namesById,
  type Sources,
  targetIds,
  unreadExternalRows,
} from "./report";
import { slackReads } from "./slack-reads";
import {
  otherAccounts,
  storedAccount,
  storedMemberships,
  storedSections,
} from "./stored";

const [accountArg, ...nameArgs] = process.argv.slice(2);

const print = (label: string, value: unknown) =>
  Console.log(`${label} ${JSON.stringify(value)}`);

const program = Effect.gen(function* () {
  if (accountArg === undefined) {
    return yield* Effect.dieMessage(
      "usage: bun run chat:membership-diagnostic <chat account id> [channel names]"
    );
  }
  const accountId = Schema.decodeUnknownSync(ChatAccountId)(accountArg);
  const account = yield* storedAccount(accountId);
  if (account === undefined) {
    return yield* Effect.dieMessage(`no chat account ${accountId}`);
  }
  const owner = {
    userId: account.userId,
    organizationId: account.organizationId,
  };
  const preferences = yield* (yield* ChatPreferencesStore).get(owner);
  const snapshot = yield* (yield* ChatSidebarStore).snapshot(accountId);
  const slack = yield* slackReads(
    yield* (yield* ChatTokens).accessToken(accountId)
  );
  const self = yield* slack.self;
  const sources: Sources = {
    memberOf: yield* slack.memberOf,
    directory: yield* slack.directory,
    stored: yield* storedMemberships(account),
    snapshot: Option.getOrNull(snapshot),
  };
  const ids = namesById(sources);
  const { joinedNotListed, listedNotJoined } = churn(sources);
  yield* print("account", {
    status: account.status,
    importMode: account.importMode,
    tokenSelfMatchesAccount: self === account.memberExternalId,
    otherAccounts: yield* otherAccounts(account),
  });
  yield* print("avazal sidebar", {
    show: preferences.sidebarShow,
    hideMuted: preferences.hideMuted,
    sections: yield* storedSections(account),
  });
  yield* print("slack sidebar snapshot", {
    stored: sources.snapshot !== null,
    lastUpdated: sources.snapshot?.lastUpdated ?? null,
    snapshotMember: sources.snapshot?.memberId === account.memberExternalId,
    sections: sources.snapshot?.sections.map((section) => ({
      type: section.type,
      name: section.name,
      count: section.conversationIds.length,
    })),
  });
  yield* print("totals", {
    usersConversations: sources.memberOf.length,
    usersConversationsExternal: sources.memberOf.filter((c) => c.is_ext_shared)
      .length,
    storedJoined: sources.stored.filter(isJoinedRow).length,
    storedLeft: sources.stored.filter((row) => row.leftAt !== null).length,
    unreadExternalRows: unreadExternalRows(sources).map((row) => ({
      name: ids.get(row.externalId) ?? row.externalId,
      unread: row.unread,
    })),
    joinedNotListed: joinedNotListed.map((id) => ids.get(id) ?? id),
    listedNotJoined: listedNotJoined.map((id) => ids.get(id) ?? id),
  });
  const targets = targetIds(sources, nameArgs);
  yield* print("names not found in Slack listings", targets.missingNames);
  for (const id of targets.ids) {
    yield* print(
      "channel",
      channelLine({
        id,
        info: yield* slack.info(id),
        roster: yield* slack.rosterHas(id, self),
        sources,
      })
    );
  }
});

const ignoreHooks = Layer.succeed(AccountHooks, {
  onLinked: async () => undefined,
  onUpdated: async () => undefined,
  onUnlinking: async () => undefined,
});

const AuthPartsLive = Layer.mergeAll(
  AuthConfigLive,
  EmailConfigLive,
  ignoreHooks,
  BillingOff,
  Layer.succeed(OrganizationDeletion, { beforeDelete: async () => undefined }),
  Layer.succeed(OrganizationBrand, { lookup: () => Effect.succeedNone }),
  MemberLifecycleLive.pipe(
    Layer.provide(
      Layer.succeed(MemberAccounts, { deactivate: () => Effect.void })
    )
  )
);

const DiagnosticLive = Layer.mergeAll(
  ChatTokensLive,
  ChatPreferencesStoreLive,
  ChatSidebarStoreLive
).pipe(
  Layer.provideMerge(ConnectionsLive),
  Layer.provideMerge(
    AuthLive.pipe(Layer.provide(EmailLive), Layer.provide(AuthPartsLive))
  ),
  Layer.provideMerge(WorkspaceCryptoLive),
  Layer.provideMerge(DatabaseLive.pipe(Layer.provide(DatabaseConfigLive)))
);

BunRuntime.runMain(program.pipe(Effect.provide(DiagnosticLive)));
