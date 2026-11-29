import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailClassification,
  mailThread,
  schedulingPreferences,
  user,
} from "@avazal/db/schema";
import { latestInbound } from "@avazal/mail/domain/replies/reply";
import { MailThreads } from "@avazal/mail/repositories/sealing/sealed-tables";
import type { StoredTimeZones } from "@avazal/scheduling/preferences";
import { type AiSettings, type LiveSend, Tab } from "@avazal/schema/mail/ai";
import {
  type MailAccountId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import type { HeldReason } from "@avazal/schema/mail/sending/outbox";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import { and, eq } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { isFromOwner } from "../../domain/facts/stored-facts";
import {
  knownContactThreads,
  type StoredMessage,
  threadMessages,
} from "../facts/message-facts";
import { decodeLiveSend, heldSend, liveSend } from "../outbox/live-send";
import { readSettings } from "../settings/member-settings";
import { draftForThread, type StoredDraft } from "./draft-rows";

type Db = typeof Database.Service;

export interface ContextMessage extends StoredMessage {
  readonly fromOwner: boolean;
}

export interface DraftContext {
  readonly accountId: MailAccountId;
  readonly contactThreads: number;
  readonly draft: StoredDraft | undefined;
  readonly held: HeldReason | null;
  readonly latestInboundTab: Tab | null;
  readonly messages: readonly ContextMessage[];
  readonly organizationId: string;
  readonly owner: { readonly email: string; readonly name: string };
  readonly providerThreadId: string;
  readonly sending: LiveSend | undefined;
  readonly settings: AiSettings;
  readonly subject: string;
  readonly threadId: string;
  readonly timeZones: StoredTimeZones;
  readonly userId: string;
}

export type ThreadScope =
  | { readonly accountId: string; readonly threadId: string }
  | { readonly userId: string; readonly threadId: string }
  | { readonly organizationId: string; readonly threadId: string };

const ownerFilter = (scope: ThreadScope) => {
  if ("accountId" in scope) {
    return eq(mailThread.accountId, scope.accountId);
  }
  if ("userId" in scope) {
    return eq(mailAccount.userId, scope.userId);
  }
  return eq(mailThread.organizationId, scope.organizationId);
};

const scopeFilter = (scope: ThreadScope) =>
  and(eq(mailThread.id, scope.threadId), ownerFilter(scope));

const decodeTab = Schema.decodeUnknownSync(Tab);

const latestTab = (db: Db, messageId: string) =>
  db
    .select({ tab: mailClassification.tab })
    .from(mailClassification)
    .where(eq(mailClassification.messageId, messageId));

const threadRow = (db: Db, scope: ThreadScope) =>
  db
    .select({
      accountId: mailThread.accountId,
      organizationId: mailThread.organizationId,
      providerThreadId: mailThread.providerThreadId,
      subject: mailThread.subject,
      userId: mailAccount.userId,
      ownerEmail: mailAccount.email,
      ownerName: user.name,
      savedTimeZone: schedulingPreferences.timeZone,
      signedInTimeZone: user.timeZone,
    })
    .from(mailThread)
    .innerJoin(mailAccount, eq(mailAccount.id, mailThread.accountId))
    .innerJoin(user, eq(user.id, mailAccount.userId))
    .leftJoin(
      schedulingPreferences,
      eq(schedulingPreferences.userId, mailAccount.userId)
    )
    .where(scopeFilter(scope));

type ThreadRow = Awaited<ReturnType<typeof threadRow>>[number];
type OpenedThread = Omit<ThreadRow, "subject"> & { readonly subject: string };

export type DraftCard = Pick<
  DraftContext,
  "accountId" | "draft" | "held" | "owner" | "sending"
>;

export const contextMessages = (
  stored: readonly StoredMessage[]
): readonly ContextMessage[] =>
  stored.map((message) => ({ ...message, fromOwner: isFromOwner(message) }));

const ownerOf = (thread: OpenedThread) => ({
  email: (thread.ownerEmail ?? "").toLowerCase(),
  name: thread.ownerName,
});

const openThread = (db: Db, sealed: SealedTablesShape, scope: ThreadScope) =>
  Effect.promise(() => threadRow(db, scope)).pipe(
    Effect.flatMap((rows) => sealed.open(MailThreads, rows)),
    Effect.map(([thread]) => thread)
  );

const sendState = (db: Db, sealed: SealedTablesShape, draft: StoredDraft) =>
  Effect.all(
    {
      sending: Effect.promise(() => liveSend(db, "draft", draft.id)).pipe(
        Effect.map(([row]) => (row ? decodeLiveSend(row) : undefined))
      ),
      held: heldSend(db, sealed, "draft", draft.id),
    },
    { concurrency: "unbounded" }
  );

export const draftCard = (
  db: Db,
  sealed: SealedTablesShape,
  scope: ThreadScope
): Effect.Effect<DraftCard | undefined> =>
  Effect.gen(function* () {
    const draft = yield* draftForThread(db, sealed, scope.threadId);
    if (draft === undefined) {
      return;
    }
    const thread = yield* openThread(db, sealed, scope);
    if (thread === undefined) {
      return;
    }
    return {
      accountId: toMailAccountId(thread.accountId),
      owner: ownerOf(thread),
      draft,
      ...(yield* sendState(db, sealed, draft)),
    };
  });

const loadContext = (
  db: Db,
  sealed: SealedTablesShape,
  scope: ThreadScope,
  thread: OpenedThread,
  stored: readonly StoredMessage[]
): Effect.Effect<DraftContext> =>
  Effect.gen(function* () {
    const messages = contextMessages(stored);
    const inbound = latestInbound(messages);
    const [draft, settings] = yield* Effect.all(
      [
        draftForThread(db, sealed, scope.threadId),
        readSettings(db, sealed, {
          organizationId: thread.organizationId,
          userId: thread.userId,
        }),
      ],
      { concurrency: "unbounded" }
    );
    return {
      accountId: toMailAccountId(thread.accountId),
      organizationId: thread.organizationId,
      userId: thread.userId,
      threadId: scope.threadId,
      providerThreadId: thread.providerThreadId,
      subject: thread.subject,
      timeZones: {
        saved: thread.savedTimeZone,
        signedIn: thread.signedInTimeZone,
      },
      owner: ownerOf(thread),
      settings,
      messages,
      latestInboundTab: inbound
        ? yield* Effect.promise(() => latestTab(db, inbound.id)).pipe(
            Effect.map(([row]) => (row ? decodeTab(row.tab) : null))
          )
        : null,
      contactThreads: inbound
        ? yield* knownContactThreads(
            db,
            sealed,
            {
              accountId: thread.accountId,
              organizationId: thread.organizationId,
            },
            parseAddress(inbound.fromAddress).email
          )
        : 0,
      draft,
      ...(draft
        ? yield* sendState(db, sealed, draft)
        : { sending: undefined, held: null }),
    };
  });

export const draftContext = (
  db: Db,
  sealed: SealedTablesShape,
  scope: ThreadScope
): Effect.Effect<DraftContext | undefined> =>
  Effect.gen(function* () {
    const thread = yield* openThread(db, sealed, scope);
    if (thread === undefined) {
      return;
    }
    const messages = yield* threadMessages(db, sealed, scope.threadId);
    return yield* loadContext(db, sealed, scope, thread, messages);
  });
