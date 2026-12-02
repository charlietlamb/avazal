import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";

export interface NamedChannel {
  readonly id: ConversationId;
  readonly name: string;
  readonly shared: boolean;
}

export interface NamedList {
  readonly conversationId: ConversationId;
  readonly id: ExternalId;
  readonly name: string;
}

export interface NamedSender {
  readonly id: string;
  readonly name: string;
}

export interface Directory {
  readonly channels: readonly NamedChannel[];
  readonly keys: readonly Connection[];
  readonly lists: readonly NamedList[];
  readonly me: readonly string[];
  readonly senders: readonly NamedSender[];
}
