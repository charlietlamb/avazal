import type { SealedTablesShape } from "@avazal/crypto/sealed-tables";
import type { SealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import type { Database } from "@avazal/db/client";
import {
  mailAccount,
  mailClassification,
  mailThread,
  schedulingPreferences,
  user,
} from "@avazal/db/schema";
import { type MailAccountId, toMailAccountId } from "@avazal/mail/account";
import { latestInbound } from "@avazal/mail/reply";
import { MailThreads } from "@avazal/mail/sealed-tables";
import type { StoredTimeZones } from "@avazal/scheduling/preferences";
import type { AiSettings, LiveSend, StoredTab } from "@avazal/schema/mail-ai";
import type { HeldReason } from "@avazal/schema/outbox";
import { parseAddress } from "@avazal/schema/recipient";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { isFromOwner } from "../domain/stored-facts";
import { draftForThread, type StoredDraft } from "./draft-rows";
import { heldSend, liveSend } from "./live-send";
import { readSettings } from "./member-settings";
import {
  knownContactThreads,
  type StoredMessage,
  threadMessages,
} from "./message-facts";

type Db = typeof Database.Service;

export interface ContextMessage extends StoredMessage {
  readonly fromOwner: boolean;
}

export interface DraftContext {
  readonly accountId: MailAccountId;
  readonly contactThreads: number;
  readonly draft: StoredDraft | undefined;
  readonly held: HeldReason | null;
  readonly latestInboundTab: StoredTab | null;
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

const latestTab = (db: Db, messageId: string) =>
  db
    .select({ tab: mailClassification.tab })
    .from(mailClassification)
    .where(eq(mailClassification.messageId, messageId))
    .then(([row]) => (row?.tab ?? null) as StoredTab | null);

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

const loadContext = async (
  db: Db,
  sealed: SealedTablesAsync,
  scope: ThreadScope,
  thread: Omit<ThreadRow, "subject"> & { readonly subject: string },
  stored: readonly StoredMessage[]
): Promise<DraftContext> => {
  const messages = stored.map((message) => ({
    ...message,
    fromOwner: isFromOwner(message),
  }));
  const inbound = latestInbound(messages);
  const [draft, settings] = await Promise.all([
    draftForThread(db, sealed, scope.threadId),
    readSettings(db, sealed, {
      organizationId: thread.organizationId,
      userId: thread.userId,
    }),
  ]);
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
    owner: {
      email: (thread.ownerEmail ?? "").toLowerCase(),
      name: thread.ownerName,
    },
    settings,
    messages,
    latestInboundTab: inbound ? await latestTab(db, inbound.id) : null,
    contactThreads: inbound
      ? await knownContactThreads(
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
    sending: draft ? await liveSend(db, "draft", draft.id) : undefined,
    held: draft ? await heldSend(db, sealed, "draft", draft.id) : null,
  };
};

export const draftContext = (
  db: Db,
  sealed: SealedTablesShape,
  sealedAsync: SealedTablesAsync,
  scope: ThreadScope
): Effect.Effect<DraftContext | undefined> =>
  Effect.gen(function* () {
    const [thread] = yield* Effect.promise(() => threadRow(db, scope)).pipe(
      Effect.flatMap((rows) => sealed.open(MailThreads, rows))
    );
    if (thread === undefined) {
      return;
    }
    const messages = yield* threadMessages(db, sealed, scope.threadId);
    return yield* Effect.promise(() =>
      loadContext(db, sealedAsync, scope, thread, messages)
    );
  });
