import type {
  ConnectCommand,
  ConnectInvites,
  ConnectResult,
} from "@avazal/schema/chat-connect";
import type {
  FeaturedWorkflow,
  FeaturedWorkflowCommand,
} from "@avazal/schema/chat-featured-workflows";
import type { ChatProviderId, ExternalId } from "@avazal/schema/chat-ids";
import type { ChatFile } from "@avazal/schema/chat-message";
import type { ProfilePhotoRequest } from "@avazal/schema/chat-profile-photo";
import type { RichText } from "@avazal/schema/chat-rich-text";
import type { SearchHas } from "@avazal/schema/chat-search-api";
import type {
  Bookmark,
  BookmarkPatch,
  BookmarkRequest,
} from "@avazal/schema/chat-surfaces";
import type {
  UsergroupCommand,
  UsergroupWriteResult,
} from "@avazal/schema/chat-usergroups";
import type { TaskCommentThread } from "@avazal/schema/task-comments";
import type {
  ListView,
  Task,
  TaskCapabilities,
  TaskCreate,
  TaskField,
  TaskValueUpdate,
} from "@avazal/schema/tasks";
import {
  Context,
  Effect,
  type Option,
  type Redacted,
  type Stream,
} from "effect";
import type { ChatChange, FileSource } from "../domain/changes";
import {
  type ChatProviderError,
  type ChatWriteError,
  type InvalidSignature,
  ProviderUnavailable,
} from "../domain/errors";

export interface ChangePage {
  readonly changes: readonly ChatChange[];
  readonly next: Option.Option<string>;
}

export interface WorkspaceDescription {
  readonly domain: string | null;
  readonly externalId: ExternalId;
  readonly iconUrl: string | null;
  readonly memberId: ExternalId;
  readonly name: string;
  readonly ownAppId: ExternalId | null;
  readonly scope: string;
}

export interface HistoryRequest {
  readonly before?: ExternalId;
  readonly limit: number;
}

export interface SendRequest {
  readonly broadcast: boolean;
  readonly content: RichText;
  readonly fileIds: readonly ExternalId[];
  readonly threadRootId?: ExternalId;
}

export interface SentMessage {
  readonly changes: readonly ChatChange[];
  readonly messageId: ExternalId;
}

export interface ScheduleRequest extends SendRequest {
  readonly sendAt: Date;
}

export interface ScheduledSend {
  readonly content: RichText;
  readonly conversationId: ExternalId;
  readonly id: ExternalId;
  readonly sendAt: Date;
  readonly threadRootId: ExternalId | null;
}

export interface UploadRequest {
  readonly bytes: Uint8Array;
  readonly mimeType: string;
  readonly name: string;
  readonly snippetType?: string;
  readonly title?: string;
}

export interface AppActionRequest {
  readonly actionId: string;
  readonly actorMemberId: ExternalId;
  readonly blockId: string | null;
  readonly conversationId: ExternalId;
  readonly messageId: ExternalId;
  readonly payload: unknown;
  readonly value: string | null;
  readonly workspaceExternalId: ExternalId;
}

export interface ChannelPage extends ChangePage {
  readonly memberCounts: ReadonlyMap<string, number>;
}

export interface CreateConversationRequest {
  readonly name: string;
  readonly private: boolean;
  readonly purpose?: string;
}

export interface ConversationPatch {
  readonly name?: string;
  readonly purpose?: string;
  readonly topic?: string;
}

export type ConversationLifecycle =
  | "join"
  | "leave"
  | "archive"
  | "unarchive"
  | "close";

export interface ProfilePatch {
  readonly displayName?: string;
  readonly name?: string;
  readonly pronouns?: string;
  readonly title?: string;
}

export interface ProviderSearchQuery {
  readonly after: Date | null;
  readonly before: Date | null;
  readonly conversationId: ExternalId | null;
  readonly count: number;
  readonly fromMemberId: ExternalId | null;
  readonly has: SearchHas | null;
  readonly text: string;
}

