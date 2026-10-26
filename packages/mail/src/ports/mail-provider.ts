import type {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/google-sync/errors";
import type { SendAsAliases } from "@avazal/schema/send-as";
import { Context, type Effect, type Option } from "effect";
import type { MailAccountId } from "../domain/account";
import type { SyncCursor } from "../domain/cursor";
import type {
  CursorExpired,
  ProviderUnavailable,
  Rejected,
} from "../domain/errors";
import type { MessageId, ResolvedEmail } from "../domain/outgoing";

export type Folder = "inbox" | "sent" | "drafts" | "spam" | "trash" | "archive";

export const CAPTURED_HEADERS = [
  "list-unsubscribe",
  "list-id",
  "precedence",
  "auto-submitted",
  "feedback-id",
  "x-ses-outgoing",
  "x-mailgun-sid",
  "x-sg-eid",
  "x-mc-user",
  "x-campaign",
  "reply-to",
  "x-auto-response-suppress",
  "message-id",
  "in-reply-to",
  "references",
] as const;

export interface ProviderMessage {
  readonly cc: string;
  readonly folder: Folder;
  readonly from: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly internalDate: Date;
  readonly labelIds: readonly string[];
  readonly providerMessageId: string;
  readonly providerThreadId: string;
  readonly snippet: string;
  readonly starred: boolean;
  readonly subject: string;
  readonly to: string;
  readonly unread: boolean;
}

export interface DeliveryReportEntry {
  readonly action: string;
  readonly diagnosticCode?: string;
  readonly finalRecipient: string;
  readonly originalMessageId?: string;
  readonly remoteMta?: string;
  readonly status: string;
}

export interface ReceivedFile {
  readonly contentType: string;
  readonly filename: string;
  readonly size: number;
}

export interface ProviderBody {
  readonly deliveryReport?: readonly DeliveryReportEntry[];
  readonly files?: readonly ReceivedFile[];
  readonly html: string | undefined;
  readonly text: string;
}

export interface ProviderMessageWithBody extends ProviderMessage {
  readonly body: ProviderBody;
}

export interface MessagePage {
  readonly nextPageToken: string | undefined;
  readonly providerMessageIds: readonly string[];
}

export interface PageRequest {
  readonly after?: Date;
  readonly folder?: Exclude<Folder, "archive">;
  readonly includeSpamTrash?: boolean;
  readonly pageSize?: number;
  readonly pageToken?: string;
}

export interface Changes {
  readonly cursor: SyncCursor;
  readonly deleted: readonly string[];
  readonly upserted: readonly string[];
}

export type SemanticOp =
  | "markRead"
  | "markUnread"
  | "star"
  | "unstar"
  | "archive"
  | "unarchive"
  | "notSpam"
  | "trash";

export interface ProviderAttachment {
  readonly bytes: Uint8Array;
  readonly contentType: string;
  readonly filename: string;
}

export interface SentMessage {
  readonly providerMessageId: string;
  readonly providerThreadId: string;
}

export type Priority = "realtime" | "backfill";

export type ProviderError =
  | RateLimited
  | AuthRevoked
  | Transient
  | ProviderUnavailable;

export interface ProviderMailbox {
  readonly ensureWatch: () => Effect.Effect<
    { readonly expiresAt: Date; readonly cursor: SyncCursor },
    ProviderError
  >;
  readonly fetchAttachment: (
    providerMessageId: string,
    index: number
  ) => Effect.Effect<Option.Option<ProviderAttachment>, ProviderError>;
  readonly fetchAttachments: (
    providerMessageId: string
  ) => Effect.Effect<readonly ProviderAttachment[], ProviderError>;
  readonly fetchBodies: (
    providerMessageIds: readonly string[]
  ) => Effect.Effect<readonly ProviderMessageWithBody[], ProviderError>;
  readonly fetchMessages: (
    providerMessageIds: readonly string[]
  ) => Effect.Effect<readonly ProviderMessage[], ProviderError>;
  readonly findByMessageId: (
    messageId: MessageId
  ) => Effect.Effect<Option.Option<SentMessage>, ProviderError>;
  readonly listPage: (
    request: PageRequest
  ) => Effect.Effect<MessagePage, ProviderError>;
  readonly modify: (
    providerMessageIds: readonly string[],
    op: SemanticOp
  ) => Effect.Effect<void, ProviderError | Rejected>;
  readonly profile: () => Effect.Effect<
    { readonly email: string; readonly cursor: SyncCursor },
    ProviderError
  >;
  readonly pullChanges: (
    cursor: SyncCursor
  ) => Effect.Effect<Changes, CursorExpired | ProviderError>;
  readonly revokeAccess: () => Effect.Effect<void, ProviderError>;
  readonly send: (
    email: ResolvedEmail
  ) => Effect.Effect<SentMessage, ProviderError>;
  readonly sendAs: () => Effect.Effect<SendAsAliases, ProviderError>;
  readonly stopWatch: () => Effect.Effect<void, ProviderError>;
}

export interface MailProviderShape {
  readonly mailbox: (
    accountId: MailAccountId,
    priority: Priority
  ) => ProviderMailbox;
}

export class MailProvider extends Context.Tag("@avazal/mail/MailProvider")<
  MailProvider,
  MailProviderShape
>() {}
