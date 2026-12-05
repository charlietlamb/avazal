import type { SearchHas } from "@avazal/schema/chat/api/search";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type {
  ChatFile,
  MessageAuthor,
} from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { TaskCommentContinuation } from "@avazal/schema/tasks/comments";
import type {
  ListView,
  Task,
  TaskCapabilities,
  TaskField,
} from "@avazal/schema/tasks/tasks";
import type { Option, Redacted, Stream } from "effect";
import type { ChatChange, FileSource } from "../domain/changes";
import type { ChatProviderError } from "../domain/errors";
import type { ChatFollowUp } from "../domain/follow-ups";
import type { AppEvent } from "./ingest-announcements";

export interface ChangePage {
  readonly changes: readonly ChatChange[];
  readonly continuation?: TaskCommentContinuation;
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
  readonly clientMessageId?: string | undefined;
  readonly content: RichText;
  readonly fileIds: readonly ExternalId[];
  readonly threadRootId?: ExternalId;
  readonly unfurl?: boolean;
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

export interface UploadTargetRequest {
  readonly length: number;
  readonly name: string;
}

export interface UploadTarget {
  readonly fileId: ExternalId;
  readonly uploadUrl: string;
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
  readonly page?: number;
  readonly sort?: "relevant" | "newest";
  readonly text: string;
}

export interface SearchMatch {
  readonly author?: MessageAuthor;
  readonly authorId: ExternalId | null;
  readonly channelName?: string | null;
  readonly content: RichText;
  readonly conversationId: ExternalId;
  readonly messageId: ExternalId;
  readonly sentAt: Date;
  readonly threadRootId: ExternalId | null;
  readonly url?: string;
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
  readonly changeScope?: ReadonlySet<ExternalId>;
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

export interface ImportedMessage {
  readonly authorId: string | undefined;
  readonly editedMillis: number | undefined;
  readonly id: ExternalId;
  readonly sentMillis: number;
}

export interface ImportedHistory {
  readonly changes: (
    messages: readonly ImportedMessage[]
  ) => readonly ChatChange[];
  readonly compare: (left: ExternalId, right: ExternalId) => number;
  readonly messages: readonly ImportedMessage[];
}

export interface DecodedDelivery {
  readonly appEvents: readonly AppEvent[];
  readonly challenge?: string;
  readonly changes: readonly ChatChange[];
  readonly deliveryId: string;
  readonly followUps: readonly ChatFollowUp[];
  readonly workspaceExternalId: ExternalId;
}

export type { ChatFollowUp } from "../domain/follow-ups";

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
  readonly owner?: string;
  readonly progressEditable?: boolean;
  readonly tasks: readonly Task[];
  readonly title: string;
  readonly views: readonly ListView[];
}

export interface TaskThread {
  readonly changes: readonly ChatChange[];
  readonly continuation?: TaskCommentContinuation;
  readonly conversationId: ExternalId;
  readonly hasMore?: boolean;
  readonly nextCursor: string | null;
  readonly rootId: ExternalId;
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