export interface SearchMatch {
  readonly authorId: ExternalId | null;
  readonly content: RichText;
  readonly conversationId: ExternalId;
  readonly messageId: ExternalId;
  readonly sentAt: Date;
  readonly threadRootId: ExternalId | null;
}

export interface SearchMatches {
  readonly matches: readonly SearchMatch[];
  readonly total: number;
}

export interface MessageCursor {
  readonly at: Date;
  readonly messageId: ExternalId;
}

export interface RecentRequest {
  readonly before: MessageCursor | null;
  readonly count: number;
  readonly excluding: readonly ExternalId[];
  readonly page: number;
  readonly within: readonly ExternalId[];
}

export interface RecentMatch {
  readonly conversationId: ExternalId;
  readonly messageId: ExternalId;
  readonly sentAt: Date;
}

export interface RecentPage {
  readonly changes: readonly ChatChange[];
  readonly matches: readonly RecentMatch[];
  readonly pages: number;
}

export interface MemberStatusRequest {
  readonly emoji: string | null;
  readonly expiresAt: Date | null;
  readonly text: string;
}

export type FileVariant = "thumb" | "full";

export interface StoredFile {
  readonly file: ChatFile;
  readonly source: FileSource;
}

export interface FileBody {
  readonly bytes: Stream.Stream<Uint8Array, ChatProviderError>;
  readonly contentLength: number | null;
  readonly contentRange: string | null;
  readonly contentType: string | null;
}

export interface IngestRequest {
  readonly headers: Readonly<Record<string, string>>;
  readonly rawBody: string;
}

export interface DecodedDelivery {
  readonly challenge?: string;
  readonly changes: readonly ChatChange[];
  readonly deliveryId: string;
  readonly followUps: readonly ChatFollowUp[];
  readonly workspaceExternalId: ExternalId;
}

export type ChatFollowUp =
  | {
      readonly _tag: "FetchReplies";
      readonly conversationId: ExternalId;
      readonly rootId: ExternalId;
    }
  | { readonly _tag: "FetchConversation"; readonly conversationId: ExternalId }
  | {
      readonly _tag: "FetchFile";
      readonly fileId: ExternalId;
      readonly editorId?: ExternalId;
    }
  | { readonly _tag: "FetchUsergroups" }
  | { readonly _tag: "RefreshTeam" }
  | {
      readonly _tag: "ReconcileConversation";
      readonly conversationId: ExternalId;
    }
  | { readonly _tag: "ReconcileAll" }
  | {
      readonly _tag: "RevokeMembers";
      readonly memberIds: readonly ExternalId[];
    }
  | { readonly _tag: "Uninstalled" };

export interface ChatLinkTarget {
  readonly conversationId?: ExternalId;
  readonly huddle?: true;
  readonly messageId?: ExternalId;
  readonly workspaceExternalId: ExternalId;
}

export interface ChatLink {
  readonly appUrl: string;
  readonly webUrl: string;
}

export interface CanvasContent {
  readonly editedAt: Date | null;
  readonly editedBy: ExternalId | null;
  readonly html: string;
  readonly title: string;
}

export interface TaskContent {
  readonly capabilities: TaskCapabilities;
  readonly defaultView: string | null;
  readonly fields: readonly TaskField[];
  readonly tasks: readonly Task[];
  readonly title: string;
  readonly views: readonly ListView[];
}

export interface TaskThread {
  readonly changes: readonly ChatChange[];
  readonly conversationId: ExternalId;
  readonly more: boolean;
  readonly rootId: ExternalId;
}

type Read<A> = Effect.Effect<A, ChatProviderError>;
type Write<A> = Effect.Effect<A, ChatWriteError>;

