import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { Database } from "@avazal/db/client";
import { chatWorkspace, mailAccount } from "@avazal/db/schema";
import { LAUNCH_TRACKER_MESSAGES } from "@avazal/fixtures/chat-board-surfaces";
import { CUSTOMER_REQUEST_MESSAGES } from "@avazal/fixtures/customer-requests";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { and, eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { messageChange } from "../chat/board-changes";
import {
  sandboxChatWorkspaces,
  sandboxMailboxes,
} from "../sandbox-connections";
import { upsertIdentity } from "../test-org";
import { seedAgents } from "./agents";
import { seedCalendar } from "./calendar";
import { seedContacts } from "./contacts";
import type { DemoContext } from "./context";
import { seedFiles } from "./files";
import { seedSavedLater } from "./saved-later";
import { seedSlackImport } from "./slack-import";
import { seedWork } from "./work";

const demoContext = Effect.gen(function* () {
  const now = new Date(yield* Clock.currentTimeMillis);
  const db = yield* Database;
  const owner = yield* upsertIdentity(now);
  const [mail] = yield* Effect.promise(() =>
    db
      .select({ id: mailAccount.id })
      .from(mailAccount)
      .where(
        and(
          sandboxMailboxes(owner.organizationId),
          eq(mailAccount.userId, owner.userId)
        )
      )
  );
  const [chat] = yield* Effect.promise(() =>
    db
      .select({ id: chatWorkspace.id })
      .from(chatWorkspace)
      .where(sandboxChatWorkspaces(owner.organizationId))
  );
  if (mail === undefined || chat === undefined) {
    return yield* Effect.dieMessage(
      "the demo seed runs after the demo mail and demo chat seeds"
    );
  }
  return {
    owner,
    now,
    mailAccountId: mail.id as MailAccountId,
    chatWorkspaceId: chat.id as ChatWorkspaceId,
  } satisfies DemoContext;
});

const seedLaunchMessages = (context: DemoContext) =>
  Effect.flatMap(ChatStore, (store) =>
    store.apply(context.chatWorkspaceId, [
      ...LAUNCH_TRACKER_MESSAGES.messages.map((message) =>
        messageChange(LAUNCH_TRACKER_MESSAGES.conversationId, message)
      ),
      ...CUSTOMER_REQUEST_MESSAGES.map(({ conversationId, note }) =>
        messageChange(conversationId, note)
      ),
    ])
  );

export const seedDemo = Effect.gen(function* () {
  const context = yield* demoContext;
  yield* seedLaunchMessages(context);
  yield* seedSlackImport(context);
  yield* seedSavedLater(context);
  yield* seedWork(context);
  yield* seedCalendar(context);
  yield* seedContacts(context);
  yield* seedAgents(context);
  yield* seedFiles(context);
  return context;
}).pipe(Effect.withSpan("DemoSeed.seedDemo"));
