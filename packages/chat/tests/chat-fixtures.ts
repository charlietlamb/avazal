import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import type { ConversationFields } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { Effect, Layer } from "effect";
import type { ChatChange, IncomingMessage } from "../src/domain/changes";
import {
  ChatAccounts,
  ChatAccountsLive,
} from "../src/repositories/accounts/chat-accounts";
import { ChatLookupsLive } from "../src/repositories/chat-lookups";
import { ChatPreferencesStoreLive } from "../src/repositories/chat-preferences";
import { ChatReadsLive } from "../src/repositories/chat-reads";
import { ChatStore, ChatStoreLive } from "../src/repositories/chat-store";
import { ChatDirectoryLive } from "../src/repositories/members/chat-directory";
import { ChatDraftsLive } from "../src/repositories/messages/chat-drafts";

export const ChatTestLive = Layer.mergeAll(
  ChatStoreLive,
  ChatAccountsLive,
  ChatDirectoryLive,
  ChatDraftsLive,
  ChatLookupsLive,
  ChatPreferencesStoreLive,
  ChatReadsLive
).pipe(
  Layer.provideMerge(WorkspaceCryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

export const x = (value: string) => ExternalId.make(value);
export const ME = x("U0ME");
export const MAYA = x("U0MAYA");

const text = (value: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: value }] }],
});

export const message = (
  id: string,
  content: RichText | string,
  extra: Partial<IncomingMessage> = {}
): IncomingMessage => ({
  id: x(id),
  sentAt: new Date(Number(id) * 1000),
  author: { _tag: "Member", memberId: MAYA },
  kind: "message",
  system: null,
  content: typeof content === "string" ? text(content) : content,
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  fileIds: [],
  ...extra,
});

export const upsert = (
  incoming: IncomingMessage,
  conversationId: ExternalId
): ChatChange => ({
  _tag: "MessageUpserted",
  conversationId,
  message: incoming,
});

export const conversation = (
  externalId: ExternalId,
  fields: Partial<ConversationFields> = {}
): ChatChange => ({
  _tag: "ConversationUpserted",
  conversation: {
    externalId,
    kind: "channel",
    name: externalId.toLowerCase(),
    topic: null,
    purpose: null,
    dmMemberId: null,
    shared: "none",
    archived: false,
    readOnly: false,
    postingRestricted: false,
    threadsRestricted: false,
    tabs: [],
    huddle: null,
    ...fields,
  },
});

export const person = (id: string, displayName: string): ChatChange => ({
  _tag: "MemberUpserted",
  member: {
    externalId: x(id),
    orgExternalId: null,
    kind: "person",
    name: id.toLowerCase(),
    displayName,
    title: null,
    email: null,
    avatarUrl: null,
    avatarImages: [],
    timeZone: null,
    pronouns: null,
    fields: [],
    status: null,
    deleted: false,
    guest: false,
    admin: false,
  },
});

export const joined = (conversationId: ExternalId): ChatChange => ({
  _tag: "MembershipSet",
  conversationId,
  memberId: ME,
  state: "joined",
  at: new Date(0),
});

export const setUpWorkspace = (slug: string, name = slug) =>
  Effect.flatMap(seedOrganization(slug), (owner) =>
    connectWorkspace(owner, slug, name)
  );

export const connectWorkspace = (
  owner: Effect.Effect.Success<ReturnType<typeof seedOrganization>>,
  slug: string,
  name = slug
) =>
  Effect.gen(function* () {
    const accounts = yield* ChatAccounts;
    const workspaceId = yield* accounts.upsertWorkspace({
      organizationId: owner.organizationId,
      provider: "sandbox",
      externalId: x(`T0${slug}`),
      name,
      domain: null,
      iconUrl: null,
      ownAppId: null,
      plan: null,
      status: "live",
    });
    const accountId = yield* accounts.upsertAccount({
      workspaceId,
      organizationId: owner.organizationId,
      userId: owner.userId,
      authAccountId: null,
      memberExternalId: ME,
      scope: null,
    });
    const store = yield* ChatStore;
    const apply = (changes: readonly ChatChange[]) =>
      store.apply(workspaceId, changes);
    return { owner, workspaceId, accountId, apply };
  });
