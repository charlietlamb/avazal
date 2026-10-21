import type { Database } from "@avazal/db/client";
import {
  aiSettings,
  mailAccount,
  mailClassification,
  mailThread,
  schedulingPreferences,
  user,
} from "@avazal/db/schema";
import { type MailAccountId, toMailAccountId } from "@avazal/mail/account";
import { latestInbound } from "@avazal/mail/reply";
import type { StoredTimeZones } from "@avazal/scheduling/preferences";
import type { AiSettings, LiveSend, StoredTab } from "@avazal/schema/mail-ai";
import { parseAddress } from "@avazal/schema/recipient";
import { and, eq } from "drizzle-orm";
import { isFromOwner } from "../domain/stored-facts";
import { draftForThread, type StoredDraft } from "./draft-rows";
import { liveSend } from "./live-send";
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

export const draftContext = async (
  db: Db,
  scope: ThreadScope
): Promise<DraftContext | undefined> => {
  const [thread] = await db
    .select({
      accountId: mailThread.accountId,
      organizationId: mailThread.organizationId,
      providerThreadId: mailThread.providerThreadId,
      subject: mailThread.subject,
      userId: mailAccount.userId,
      ownerEmail: mailAccount.email,
      ownerName: user.name,
      draftsEnabled: aiSettings.draftsEnabled,
      instructions: aiSettings.instructions,
      savedTimeZone: schedulingPreferences.timeZone,
      signedInTimeZone: user.timeZone,
    })
    .from(mailThread)
    .innerJoin(mailAccount, eq(mailAccount.id, mailThread.accountId))
    .innerJoin(user, eq(user.id, mailAccount.userId))
    .leftJoin(aiSettings, eq(aiSettings.userId, mailAccount.userId))
    .leftJoin(
      schedulingPreferences,
      eq(schedulingPreferences.userId, mailAccount.userId)
    )
    .where(scopeFilter(scope));
  if (!thread) {
    return;
  }
  const messages = (await threadMessages(db, scope.threadId)).map(
    (message) => ({
      ...message,
      fromOwner: isFromOwner(message),
    })
  );
  const inbound = latestInbound(messages);
  const draft = await draftForThread(db, scope.threadId);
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
    settings: {
      draftsEnabled: thread.draftsEnabled ?? false,
      instructions: thread.instructions ?? "",
    },
    messages,
    latestInboundTab: inbound ? await latestTab(db, inbound.id) : null,
    contactThreads: inbound
      ? await knownContactThreads(
          db,
          thread.accountId,
          parseAddress(inbound.fromAddress).email
        )
      : 0,
    draft,
    sending: draft ? await liveSend(db, "draft", draft.id) : undefined,
  };
};
