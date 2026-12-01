import type { AttachmentStore } from "@avazal/mail/services/attachments/attachment-store";
import type { CurrentMember } from "@avazal/schema/principal";
import type { ScopeRequired } from "@avazal/schema/public/agent-authentication";
import type {
  ConversationFilters,
  CreateConversation,
  PublicConversation,
  UpdateConversation,
} from "@avazal/schema/public/conversations";
import type { InvalidId, Unsupported } from "@avazal/schema/public/errors";
import type {
  CreateMessage,
  MessageFilters,
  PublicMessage,
  SendMessage,
  UpdateMessage,
} from "@avazal/schema/public/messages";
import type {
  InvalidCursor,
  Page,
  PageRequest,
} from "@avazal/schema/public/page";
import type { HttpServerResponse } from "@effect/platform";
import type { Effect } from "effect";
import type { InternalApi } from "../internal-api";

type Failure = InvalidId | Unsupported | ScopeRequired;

type Reply<A, E = never> = Effect.Effect<
  A | HttpServerResponse.HttpServerResponse,
  Failure | E,
  CurrentMember | InternalApi | AttachmentStore
>;

type ListReply<A> = Reply<Page<A>, InvalidCursor>;

type ConversationQuery = typeof ConversationFilters.Type & PageRequest;
interface ConversationDetail {
  readonly conversation: PublicConversation;
  readonly draft: PublicMessage | null;
  readonly hasOlder: boolean;
  readonly messages: readonly PublicMessage[];
}
export type MessageQuery = typeof MessageFilters.Type & PageRequest;
interface MessageContext {
  readonly message: PublicMessage;
  readonly thread: {
    readonly root: PublicMessage;
    readonly replies: readonly PublicMessage[];
  } | null;
}
interface Deleted {
  readonly id: string;
  readonly restored: PublicMessage | null;
}

export interface ConversationProvider {
  readonly create: (
    payload: typeof CreateConversation.Type
  ) => Reply<PublicConversation>;
  readonly get: (id: string) => Reply<ConversationDetail>;
  readonly list: (payload: ConversationQuery) => ListReply<PublicConversation>;
  readonly update: (
    payload: typeof UpdateConversation.Type
  ) => Reply<PublicConversation>;
}

export interface MessageProvider {
  readonly create: (
    payload: typeof CreateMessage.Type
  ) => Reply<PublicMessage | null>;
  readonly delete: (id: string) => Reply<Deleted>;
  readonly get: (id: string) => Reply<MessageContext>;
  readonly list: (payload: MessageQuery) => ListReply<PublicMessage>;
  readonly send: (payload: typeof SendMessage.Type) => Reply<PublicMessage>;
  readonly sends: (payload: typeof CreateMessage.Type) => boolean;
  readonly update: (payload: typeof UpdateMessage.Type) => Reply<PublicMessage>;
}