export interface ChatSession {
  readonly addBookmark: (
    conversationId: ExternalId,
    request: BookmarkRequest
  ) => Write<Bookmark>;
  readonly bookmarks: (
    conversationId: ExternalId
  ) => Write<readonly Bookmark[]>;
  readonly canvas: (fileId: ExternalId) => Write<CanvasContent>;
  readonly commentOnTask?: (
    thread: TaskThread,
    content: RichText
  ) => Write<SentMessage>;
  readonly conversationInfo: (conversationId: ExternalId) => Read<ChangePage>;
  readonly conversationMembers: (
    conversationId: ExternalId
  ) => Read<ChangePage>;
  readonly createConversation: (
    request: CreateConversationRequest
  ) => Write<ChangePage>;
  readonly createTask: (fileId: ExternalId, create: TaskCreate) => Write<Task>;
  readonly edit: (
    conversationId: ExternalId,
    messageId: ExternalId,
    content: RichText
  ) => Write<readonly ChatChange[]>;
  readonly editBookmark: (
    conversationId: ExternalId,
    bookmarkId: ExternalId,
    patch: BookmarkPatch
  ) => Write<Bookmark>;
  readonly featuredWorkflows?: (
    conversationId: ExternalId
  ) => Write<readonly FeaturedWorkflow[]>;
  readonly fileInfo: (fileId: ExternalId) => Read<ChangePage>;
  readonly fileStream: (
    fileId: ExternalId,
    variant: FileVariant,
    options: {
      readonly mimeType?: string;
      readonly range?: string;
      readonly source?: FileSource;
    }
  ) => Write<FileBody>;
  readonly history: (
    conversationId: ExternalId,
    request: HistoryRequest
  ) => Read<ChangePage>;
  readonly invite: (
    conversationId: ExternalId,
    memberIds: readonly ExternalId[]
  ) => Write<void>;
  readonly kick: (
    conversationId: ExternalId,
    memberId: ExternalId
  ) => Write<void>;
  readonly lifecycle: (
    conversationId: ExternalId,
    action: ConversationLifecycle
  ) => Write<readonly ChatChange[]>;
  readonly listChannels: (cursor: Option.Option<string>) => Read<ChannelPage>;
  readonly listConversations: (
    cursor: Option.Option<string>
  ) => Read<ChangePage>;
  readonly listEmoji: () => Read<ChangePage>;
  readonly listMembers: (cursor: Option.Option<string>) => Read<ChangePage>;
  readonly listUsergroups: () => Read<ChangePage>;
  readonly markRead: (
    conversationId: ExternalId,
    messageId: ExternalId
  ) => Write<void>;
  readonly memberInfo: (memberId: ExternalId) => Read<ChangePage>;
  readonly mutateFeaturedWorkflows?: (
    conversationId: ExternalId,
    command: FeaturedWorkflowCommand
  ) => Write<void>;
  readonly mutateUsergroup?: (
    command: UsergroupCommand
  ) => Write<UsergroupWriteResult>;
  readonly openDm: (memberIds: readonly ExternalId[]) => Write<ChangePage>;
  readonly permalink: (
    conversationId: ExternalId,
    messageId: ExternalId
  ) => Read<string>;
  readonly pin: (
    conversationId: ExternalId,
    messageId: ExternalId
  ) => Write<void>;
  readonly pins: (conversationId: ExternalId) => Write<ChangePage>;
  readonly presence: (memberIds: readonly ExternalId[]) => Read<ChangePage>;
  readonly react: (
    conversationId: ExternalId,
    messageId: ExternalId,
    emoji: string
  ) => Write<void>;
  readonly recentMessages: (request: RecentRequest) => Read<RecentPage>;
  readonly remove: (
    conversationId: ExternalId,
    messageId: ExternalId
  ) => Write<void>;
  readonly removeBookmark: (
    conversationId: ExternalId,
    bookmarkId: ExternalId
  ) => Write<void>;
  readonly replies: (
    conversationId: ExternalId,
    rootId: ExternalId
  ) => Read<ChangePage>;
  readonly schedule: (
    conversationId: ExternalId,
    request: ScheduleRequest
  ) => Write<ScheduledSend>;
  readonly scheduled: () => Write<readonly ScheduledSend[]>;
  readonly searchMessages: (query: ProviderSearchQuery) => Read<SearchMatches>;
  readonly send: (
    conversationId: ExternalId,
    request: SendRequest
  ) => Write<SentMessage>;
  readonly sentMessage: (
    conversationId: ExternalId,
    message: unknown
  ) => Write<SentMessage>;
  readonly setDnd: (until: Date | null) => Write<void>;
  readonly setPhoto?: (request: ProfilePhotoRequest) => Write<void>;
  readonly setPresence: (state: "auto" | "away") => Write<void>;
  readonly setProfile: (patch: ProfilePatch) => Write<void>;
  readonly setStatus: (status: MemberStatusRequest) => Write<void>;
  readonly taskComments?: (
    fileId: ExternalId,
    itemId: ExternalId
  ) => Write<TaskThread>;
  readonly taskCommentsFrom?: (
    fileId: ExternalId,
    page: TaskCommentThread
  ) => Write<TaskThread>;
  readonly tasks: (fileId: ExternalId) => Write<TaskContent>;
  readonly teamInfo: (teamId: ExternalId) => Read<ChangePage>;
  readonly unpin: (
    conversationId: ExternalId,
    messageId: ExternalId
  ) => Write<void>;
  readonly unreact: (
    conversationId: ExternalId,
    messageId: ExternalId,
    emoji: string
  ) => Write<void>;
  readonly unschedule: (
    conversationId: ExternalId,
    scheduledId: ExternalId
  ) => Write<void>;
  readonly updateConversation: (
    conversationId: ExternalId,
    patch: ConversationPatch
  ) => Write<ChangePage>;
  readonly updateTask: (
    fileId: ExternalId,
    itemId: ExternalId,
    update: TaskValueUpdate
  ) => Write<Task>;
  readonly upload: (request: UploadRequest) => Write<ExternalId>;
}

