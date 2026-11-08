import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { account, chatAccount, chatWorkspace, member } from "@avazal/db/schema";
import {
  type OrganizationRole,
  parseOrganizationRole,
} from "@avazal/schema/access/org-permissions";
import type { ImportMode, WorkspaceStatus } from "@avazal/schema/chat/chat";
import {
  ChatAccountId,
  type ChatProviderId,
  ChatWorkspaceId,
  type ExternalId,
  toAccountId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import { and, eq, inArray } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option } from "effect";
import {
  accountSourcesOf,
  workspaceSourcesOf,
} from "../../domain/status-moves";
import { ChatWorkspaces } from "../sealing/sealed-tables";

export interface WorkspaceInput {
  readonly domain: string | null;
  readonly externalId: ExternalId;
  readonly iconUrl: string | null;
  readonly importMode?: ImportMode;
  readonly name: string;
  readonly organizationId: string;
  readonly ownAppId: ExternalId | null;
  readonly plan: "free" | "paid" | null;
  readonly provider: ChatProviderId;
  readonly status: WorkspaceStatus;
}

export interface AccountInput {
  readonly authAccountId: string | null;
  readonly memberExternalId: ExternalId;
  readonly organizationId: string;
  readonly scope: string | null;
  readonly userId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export interface AuthLink {
  readonly accountId: string;
  readonly providerId: string;
}

export interface ChatAccountsShape {
  readonly authLinkOf: (
    accountId: ChatAccountId
  ) => Effect.Effect<Option.Option<AuthLink>>;
  readonly byAuthAccount: (
    authAccountId: string
  ) => Effect.Effect<Option.Option<ChatAccountId>>;
  readonly ensureWorkspace: (
    input: WorkspaceInput
  ) => Effect.Effect<ChatWorkspaceId>;
  readonly organizationRole: (
    userId: string,
    organizationId: string
  ) => Effect.Effect<OrganizationRole>;
  readonly providerOf: (
    accountId: ChatAccountId
  ) => Effect.Effect<Option.Option<ChatProviderId>>;
  readonly requireReconnect: (accountId: ChatAccountId) => Effect.Effect<void>;
  readonly upsertAccount: (input: AccountInput) => Effect.Effect<ChatAccountId>;
  readonly upsertWorkspace: (
    input: WorkspaceInput
  ) => Effect.Effect<ChatWorkspaceId>;
}

export class ChatAccounts extends Context.Tag("@avazal/chat/ChatAccounts")<
  ChatAccounts,
  ChatAccountsShape
>() {}

export const ChatAccountsLive = Layer.effect(
  ChatAccounts,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const existingWorkspace = (input: WorkspaceInput) =>
      Effect.promise(() =>
        db
          .select({ id: chatWorkspace.id })
          .from(chatWorkspace)
          .where(
            and(
              eq(chatWorkspace.organizationId, input.organizationId),
              eq(chatWorkspace.provider, input.provider),
              eq(chatWorkspace.externalId, input.externalId)
            )
          )
      ).pipe(
        Effect.map(([row]) =>
          Option.map(Option.fromNullable(row), (found) =>
            toWorkspaceId(found.id)
          )
        )
      );

    const moveWorkspace = (id: ChatWorkspaceId, to: WorkspaceStatus) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        yield* Effect.promise(() =>
          db
            .update(chatWorkspace)
            .set({ status: to, statusReason: null, updatedAt: now })
            .where(
              and(
                eq(chatWorkspace.id, id),
                inArray(chatWorkspace.status, workspaceSourcesOf(to))
              )
            )
        );
      }).pipe(
        Effect.withSpan("ChatAccounts.moveWorkspace"),
        Effect.annotateLogs({ workspaceId: id, to })
      );

    const writeWorkspace = (
      input: WorkspaceInput,
      existing: Option.Option<ChatWorkspaceId>
    ) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const id = Option.isSome(existing)
          ? existing.value
          : yield* makeBrandedId(ChatWorkspaceId, "chws");
        const [columns] = yield* sealed.seal(ChatWorkspaces, [
          {
            id,
            name: input.name,
            domain: input.domain,
            iconUrl: input.iconUrl,
            plan: input.plan,
            ownAppId: input.ownAppId,
            updatedAt: now,
          },
        ]);
        if (columns === undefined) {
          return Option.none<ChatWorkspaceId>();
        }
        if (Option.isSome(existing)) {
          const [updated] = yield* Effect.promise(() =>
            db
              .update(chatWorkspace)
              .set(columns)
              .where(eq(chatWorkspace.id, id))
              .returning({ id: chatWorkspace.id })
          );
          if (updated === undefined) {
            return Option.none<ChatWorkspaceId>();
          }
          yield* moveWorkspace(id, input.status);
          return Option.some(id);
        }
        const [inserted] = yield* Effect.promise(() =>
          db
            .insert(chatWorkspace)
            .values({
              organizationId: input.organizationId,
              provider: input.provider,
              externalId: input.externalId,
              createdAt: now,
              status: input.status,
              ...(input.importMode === undefined
                ? {}
                : { importMode: input.importMode }),
              ...columns,
            })
            .onConflictDoNothing()
            .returning({ id: chatWorkspace.id })
        );
        return inserted === undefined
          ? Option.none<ChatWorkspaceId>()
          : Option.some(id);
      });

    const attemptWorkspace = (input: WorkspaceInput) =>
      existingWorkspace(input).pipe(
        Effect.flatMap((existing) => writeWorkspace(input, existing))
      );

    const upsertWorkspace = (input: WorkspaceInput) =>
      attemptWorkspace(input).pipe(
        Effect.flatMap(
          Option.match({
            onSome: (id) => Effect.succeed(Option.some(id)),
            onNone: () => attemptWorkspace(input),
          })
        ),
        Effect.flatMap(
          Option.match({
            onSome: Effect.succeed,
            onNone: () => Effect.dieMessage("workspace upsert raced twice"),
          })
        ),
        Effect.withSpan("ChatAccounts.upsertWorkspace"),
        Effect.annotateLogs({ provider: input.provider })
      );

    const upsertAccount = (input: AccountInput) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const id = yield* makeBrandedId(ChatAccountId, "chac");
        const columns = {
          authAccountId: input.authAccountId,
          memberExternalId: input.memberExternalId,
          scope: input.scope,
          status: "active" as const,
          updatedAt: now,
        };
        const [row] = yield* Effect.promise(() =>
          db
            .insert(chatAccount)
            .values({
              id,
              organizationId: input.organizationId,
              workspaceId: input.workspaceId,
              userId: input.userId,
              createdAt: now,
              ...columns,
            })
            .onConflictDoUpdate({
              target: [chatAccount.workspaceId, chatAccount.userId],
              set: columns,
            })
            .returning({ id: chatAccount.id })
        );
        return toAccountId(row?.id);
      }).pipe(
        Effect.withSpan("ChatAccounts.upsertAccount"),
        Effect.annotateLogs({ workspaceId: input.workspaceId })
      );

    const ensureWorkspace = (input: WorkspaceInput) =>
      existingWorkspace(input).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => upsertWorkspace(input),
            onSome: (id) => Effect.as(moveWorkspace(id, input.status), id),
          })
        ),
        Effect.withSpan("ChatAccounts.ensureWorkspace")
      );

    const organizationRole = (userId: string, organizationId: string) =>
      Effect.promise(() =>
        db
          .select({ role: member.role })
          .from(member)
          .where(
            and(
              eq(member.userId, userId),
              eq(member.organizationId, organizationId)
            )
          )
          .limit(1)
      ).pipe(
        Effect.map(([row]) => parseOrganizationRole(row?.role ?? "member")),
        Effect.withSpan("ChatAccounts.organizationRole"),
        Effect.annotateLogs({ organizationId })
      );

    const byAuthAccount = (authAccountId: string) =>
      Effect.promise(() =>
        db
          .select({ id: chatAccount.id })
          .from(chatAccount)
          .where(eq(chatAccount.authAccountId, authAccountId))
      ).pipe(
        Effect.map(([row]) =>
          Option.map(Option.fromNullable(row), (found) => toAccountId(found.id))
        ),
        Effect.withSpan("ChatAccounts.byAuthAccount")
      );

    const providerOf = (accountId: ChatAccountId) =>
      Effect.promise(() =>
        db
          .select({ provider: chatWorkspace.provider })
          .from(chatAccount)
          .innerJoin(
            chatWorkspace,
            eq(chatWorkspace.id, chatAccount.workspaceId)
          )
          .where(eq(chatAccount.id, accountId))
      ).pipe(
        Effect.map(([row]) =>
          Option.map(Option.fromNullable(row), (found) => found.provider)
        ),
        Effect.withSpan("ChatAccounts.providerOf")
      );

    const authLinkOf = (accountId: ChatAccountId) =>
      Effect.promise(() =>
        db
          .select({
            accountId: account.accountId,
            providerId: account.providerId,
          })
          .from(chatAccount)
          .innerJoin(account, eq(account.id, chatAccount.authAccountId))
          .where(eq(chatAccount.id, accountId))
      ).pipe(
        Effect.map(([row]) => Option.fromNullable(row)),
        Effect.withSpan("ChatAccounts.authLinkOf")
      );

    const requireReconnect = (accountId: ChatAccountId) =>
      Effect.gen(function* () {
        const now = new Date(yield* Clock.currentTimeMillis);
        const paused = yield* Effect.promise(() =>
          db
            .update(chatAccount)
            .set({ status: "reauth", updatedAt: now })
            .where(
              and(
                eq(chatAccount.id, accountId),
                inArray(chatAccount.status, accountSourcesOf("reauth"))
              )
            )
            .returning({ id: chatAccount.id })
        );
        if (paused.length > 0) {
          yield* Effect.logWarning("chat account needs reconnecting");
        }
      }).pipe(
        Effect.withSpan("ChatAccounts.requireReconnect"),
        Effect.annotateLogs({ accountId })
      );

    return ChatAccounts.of({
      authLinkOf,
      upsertWorkspace,
      organizationRole,
      upsertAccount,
      ensureWorkspace,
      byAuthAccount,
      providerOf,
      requireReconnect,
    });
  })
);
