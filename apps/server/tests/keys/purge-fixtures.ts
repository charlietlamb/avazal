import { Database } from "@avazal/db/client";
import { schema } from "@avazal/db/schema";
import { seedMailAccount, seedOrganization } from "@avazal/testing/fixtures";
import { getTableColumns, getTableName } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { Effect } from "effect";

export const START = new Date("2026-01-01T00:00:00Z");
const CIPHERTEXT = new Uint8Array([1, 2, 3]);

const seedValue = (type: string, fallback: string) => {
  if (type === "bytea") {
    return CIPHERTEXT;
  }
  if (type.includes("timestamp")) {
    return START;
  }
  if (type === "boolean") {
    return false;
  }
  if (type === "integer" || type === "bigint") {
    return 1;
  }
  if (type === "jsonb" || type.endsWith("[]")) {
    return [];
  }
  return fallback;
};

const requiredValues = (table: PgTable, slug: string) =>
  Object.fromEntries(
    Object.entries(getTableColumns(table))
      .filter(([, column]) => column.notNull && !column.hasDefault)
      .map(([prop, column]) => {
        const value = seedValue(
          column.getSQLType(),
          `${slug}_${getTableName(table)}_${prop}`
        );
        return [prop, value];
      })
  );

const TABLES = [
  schema.chatWorkspace,
  schema.chatAccount,
  schema.chatConversation,
  schema.chatMessage,
  schema.chatMember,
  schema.chatUsergroup,
  schema.chatFile,
  schema.chatOrg,
  schema.chatSidebarSection,
  schema.chatSidebarImport,
  schema.chatDraft,
  schema.chatScheduledMetadata,
  schema.chatOperation,
  schema.chatTaskView,
  schema.memberSettings,
  schema.mailThread,
  schema.mailMessage,
  schema.mailMessageBody,
  schema.mailOutbox,
  schema.mailDraft,
  schema.mailComposeDraft,
  schema.contact,
  schema.contactEmail,
  schema.contactInteraction,
  schema.peopleProfile,
  schema.calendarCalendar,
  schema.calendarEvent,
  schema.fileNode,
  schema.agentIdentity,
  schema.agentCredential,
  schema.agentRun,
  schema.agentRunEvent,
];

export const seedPurgeData = (slug: string) =>
  Effect.gen(function* () {
    const owner = yield* seedOrganization(slug);
    const db = yield* Database;
    const mailId = `mail_${slug}`;
    const workspaceId = `workspace_${slug}`;
    const chatId = `chat_${slug}`;
    yield* seedMailAccount({
      id: mailId,
      ...owner,
      email: `${slug}@example.test`,
    });
    const ids = {
      mail_threads: `thread_${slug}`,
      mail_messages: `message_${slug}`,
      contacts: `contact_${slug}`,
      calendar_calendars: `calendar_${slug}`,
      agent_runs: `run_${slug}`,
      agent_credentials: `credential_${slug}`,
    };
    const overrides: Record<string, Record<string, unknown>> = {
      chat_workspaces: {
        id: workspaceId,
        provider: "slack",
        status: "disconnected",
      },
      chat_accounts: { id: chatId, status: "revoked" },
      chat_conversations: { id: `conversation_${slug}`, kind: "channel" },
      chat_messages: { kind: "message" },
      chat_members: { kind: "person" },
      chat_files: { mode: "hosted" },
      chat_sidebar_sections: { type: "standard" },
      mail_outbox: { source: "compose", status: "cancelled" },
      mail_drafts: { statusTag: "Ready" },
      contact_interactions: { kind: "Met" },
      calendar_calendars: { timeZone: "UTC" },
      calendar_events: {
        kind: "default",
        status: "confirmed",
        availability: "busy",
        timeKind: "Timed",
        startsAt: START,
        endsAt: new Date(START.getTime() + 1000),
      },
      file_nodes: { kind: "folder" },
      agent_identities: { audience: "owner" },
      agent_credentials: { harness: "fake", status: "ok" },
      agent_runs: { harness: "fake", state: "done" },
    };
    yield* Effect.promise(async () => {
      for (const table of TABLES) {
        const name = getTableName(table);
        const columns = getTableColumns(table);
        const shared: Record<string, unknown> = {
          organizationId: owner.organizationId,
          userId: owner.userId,
          ownerUserId: owner.userId,
          requesterUserId: owner.userId,
          workspaceId,
          accountId: name.startsWith("chat_") ? chatId : mailId,
          conversationId: `conversation_${slug}`,
          threadId: ids.mail_threads,
          messageId: ids.mail_messages,
          contactId: ids.contacts,
          calendarId: ids.calendar_calendars,
          runId: ids.agent_runs,
        };
        const id = ids[name as keyof typeof ids];
        const row = {
          ...requiredValues(table, slug),
          ...(id === undefined ? {} : { id }),
          ...Object.fromEntries(
            Object.entries(shared).filter(([key]) => key in columns)
          ),
          ...overrides[name],
        };
        await db
          .insert(table)
          .values({ ...row, organizationId: owner.organizationId });
      }
    });
    return { ...owner, mailId, workspaceId };
  });