export interface ConnectionIdentity {
  readonly memberId: ExternalId;
  readonly workspaceExternalId: ExternalId;
}

export interface ConnectCredentials {
  readonly actorId: ExternalId;
  readonly actorToken: Redacted.Redacted;
  readonly botToken: Redacted.Redacted;
  readonly installerId: ExternalId;
  readonly scopes: readonly string[];
  readonly teamId: ExternalId;
}
export interface ChatProviderShape {
  readonly act: (request: AppActionRequest) => Write<readonly ChatChange[]>;
  readonly connectInvites?: (
    credentials: ConnectCredentials,
    cursor?: string
  ) => Write<ConnectInvites>;
  readonly connectionOf: (
    authAccountId: string
  ) => Option.Option<ConnectionIdentity>;
  readonly connectWrite?: (
    credentials: ConnectCredentials,
    command: ConnectCommand
  ) => Write<ConnectResult>;
  readonly decode: (
    request: IngestRequest
  ) => Effect.Effect<DecodedDelivery, InvalidSignature>;
  readonly describeWorkspace: (
    token: Redacted.Redacted
  ) => Read<WorkspaceDescription>;
  readonly historyThrottled: boolean;
  readonly linkOut: (target: ChatLinkTarget) => ChatLink;
  readonly provider: ChatProviderId;
  readonly revoke: (token: Redacted.Redacted) => Read<void>;
  readonly session: (
    token: Redacted.Redacted,
    self?: ExternalId
  ) => ChatSession;
  readonly tokenless: boolean;
  readonly verify: (
    request: IngestRequest
  ) => Effect.Effect<void, InvalidSignature>;
}

export interface ChatProvidersShape {
  readonly forProvider: (
    provider: ChatProviderId
  ) => Effect.Effect<ChatProviderShape, ProviderUnavailable>;
  readonly registered: readonly ChatProviderId[];
}

export class ChatProviders extends Context.Tag("@avazal/chat/ChatProviders")<
  ChatProviders,
  ChatProvidersShape
>() {}

export const makeChatProviders = (
  providers: readonly ChatProviderShape[]
): ChatProvidersShape => {
  const registry = new Map(
    providers.map((provider) => [provider.provider, provider] as const)
  );
  return {
    forProvider: (provider) => {
      const found = registry.get(provider);
      return found === undefined
        ? Effect.fail(new ProviderUnavailable({ provider }))
        : Effect.succeed(found);
    },
    registered: [...registry.keys()],
  };
};
